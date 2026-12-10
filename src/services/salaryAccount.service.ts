import {
  SalaryAccountStatus,
  SalaryProvisioningAttemptStatus,
} from '../generated/prisma/client.js';

import type { Logger } from 'pino';

import type {
  ICreateSalaryAccountInput,
  ISalaryAccountRepository,
  ISalaryAccountService,
  ISubmitPaystackIdentification,
  IUpdateExpectedSalarySettingsInput,
} from '../interfaces/salaryAccount.interface.js';

import type {
  ISalaryAccountDto,
  ISalaryAccountProvisioningDto,
  IPaystackIdentificationDto,
  ISalarySettingsDto,
} from '../dtos/salaryAccount.dto.js';

import PaystackDvaIntegration, {
  PaystackIntegrationError,
} from '../integrations/paystack/paystackDva.integration.js';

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

class SalaryAccountService implements ISalaryAccountService {
  constructor(
    private readonly salaryAccountRepository: ISalaryAccountRepository,
    private readonly paystack: PaystackDvaIntegration,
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
    );

    if (!context) {
      throw new AppError(
        'Complete your account profile and verification before setting up a salary account.',
        403,
      );
    }

    const { account, attempt, user, isNewAttempt } = context;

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

    if (!isNewAttempt) {
      return {
        message:
          'Your salary account setup is already being processed. Please check again shortly.',
        status: account.status,
      };
    }

    if (account.providerCustomerCode) {
      return {
        message:
          'Your Paystack customer profile already exists. Submit your bank identification details to continue.',
        status: account.status,
      };
    }

