import {
  SalaryAccountProvider,
  SalaryAccountStatus,
  SalaryProvisioningAttemptStatus,
} from '../generated/prisma/client.js';

import type { Logger } from 'pino';

import type {
  ICreateSalaryAccountInput,
  IMonnifySalaryAccountService,
  ISalaryAccountRepository,
  ISubmitMonnifyIdentification,
  IUpdateExpectedSalarySettingsInput,
} from '../interfaces/salaryAccount.interface.js';

import type {
  ISalaryAccountDto,
  ISalaryAccountProvisioningDto,
  IPaystackIdentificationDto,
  ISalarySettingsDto,
} from '../dtos/salaryAccount.dto.js';

import MonnifyReservedAccountIntegration from '../integrations/monnify/monnifyReservedAccount.integration.js';
import { MonnifyIntegrationError } from '../integrations/monnify/monnifyApi.integration.js';

import {
  decryptSalaryAccountNumber,
  encryptSalaryAccountNumber,
  fingerprintSalaryAccountNumber,
} from '../utils/crypto/salaryAccountEncryption.util.js';

import { AppError } from '../utils/appError.util.js';

const USER_SAFE_PROVISIONING_FAILURE =
  'We could not set up your salary account. Please try again later.';

const getNextExpectedSalaryDate = (
  expectedDay: number | null,
  timezone: string,
): string | null => {
  if (expectedDay === null) {
    return null;
  }

  const todayParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const parts = Object.fromEntries(
    todayParts.map((part) => [part.type, part.value]),
  );

  const year = Number(parts['year']);
  const month = Number(parts['month']);
  const day = Number(parts['day']);

  if (!year || !month || !day) {
    throw new AppError('Unable to calculate the expected salary date.', 500);
  }

  const getDaysInMonth = (targetYear: number, targetMonth: number): number =>
    new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();

  let targetYear = year;
  let targetMonth = month;

  const currentMonthDay = Math.min(
    expectedDay,
    getDaysInMonth(targetYear, targetMonth),
  );

  if (day > currentMonthDay) {
    targetMonth += 1;

    if (targetMonth > 12) {
      targetMonth = 1;
      targetYear += 1;
    }
  }

  const targetDay = Math.min(
    expectedDay,
    getDaysInMonth(targetYear, targetMonth),
  );

  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(
    targetDay,
  ).padStart(2, '0')}`;
};

class MonnifySalaryAccountService implements IMonnifySalaryAccountService {
  constructor(
    private readonly salaryAccountRepository: ISalaryAccountRepository,
    private readonly monnify: MonnifyReservedAccountIntegration,
    private readonly logger: Logger,
  ) {}

  async getSalaryAccount(userId: string): Promise<ISalaryAccountDto | null> {
    const account =
      await this.salaryAccountRepository.findAccountByUserId(userId);

    if (!account) {
      return null;
    }

    let accountNumber: string | null = null;

    if (account.status === SalaryAccountStatus.ACTIVE) {
      if (!account.accountNumberEncrypted) {
        this.logger.error(
          { salaryAccountId: account.id },
          'Active salary account is missing its encrypted account number.',
        );

        throw new AppError(
          'Your salary account details are temporarily unavailable.',
          500,
        );
      }

      try {
        accountNumber = decryptSalaryAccountNumber(
          account.accountNumberEncrypted,
        );
      } catch (error: unknown) {
        this.logger.error(
          {
            salaryAccountId: account.id,
            errorType: error instanceof Error ? error.name : 'UnknownError',
          },
          'Unable to decrypt salary account number.',
        );

        throw new AppError(
          'Your salary account details are temporarily unavailable.',
          500,
        );
      }
    }

    return {
      id: account.id,
      status: account.status,
      accountName: account.accountName,
      accountNumber,
      accountNumberLast4: account.accountNumberLast4,
      bankName: account.bankName,
      bankSlug: account.bankSlug,
      currency: account.currency,
      availableBalance: account.availableBalance.toString(),
      assignedAt: account.assignedAt,
      failureMessage: account.failureMessage,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
    };
  }

  async provisionSalaryAccount(
    input: ICreateSalaryAccountInput,
  ): Promise<ISalaryAccountProvisioningDto> {
    const context = await this.salaryAccountRepository.startProvisioning(
      input.userId,
      SalaryAccountProvider.MONNIFY,
    );

    if (!context) {
      throw new AppError(
        'Complete your account profile and verification before setting up a salary account.',
        403,
      );
    }

    const { account, attempt } = context;

    if (account.status === SalaryAccountStatus.ACTIVE) {
      return {
        message: 'Your salary account is already active.',
        status: SalaryAccountStatus.ACTIVE,
      };
    }

    if (!attempt) {
      throw new AppError(
        'Salary account provisioning could not be initialized.',
        500,
      );
    }

    if (!context.isNewAttempt) {
      return {
        message:
          'Your salary account setup is already being processed. Please check again shortly.',
        status: account.status,
      };
    }

    return {
      message:
        'Your Monnify salary account setup has been initialized. Submit your BVN to reserve your virtual account.',
      status: SalaryAccountStatus.PENDING,
    };
  }

  async submitCustomerIdentification(
    input: ISubmitMonnifyIdentification,
  ): Promise<IPaystackIdentificationDto> {
    if (input.consent !== true) {
      throw new AppError(
        'You must consent to Monnify identity validation.',
        400,
      );
    }

    const context = await this.salaryAccountRepository.startProvisioning(
      input.userId,
      SalaryAccountProvider.MONNIFY,
    );

    if (!context) {
      throw new AppError(
        'Complete your account profile and verification before submitting your BVN.',
        403,
      );
    }

    const { account, attempt, user } = context;

    if (account.status === SalaryAccountStatus.ACTIVE) {
      throw new AppError('Your salary account is already active.', 409);
    }

    if (!attempt) {
      throw new AppError(
        'Salary account provisioning could not be initialized.',
        500,
      );
    }

    if (
      attempt.status === SalaryProvisioningAttemptStatus.SUBMITTED ||
      attempt.status === SalaryProvisioningAttemptStatus.UNKNOWN
    ) {
      throw new AppError(
        'Your reserved account request is already being processed. Please wait for the result.',
        409,
      );
    }

    try {
      const accountReference = `paysplit-${attempt.id}`;
      const customerName = `${user.firstName} ${user.lastName}`.trim();

      const reservedAccount = await this.monnify.createReservedAccount({
        accountReference,
        accountName: customerName,
        customerEmail: user.email,
        customerName,
        bvn: input.bvn,
      });

      const primaryAccount = reservedAccount.accounts[0];

      if (
        reservedAccount.status !== 'ACTIVE' ||
        reservedAccount.currencyCode !== 'NGN'
      ) {
        throw new AppError(
          'Monnify has not confirmed an active NGN salary account.',
          502,
        );
      }

      await this.salaryAccountRepository.updateCustomerDetails({
        salaryAccountId: account.id,
        attemptId: attempt.id,
        providerCustomerId: reservedAccount.reservationReference,
        providerCustomerCode: reservedAccount.accountReference,
      });

      const assignedAt = new Date(reservedAccount.createdOn);

      await this.salaryAccountRepository.updateAccountAssignment({
        salaryAccountId: account.id,
        providerAccountId: reservedAccount.reservationReference,
        accountName: primaryAccount.accountName,
        accountNumberEncrypted: encryptSalaryAccountNumber(
          primaryAccount.accountNumber,
        ),
        accountNumberLast4: primaryAccount.accountNumber.slice(-4),
        accountNumberFingerprint: fingerprintSalaryAccountNumber(
          primaryAccount.accountNumber,
        ),
        bankName: primaryAccount.bankName,
        bankSlug: primaryAccount.bankCode,
        currency: reservedAccount.currencyCode,
        assignedAt: Number.isNaN(assignedAt.getTime())
          ? new Date()
          : assignedAt,
      });

      await this.salaryAccountRepository.updateAttempt({
        attemptId: attempt.id,
        status: SalaryProvisioningAttemptStatus.SUCCEEDED,
        completedAt: new Date(),
        failureCode: null,
        failureMessage: null,
      });

      this.logger.info(
        {
          userId: input.userId,
          salaryAccountId: account.id,
          providerAccountId: reservedAccount.reservationReference,
        },
        'Monnify salary account reserved.',
      );

      return {
        message: 'Your Monnify salary account is active.',
        status: 'APPROVED',
      };
    } catch (error: unknown) {
      const outcomeUnknown =
        error instanceof MonnifyIntegrationError && error.outcomeUnknown;

      await this.salaryAccountRepository.updateAttempt({
        attemptId: attempt.id,
        status: outcomeUnknown
          ? SalaryProvisioningAttemptStatus.UNKNOWN
          : SalaryProvisioningAttemptStatus.FAILED,
        failureCode: outcomeUnknown
          ? 'RESERVED_ACCOUNT_OUTCOME_UNKNOWN'
          : 'RESERVED_ACCOUNT_CREATION_FAILED',
        failureMessage: outcomeUnknown
          ? 'Monnify reserved account outcome is unknown.'
          : 'Monnify reserved account creation failed.',
        completedAt: outcomeUnknown ? null : new Date(),
      });

      if (!outcomeUnknown) {
        await this.salaryAccountRepository.updateAccountFailure({
          salaryAccountId: account.id,
          failureCode: 'RESERVED_ACCOUNT_CREATION_FAILED',
          failureMessage: USER_SAFE_PROVISIONING_FAILURE,
        });
      }

      this.logger.error(
        {
          userId: input.userId,
          salaryAccountId: account.id,
          outcomeUnknown,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        },
        'Monnify reserved account creation failed.',
      );

      if (outcomeUnknown) {
        throw new AppError(
          'We could not confirm whether your salary account request was received. Please contact support before trying again.',
          503,
        );
      }

      throw new AppError(USER_SAFE_PROVISIONING_FAILURE, 502);
    }
  }

  async getSalarySettings(userId: string): Promise<ISalarySettingsDto> {
    const settings =
      await this.salaryAccountRepository.getOrCreateSettings(userId);

    return {
      expectedSalaryDay: settings.expectedSalaryDay,
      timezone: settings.timezone,
      nextExpectedSalaryDate: getNextExpectedSalaryDate(
        settings.expectedSalaryDay,
        settings.timezone,
      ),
      createdAt: settings.createdAt,
      updatedAt: settings.updatedAt,
    };
  }

  async updateExpectedSalarySettings(
    input: IUpdateExpectedSalarySettingsInput,
  ): Promise<ISalarySettingsDto> {
    const settings =
      await this.salaryAccountRepository.updateSettings({
        userId: input.userId,
        expectedSalaryDay: input.expectedSalaryDay,
        timezone: input.timezone ?? 'Africa/Lagos',
      });

    return {
      expectedSalaryDay: settings.expectedSalaryDay,
      timezone: settings.timezone,
      nextExpectedSalaryDate: getNextExpectedSalaryDate(
        settings.expectedSalaryDay,
        settings.timezone,
      ),
      createdAt: settings.createdAt,
      updatedAt: settings.updatedAt,
    };
  }
}

export default MonnifySalaryAccountService;
