import {
  BeneficiaryProvider,
  BeneficiaryVerificationStatus,
} from '../generated/prisma/client.js';

import { AppError } from '../utils/appError.util.js';
import { encryptPayload } from '../utils/encryption.util.js';

import type {
  IBeneficiaryAccountLookup,
  IBeneficiaryRepository,
  IBeneficiaryRecord,
  IBeneficiaryWithRule,
  IUpdateBeneficiary,
  IBeneficiaryService,
} from '../interfaces/beneficiary.interface.js';

import type {
  CreateBeneficiaryDto,
  UpdateBeneficiaryDto,
  BeneficiaryDto,
  BeneficiaryDetailsDto,
  LookupBeneficiaryAccountDto,
  BeneficiaryAccountLookupDto,
} from '../dtos/beneficiary.dto.js';

class BeneficiaryService implements IBeneficiaryService {
  constructor(
    private readonly beneficiaryRepository: IBeneficiaryRepository,
    private readonly accountLookup: IBeneficiaryAccountLookup,
  ) {}

  async getBanks() {
    return this.accountLookup.getBanks();
  }

  private normalizeAccountName(name: string): string {
    return name.trim().replace(/\s+/g, ' ').toLowerCase();
  }

  private maskAccountNumber(accountNumber: string): string {
    return `******${accountNumber.slice(-4)}`;
  }

  async lookupAccount(
    data: LookupBeneficiaryAccountDto,
  ): Promise<BeneficiaryAccountLookupDto> {
    const result = await this.accountLookup.lookupAccount(
      data.accountNumber,
      data.bankCode,
    );

    if (
      result.accountNumber !== data.accountNumber ||
      result.bankCode !== data.bankCode ||
      !result.accountName.trim()
    ) {
      throw new AppError(
        'The account details could not be verified. Please check the bank and account number.',
        422,
      );
    }

    return {
      accountName: result.accountName,
      bankName: result.bankName,
      bankCode: result.bankCode,
      maskedAccountNumber: this.maskAccountNumber(result.accountNumber),
    };
  }

  private mapBeneficiary(beneficiary: IBeneficiaryRecord): BeneficiaryDto {
    return {
      id: beneficiary.id,
      name: beneficiary.name,
      category: beneficiary.category,
      bankName: beneficiary.bankName,
      bankCode: beneficiary.bankCode,
      maskedAccountNumber: this.maskAccountNumber(
        beneficiary.accountNumberLast4,
      ),
      accountName: beneficiary.accountName,
      narration: beneficiary.narration,
      verificationStatus: beneficiary.verificationStatus,
      createdAt: beneficiary.createdAt,
      updatedAt: beneficiary.updatedAt,
    };
  }

  private mapBeneficiaryDetails(
    beneficiary: IBeneficiaryWithRule,
  ): BeneficiaryDetailsDto {
    const rule = beneficiary.splitRule[0] ?? null;

    return {
      ...this.mapBeneficiary(beneficiary),
      linkedRule: rule
        ? {
            id: rule.id,
            name: rule.name,
            status: rule.status,
            destinationType: rule.destinationType,
            allocationMethod: rule.allocationMethod,
            fixedAmount:
              rule.fixedAmount === null ? null : rule.fixedAmount.toString(),
            percentageBps: rule.percentageBps,
            priority: rule.priority,
          }
        : null,
    };
  }

  private async findBeneficiary(
    userId: string,
    beneficiaryId: string,
  ): Promise<IBeneficiaryWithRule> {
    const beneficiary = await this.beneficiaryRepository.findById(
      beneficiaryId,
      userId,
    );

    if (!beneficiary) {
      throw new AppError('Beneficiary not found.', 404);
    }

    return beneficiary;
  }