    try {
      const customer = await this.paystack.createCustomer({
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phoneNumber!,
      });

      await this.salaryAccountRepository.updateCustomerDetails({
        salaryAccountId: account.id,
        attemptId: attempt.id,
        providerCustomerId: String(customer.id),
        providerCustomerCode: customer.customer_code,
      });

      this.logger.info(
        {
          userId: input.userId,
          salaryAccountId: account.id,
        },
        'Paystack customer created for salary account provisioning.',
      );

      return {
        message:
          'Your Paystack customer profile has been created. Submit your bank identification details to continue.',
        status: SalaryAccountStatus.PENDING,
      };
    } catch (error: unknown) {
      const outcomeUnknown =
        error instanceof PaystackIntegrationError && error.outcomeUnknown;

      const retryable =
        error instanceof PaystackIntegrationError && error.retryable;

      await this.salaryAccountRepository.updateAttempt({
        attemptId: attempt.id,
        status: outcomeUnknown
          ? SalaryProvisioningAttemptStatus.UNKNOWN
          : SalaryProvisioningAttemptStatus.FAILED,
        failureCode: outcomeUnknown
          ? 'CUSTOMER_CREATION_OUTCOME_UNKNOWN'
          : 'CUSTOMER_CREATION_FAILED',
        failureMessage: outcomeUnknown
          ? 'Paystack customer creation outcome is unknown.'
          : 'Paystack customer creation failed.',
        completedAt: outcomeUnknown ? null : new Date(),
      });

      if (!outcomeUnknown) {
        await this.salaryAccountRepository.updateAccountFailure({
          salaryAccountId: account.id,
          failureCode: 'CUSTOMER_CREATION_FAILED',
          failureMessage: USER_SAFE_PROVISIONING_FAILURE,
        });
      }

      this.logger.error(
        {
          userId: input.userId,
          salaryAccountId: account.id,
          retryable,
          outcomeUnknown,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        },
        'Paystack customer creation failed.',
      );

      if (outcomeUnknown) {
        throw new AppError(
          'We could not confirm whether your salary account setup request was received. Please contact support before trying again.',
          503,
        );
      }

      throw new AppError(USER_SAFE_PROVISIONING_FAILURE, 502);
    }
  }

  async submitCustomerIdentification(
    input: ISubmitPaystackIdentification,
  ): Promise<IPaystackIdentificationDto> {
    if (input.consent !== true) {
      throw new AppError(
        'You must consent to Paystack identity validation.',
        400,
      );
    }

    const context = await this.salaryAccountRepository.startProvisioning(
      input.userId,
    );

    if (!context) {
      throw new AppError(
        'Complete your account profile and verification before submitting bank identification.',
        403,
      );
    }

    const { account, attempt, user } = context;

    if (account.status === SalaryAccountStatus.ACTIVE) {
      throw new AppError('Your salary account is already active.', 409);
    }

    if (!account.providerCustomerCode) {
      throw new AppError(
        'Please initialize your salary account before submitting identification.',
        409,
      );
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
        'Your identification request is already being processed. Please wait for the verification result.',
        409,
      );
    }

    try {
      await this.paystack.validateCustomer(account.providerCustomerCode, {
        accountNumber: input.accountNumber,
        bvn: input.bvn,
        bankCode: input.bankCode,
        firstName: user.firstName,
        lastName: user.lastName,
      });

      await this.salaryAccountRepository.updateAttempt({
        attemptId: attempt.id,
        status: SalaryProvisioningAttemptStatus.SUBMITTED,
        submittedAt: new Date(),
        failureCode: null,
        failureMessage: null,
      });

      this.logger.info(
        {
          userId: input.userId,
          salaryAccountId: account.id,
        },
        'Paystack customer identification submitted.',
      );

      return {
        message:
          'Your bank identification details have been submitted. We will update your salary account when Paystack completes validation.',
        status: 'PENDING',
      };
    } catch (error: unknown) {
      const outcomeUnknown =
        error instanceof PaystackIntegrationError && error.outcomeUnknown;

      await this.salaryAccountRepository.updateAttempt({
        attemptId: attempt.id,
        status: outcomeUnknown
          ? SalaryProvisioningAttemptStatus.UNKNOWN
          : SalaryProvisioningAttemptStatus.FAILED,
        failureCode: outcomeUnknown
          ? 'IDENTIFICATION_OUTCOME_UNKNOWN'
          : 'IDENTIFICATION_SUBMISSION_FAILED',
        failureMessage: outcomeUnknown
          ? 'Paystack identification submission outcome is unknown.'
          : 'Paystack identification submission failed.',
        completedAt: outcomeUnknown ? null : new Date(),
      });

      if (!outcomeUnknown) {
        await this.salaryAccountRepository.updateAccountFailure({
          salaryAccountId: account.id,
          failureCode: 'IDENTIFICATION_SUBMISSION_FAILED',
          failureMessage:
            'We could not submit your bank identification details. Please review your details and try again.',
        });
      }

      this.logger.error(
        {
          userId: input.userId,
          salaryAccountId: account.id,
          outcomeUnknown,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        },
        'Paystack customer identification submission failed.',
      );

      if (outcomeUnknown) {
        throw new AppError(
          'We could not confirm whether your identification request was received. Please wait before trying again.',
          503,
        );
      }

      throw new AppError(
        'Your bank identification details could not be submitted. Please check your details and try again.',
        502,
      );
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
    const existing = await this.salaryAccountRepository.getOrCreateSettings(
      input.userId,
    );

    const settings = await this.salaryAccountRepository.updateSettings({
      userId: input.userId,
      expectedSalaryDay: input.expectedSalaryDay,
      timezone: input.timezone ?? existing.timezone,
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

  async handleCustomerIdentificationSuccess(
    customerCode: string,
  ): Promise<void> {
    const account =
      await this.salaryAccountRepository.findAccountByCustomerCode(
        customerCode,
      );

    if (!account || account.status === SalaryAccountStatus.ACTIVE) {
      return;
    }

    try {
      await this.paystack.createDedicatedAccount(customerCode);

      this.logger.info(
        { salaryAccountId: account.id },
        'Paystack dedicated account assignment requested.',
      );
    } catch (error: unknown) {
      const outcomeUnknown =
        error instanceof PaystackIntegrationError && error.outcomeUnknown;

      const attempt = await this.salaryAccountRepository.findLatestAttempt(
        account.id,
      );

      if (attempt) {
        await this.salaryAccountRepository.updateAttempt({
          attemptId: attempt.id,
          status: outcomeUnknown
            ? SalaryProvisioningAttemptStatus.UNKNOWN
            : SalaryProvisioningAttemptStatus.FAILED,
          failureCode: outcomeUnknown
            ? 'DVA_ASSIGNMENT_OUTCOME_UNKNOWN'
            : 'DVA_ASSIGNMENT_FAILED',
          failureMessage: outcomeUnknown
            ? 'Paystack DVA assignment outcome is unknown.'
            : 'Paystack DVA assignment failed.',
          completedAt: outcomeUnknown ? null : new Date(),
        });
      }

      if (!outcomeUnknown) {
        await this.salaryAccountRepository.updateAccountFailure({
          salaryAccountId: account.id,
          failureCode: 'DVA_ASSIGNMENT_FAILED',
          failureMessage: USER_SAFE_PROVISIONING_FAILURE,
        });
      }

      this.logger.error(
        {
          salaryAccountId: account.id,
          outcomeUnknown,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        },
        'Paystack dedicated account assignment request failed.',
      );

      throw error;
    }
  }

  async handleCustomerIdentificationFailure(
    customerCode: string,
    reason?: string,
  ): Promise<void> {
    const account =
      await this.salaryAccountRepository.findAccountByCustomerCode(
        customerCode,
      );

    if (!account || account.status === SalaryAccountStatus.ACTIVE) {
      return;
    }

    const attempt = await this.salaryAccountRepository.findLatestAttempt(
      account.id,
    );

    if (attempt) {
      await this.salaryAccountRepository.updateAttempt({
        attemptId: attempt.id,
        status: SalaryProvisioningAttemptStatus.FAILED,
        failureCode: 'CUSTOMER_IDENTIFICATION_FAILED',
        failureMessage: 'Paystack customer identification failed.',
        completedAt: new Date(),
      });
    }

    await this.salaryAccountRepository.updateAccountFailure({
      salaryAccountId: account.id,
      failureCode: 'CUSTOMER_IDENTIFICATION_FAILED',
      failureMessage:
        'Paystack could not verify your bank identification details. Please review them and try again.',
    });

    this.logger.warn(
      {
        salaryAccountId: account.id,
        providerReason: reason,
      },
      'Paystack customer identification failed.',
    );
  }

  async handleDvaAssignmentSuccess(customerCode: string): Promise<void> {
    const account =
      await this.salaryAccountRepository.findAccountByCustomerCode(
        customerCode,
      );

    if (!account || account.status === SalaryAccountStatus.ACTIVE) {
      return;
    }

    const customer = await this.paystack.getCustomer(customerCode);
    const dedicatedAccount = customer.dedicated_account;

    if (
      !dedicatedAccount ||
      !dedicatedAccount.assigned ||
      !dedicatedAccount.active ||
      dedicatedAccount.currency !== 'NGN'
    ) {
      throw new AppError(
        'Paystack has not confirmed an active NGN salary account.',
        503,
      );
    }

    const accountNumber = dedicatedAccount.account_number;

    await this.salaryAccountRepository.updateAccountAssignment({
      salaryAccountId: account.id,
      providerAccountId: String(dedicatedAccount.id),
      accountName: dedicatedAccount.account_name,
      accountNumberEncrypted: encryptSalaryAccountNumber(accountNumber),
      accountNumberLast4: accountNumber.slice(-4),
      accountNumberFingerprint: fingerprintSalaryAccountNumber(accountNumber),
      bankName: dedicatedAccount.bank.name,
      bankSlug: dedicatedAccount.bank.slug,
      currency: dedicatedAccount.currency,
      assignedAt: dedicatedAccount.assignment?.assigned_at
        ? new Date(dedicatedAccount.assignment.assigned_at)
        : new Date(),
    });

    const attempt = await this.salaryAccountRepository.findLatestAttempt(
      account.id,
    );

    if (attempt) {
      await this.salaryAccountRepository.updateAttempt({
        attemptId: attempt.id,
        status: SalaryProvisioningAttemptStatus.SUCCEEDED,
        completedAt: new Date(),
        failureCode: null,
        failureMessage: null,
      });
    }

    this.logger.info(
      { salaryAccountId: account.id },
      'Paystack salary account assignment confirmed.',
    );
  }

  async handleDvaAssignmentFailure(
    customerCode: string,
    reason?: string,
  ): Promise<void> {
    const account =
      await this.salaryAccountRepository.findAccountByCustomerCode(
        customerCode,
      );

    if (!account || account.status === SalaryAccountStatus.ACTIVE) {
      return;
    }

    const attempt = await this.salaryAccountRepository.findLatestAttempt(
      account.id,
    );

    if (attempt) {
      await this.salaryAccountRepository.updateAttempt({
        attemptId: attempt.id,
        status: SalaryProvisioningAttemptStatus.FAILED,
        failureCode: 'DVA_ASSIGNMENT_FAILED',
        failureMessage: 'Paystack dedicated account assignment failed.',
        completedAt: new Date(),
      });
    }

    await this.salaryAccountRepository.updateAccountFailure({
      salaryAccountId: account.id,
      failureCode: 'DVA_ASSIGNMENT_FAILED',
      failureMessage: USER_SAFE_PROVISIONING_FAILURE,
    });

    this.logger.error(
      {
        salaryAccountId: account.id,
        providerReason: reason,
      },
      'Paystack salary account assignment failed.',
    );
  }
}

export default SalaryAccountService;
