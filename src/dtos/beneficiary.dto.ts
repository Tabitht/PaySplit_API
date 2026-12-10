import type { BeneficiaryCategory } from '../generated/prisma/client.js';

export interface LookupBeneficiaryAccountDto {
  bankCode: string;
  accountNumber: string;
}

export interface BeneficiaryAccountLookupDto {
  accountName: string;
  bankName: string;
  bankCode: string;
  maskedAccountNumber: string;
}

export interface CreateBeneficiaryDto {
  name: string;
  category: BeneficiaryCategory;
  bankCode: string;
  accountNumber: string;
  confirmedAccountName: string;
  narration?: string | null;
}

export interface UpdateBeneficiaryDto {
  name?: string;
  category?: BeneficiaryCategory;
  bankCode?: string;
  accountNumber?: string;
  confirmedAccountName?: string;
  narration?: string | null;
}

export interface BeneficiaryDto {
  id: string;
  name: string;
  category: BeneficiaryCategory;
  bankName: string;
  bankCode: string;
  maskedAccountNumber: string;
  accountName: string | null;
  narration: string | null;
  verificationStatus: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface BeneficiaryDetailsDto extends BeneficiaryDto {
  linkedRule: {
    id: string;
    name: string;
    status: string;
    destinationType: string;
    allocationMethod: string;
    fixedAmount: string | null;
    percentageBps: number | null;
    priority: number;
  } | null;
}