  async createBeneficiary(
    userId: string,
    data: CreateBeneficiaryDto,
  ): Promise<BeneficiaryDto> {
    // Resolve the account again so the saved details are based on
    // the provider's current response, not client-supplied account data.
    const resolved = await this.accountLookup.lookupAccount(
      data.accountNumber,
      data.bankCode,
    );

    if (
      resolved.accountNumber !== data.accountNumber ||
      resolved.bankCode !== data.bankCode ||
      !resolved.accountName.trim()
    ) {
      throw new AppError(
        'The account details could not be verified. Please try the lookup again.',
        422,
      );
    }

    if (
      this.normalizeAccountName(resolved.accountName) !==
      this.normalizeAccountName(data.confirmedAccountName)
    ) {
      throw new AppError(
        'The confirmed account name does not match the bank account. Please perform the lookup again and confirm the correct account name.',
        422,
      );
    }

    const beneficiary = await this.beneficiaryRepository.create({
      userId,
      name: data.name,
      category: data.category,
      bankName: resolved.bankName,
      bankCode: resolved.bankCode,
      accountNumberEncrypted: encryptPayload(resolved.accountNumber),
      accountNumberLast4: resolved.accountNumber.slice(-4),
      accountName: resolved.accountName,
      narration: data.narration ?? null,
      provider: BeneficiaryProvider.PAYSTACK,
      verificationStatus: BeneficiaryVerificationStatus.VERIFIED,
      providerReference: resolved.providerReference,
    });

    return this.mapBeneficiary(beneficiary);
  }

  async getBeneficiaries(userId: string): Promise<BeneficiaryDto[]> {
    const beneficiaries =
      await this.beneficiaryRepository.findAllByUserId(userId);

    return beneficiaries.map((beneficiary) => this.mapBeneficiary(beneficiary));
  }

  async getBeneficiaryById(
    userId: string,
    beneficiaryId: string,
  ): Promise<BeneficiaryDetailsDto> {
    const beneficiary = await this.findBeneficiary(userId, beneficiaryId);

    return this.mapBeneficiaryDetails(beneficiary);
  }

  async updateBeneficiary(
    userId: string,
    beneficiaryId: string,
    data: UpdateBeneficiaryDto,
  ): Promise<BeneficiaryDto> {
    await this.findBeneficiary(userId, beneficiaryId);

    const updateData: IUpdateBeneficiary = {
      beneficiaryId,
      userId,
      ...(data.name !== undefined && { name: data.name }),
      ...(data.category !== undefined && { category: data.category }),
      ...(data.narration !== undefined && {
        narration: data.narration,
      }),
    };

    if (
      data.bankCode !== undefined &&
      data.accountNumber !== undefined &&
      data.confirmedAccountName !== undefined
    ) {
      const resolved = await this.accountLookup.lookupAccount(
        data.accountNumber,
        data.bankCode,
      );

      if (
        resolved.accountNumber !== data.accountNumber ||
        resolved.bankCode !== data.bankCode ||
        !resolved.accountName.trim()
      ) {
        throw new AppError(
          'The updated bank account details could not be verified.',
          422,
        );
      }

      if (
        this.normalizeAccountName(resolved.accountName) !==
        this.normalizeAccountName(data.confirmedAccountName)
      ) {
        throw new AppError(
          'The confirmed account name does not match the updated bank account.',
          422,
        );
      }

      updateData.bankName = resolved.bankName;
      updateData.bankCode = resolved.bankCode;
      updateData.accountNumberEncrypted = encryptPayload(
        resolved.accountNumber,
      );
      updateData.accountNumberLast4 = resolved.accountNumber.slice(-4);
      updateData.accountName = resolved.accountName;
      updateData.provider = BeneficiaryProvider.PAYSTACK;
      updateData.verificationStatus = BeneficiaryVerificationStatus.VERIFIED;
      updateData.providerReference = resolved.providerReference;
    }

    const beneficiary = await this.beneficiaryRepository.update(updateData);

    return this.mapBeneficiary(beneficiary);
  }

  async deleteBeneficiary(
    userId: string,
    beneficiaryId: string,
  ): Promise<void> {
    const beneficiary = await this.findBeneficiary(userId, beneficiaryId);

    if (beneficiary.splitRule.length > 0) {
      throw new AppError(
        'Delete or reconfigure the split rule before deleting this beneficiary.',
        409,
      );
    }

    const deleted = await this.beneficiaryRepository.delete(
      beneficiaryId,
      userId,
    );

    if (!deleted) {
      throw new AppError(
        'Beneficiary could not be deleted. Please try again.',
        409,
      );
    }
  }
}

export default BeneficiaryService;
