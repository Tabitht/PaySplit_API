import type { SalaryAccountStatus } from '../generated/prisma/client.js';

export interface ISalaryAccountDto {
  id: string;
  status: SalaryAccountStatus;
  accountName: string | null;
  accountNumber: string | null;
  accountNumberLast4: string | null;
  bankName: string | null;
  bankSlug: string | null;
  currency: string;
  availableBalance: string;
  assignedAt: Date | null;
  failureMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISalaryAccountProvisioningDto {
  message: string;
  status: SalaryAccountStatus;
}

export interface IPaystackIdentificationDto {
  message: string;
  status: 'PENDING' | 'APPROVED' | 'FAILED';
}

export interface ISalarySettingsDto {
  expectedSalaryDay: number | null;
  timezone: string;
  nextExpectedSalaryDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUpdateSalarySettingsDto {
  message: string;
  settings: ISalarySettingsDto;
}
