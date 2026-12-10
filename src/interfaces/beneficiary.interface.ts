import type {
  BeneficiaryCategory,
  BeneficiaryProvider,
  BeneficiaryVerificationStatus,
  SplitRuleAllocationMethod,
  SplitRuleDestinationType,
  SplitRuleStatus,
} from '../generated/prisma/client.js';

import type {
  CreateBeneficiaryDto,
  UpdateBeneficiaryDto,
  BeneficiaryDto,
  BeneficiaryDetailsDto,
  LookupBeneficiaryAccountDto,
  BeneficiaryAccountLookupDto,
} from '../dtos/beneficiary.dto.js';

export interface IBeneficiaryRecord {
  id: string;
  userId: string;
  name: string;
  category: BeneficiaryCategory;
  bankName: string;
  bankCode: string;
  accountNumberEncrypted: string;
  accountNumberLast4: string;
  accountName: string | null;
  narration: string | null;
  provider: BeneficiaryProvider;
  verificationStatus: BeneficiaryVerificationStatus;
  providerReference: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface IBeneficiarySplitRuleRecord {
  id: string;
  name: string;
  destinationType: SplitRuleDestinationType;
  allocationMethod: SplitRuleAllocationMethod;
  fixedAmount: bigint | null;
  percentageBps: number | null;
  priority: number;
  status: SplitRuleStatus;
}

export interface IBeneficiaryWithRule extends IBeneficiaryRecord {
  splitRule: IBeneficiarySplitRuleRecord[];
}

export interface ICreateBeneficiary {
  userId: string;
  name: string;
  category: BeneficiaryCategory;
  bankName: string;
  bankCode: string;
  accountNumberEncrypted: string;
  accountNumberLast4: string;
  accountName: string | null;
  narration: string | null;
  provider: BeneficiaryProvider;
  verificationStatus: BeneficiaryVerificationStatus;
  providerReference: string | null;
}

export interface IUpdateBeneficiary {
  beneficiaryId: string;
  userId: string;
  name?: string;
  category?: BeneficiaryCategory;
  bankName?: string;
  bankCode?: string;
  accountNumberEncrypted?: string;
  accountNumberLast4?: string;
  accountName?: string | null;
  narration?: string | null;
  provider?: BeneficiaryProvider;
  verificationStatus?: BeneficiaryVerificationStatus;
  providerReference?: string | null;
}

export interface IBeneficiaryBank {
  name: string;
  code: string;
  slug: string | null;
}

export interface IBeneficiaryAccountLookupResult {
  accountName: string;
  accountNumber: string;
  bankCode: string;
  bankName: string;
  providerReference: string | null;
}

export interface IBeneficiaryRepository {
  create(data: ICreateBeneficiary): Promise<IBeneficiaryRecord>;
  findAllByUserId(userId: string): Promise<IBeneficiaryRecord[]>;
  findById(
    beneficiaryId: string,
    userId: string,
  ): Promise<IBeneficiaryWithRule | null>;
  update(data: IUpdateBeneficiary): Promise<IBeneficiaryRecord>;
  delete(beneficiaryId: string, userId: string): Promise<boolean>;
}

export interface IBeneficiaryAccountLookup {
  getBanks(): Promise<IBeneficiaryBank[]>;
  lookupAccount(
    accountNumber: string,
    bankCode: string,
  ): Promise<IBeneficiaryAccountLookupResult>;
}

export interface IBeneficiaryService {
  getBanks(): Promise<IBeneficiaryBank[]>;

  lookupAccount(
    data: LookupBeneficiaryAccountDto,
  ): Promise<BeneficiaryAccountLookupDto>;

  createBeneficiary(
    userId: string,
    data: CreateBeneficiaryDto,
  ): Promise<BeneficiaryDto>;

  getBeneficiaries(userId: string): Promise<BeneficiaryDto[]>;

  getBeneficiaryById(
    userId: string,
    beneficiaryId: string,
  ): Promise<BeneficiaryDetailsDto>;

  updateBeneficiary(
    userId: string,
    beneficiaryId: string,
    data: UpdateBeneficiaryDto,
  ): Promise<BeneficiaryDto>;

  deleteBeneficiary(userId: string, beneficiaryId: string): Promise<void>;
}
