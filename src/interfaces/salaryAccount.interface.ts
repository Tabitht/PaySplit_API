import {
  SalaryAccountProvider,
  SalaryAccountStatus,
  SalaryProvisioningAttemptStatus,
} from '../generated/prisma/client.js';

import type {
  ISalaryAccountDto,
  ISalaryAccountProvisioningDto,
  IPaystackIdentificationDto,
  ISalarySettingsDto,
} from '../dtos/salaryAccount.dto.js';

export interface ISalaryAccountRecord {
  id: string;
  userId: string;
  provider: SalaryAccountProvider;
  status: SalaryAccountStatus;
  providerCustomerId: string | null;
  providerCustomerCode: string | null;
  providerAccountId: string | null;
  accountName: string | null;
  accountNumberEncrypted: string | null;
  accountNumberLast4: string | null;
  accountNumberFingerprint: string | null;
  bankName: string | null;
  bankSlug: string | null;
  currency: string;
  availableBalance: bigint;
  failureCode: string | null;
  failureMessage: string | null;
  assignedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISalaryAccountProvisioningAttemptRecord {
  id: string;
  salaryAccountId: string;
  attemptNumber: number;
  idempotencyKey: string;
  status: SalaryProvisioningAttemptStatus;
  providerCustomerCode: string | null;
  providerRequestId: string | null;
  failureCode: string | null;
  failureMessage: string | null;
  nextRetryAt: Date | null;
  startedAt: Date;
  submittedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISalarySettingsRecord {
  id: string;
  userId: string;
  expectedSalaryDay: number | null;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISalaryAccountUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string | null;
}

export interface ISalaryProvisioningContext {
  user: ISalaryAccountUser;
  account: ISalaryAccountRecord;
  attempt: ISalaryAccountProvisioningAttemptRecord | null;
  isNewAttempt: boolean;
}

export interface ISubmitPaystackIdentification {
  userId: string;
  bvn: string;
  accountNumber: string;
  bankCode: string;
  consent: true;
}

export interface ISubmitMonnifyIdentification {
  userId: string;
  bvn: string;
  consent: true;
}

export interface ICreateSalaryAccountInput {
  userId: string;
}

export interface IUpdateExpectedSalarySettingsInput {
  userId: string;
  expectedSalaryDay: number | null;
  timezone?: string;
}

export interface ISalaryAccountRepository {
  startProvisioning(
    userId: string,
    provider?: SalaryAccountProvider,
  ): Promise<ISalaryProvisioningContext | null>;

  findAccountByUserId(userId: string): Promise<ISalaryAccountRecord | null>;

  findAccountByCustomerCode(
    customerCode: string,
  ): Promise<ISalaryAccountRecord | null>;

  findLatestAttempt(
    salaryAccountId: string,
  ): Promise<ISalaryAccountProvisioningAttemptRecord | null>;

  updateCustomerDetails(input: {
    salaryAccountId: string;
    attemptId: string;
    providerCustomerId: string;
    providerCustomerCode: string;
  }): Promise<void>;

  updateAttempt(input: {
    attemptId: string;
    status: SalaryProvisioningAttemptStatus;
    failureCode?: string | null;
    failureMessage?: string | null;
    submittedAt?: Date | null;
    completedAt?: Date | null;
  }): Promise<void>;

  updateAccountFailure(input: {
    salaryAccountId: string;
    failureCode: string;
    failureMessage: string;
  }): Promise<void>;

  updateAccountAssignment(input: {
    salaryAccountId: string;
    providerAccountId: string;
    accountName: string;
    accountNumberEncrypted: string;
    accountNumberLast4: string;
    accountNumberFingerprint: string;
    bankName: string;
    bankSlug: string;
    currency: string;
    assignedAt: Date;
  }): Promise<void>;

  getOrCreateSettings(userId: string): Promise<ISalarySettingsRecord>;

  updateSettings(input: {
    userId: string;
    expectedSalaryDay: number | null;
    timezone: string;
  }): Promise<ISalarySettingsRecord>;
}

export interface ISalaryAccountService {
  getSalaryAccount(userId: string): Promise<ISalaryAccountDto | null>;

  provisionSalaryAccount(
    input: ICreateSalaryAccountInput,
  ): Promise<ISalaryAccountProvisioningDto>;

  submitCustomerIdentification(
    input: ISubmitPaystackIdentification,
  ): Promise<IPaystackIdentificationDto>;

  getSalarySettings(userId: string): Promise<ISalarySettingsDto>;

  updateExpectedSalarySettings(
    input: IUpdateExpectedSalarySettingsInput,
  ): Promise<ISalarySettingsDto>;
}

export interface IMonnifySalaryAccountService {
  getSalaryAccount(userId: string): Promise<ISalaryAccountDto | null>;

  provisionSalaryAccount(
    input: ICreateSalaryAccountInput,
  ): Promise<ISalaryAccountProvisioningDto>;

  submitCustomerIdentification(
    input: ISubmitMonnifyIdentification,
  ): Promise<IPaystackIdentificationDto>;

  getSalarySettings(userId: string): Promise<ISalarySettingsDto>;

  updateExpectedSalarySettings(
    input: IUpdateExpectedSalarySettingsInput,
  ): Promise<ISalarySettingsDto>;
}
