import { env } from '../../config/env.js';
import { AppError } from '../../utils/appError.util.js';

import type {
  IBeneficiaryAccountLookup,
  IBeneficiaryAccountLookupResult,
  IBeneficiaryBank,
} from '../../interfaces/beneficiary.interface.js';

interface IPaystackBankResponse {
  name?: unknown;
  code?: unknown;
  slug?: unknown;
  active?: unknown;
}

interface IPaystackAccountResponse {
  account_name?: unknown;
  account_number?: unknown;
}

interface IPaystackResponse<T> {
  status?: unknown;
  message?: unknown;
  data?: T;
}

class PaystackBankIntegration implements IBeneficiaryAccountLookup {
  private readonly baseUrl: string;
  private readonly secretKey: string | undefined;
  private readonly requestTimeout = 10_000;

  constructor() {
    this.baseUrl = env.PAYSTACK_BASE_URL.replace(/\/+$/, '');
    this.secretKey = env.PAYSTACK_SECRET_KEY;
  }

  private getSecretKey(): string {
    if (!this.secretKey) {
      throw new AppError('Paystack secret key is not configured.', 503);
    }

    return this.secretKey;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }

  private getProviderMessage(payload: unknown): string | null {
    if (!this.isRecord(payload)) {
      return null;
    }

    return typeof payload['message'] === 'string' ? payload['message'] : null;
  }

  private async request<T>(
    path: string,
    query?: Record<string, string>,
  ): Promise<IPaystackResponse<T>> {
    const url = new URL(`${this.baseUrl}${path}`);

    if (query) {
      for (const [key, value] of Object.entries(query)) {
        url.searchParams.set(key, value);
      }
    }

    let response: Response;

    try {
      response = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.getSecretKey()}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(this.requestTimeout),
      });
    } catch {
      throw new AppError(
        'Unable to reach the payment provider. Please try again shortly.',
        503,
      );
    }

    let payload: unknown;

    try {
      payload = await response.json();
    } catch {
      throw new AppError(
        'The payment provider returned an invalid response.',
        502,
      );
    }

    if (!response.ok) {
      const providerMessage = this.getProviderMessage(payload);

      if (response.status === 429) {
        throw new AppError(
          'The payment provider has temporarily limited account verification. Please try again later.',
          429,
        );
      }

      if (response.status === 400 || response.status === 404) {
        throw new AppError(
          providerMessage ??
            'The supplied bank or account details could not be verified.',
          422,
        );
      }

      throw new AppError(
        'The payment provider could not process the request. Please try again later.',
        503,
      );
    }

    if (
      !this.isRecord(payload) ||
      payload['status'] !== true ||
      !('data' in payload)
    ) {
      const providerMessage = this.getProviderMessage(payload);

      throw new AppError(
        providerMessage ??
          'The payment provider could not verify the supplied details.',
        422,
      );
    }

    return payload as IPaystackResponse<T>;
  }

  async getBanks(): Promise<IBeneficiaryBank[]> {
    const banks: IBeneficiaryBank[] = [];
    const perPage = 100;
    const maximumPages = 10;

    for (let page = 1; page <= maximumPages; page += 1) {
      const response = await this.request<IPaystackBankResponse[]>('/bank', {
        country: 'nigeria',
        perPage: String(perPage),
        page: String(page),
      });

      if (!Array.isArray(response.data)) {
        throw new AppError(
          'Unable to retrieve the supported banks from the payment provider.',
          502,
        );
      }

      const pageBanks = response.data
        .filter(
          (bank): bank is IPaystackBankResponse =>
            this.isRecord(bank) &&
            typeof bank.name === 'string' &&
            (typeof bank.code === 'string' || typeof bank.code === 'number') &&
            bank.active !== false,
        )
        .map((bank) => ({
          name: bank.name as string,
          code: String(bank.code),
          slug: typeof bank.slug === 'string' ? bank.slug : null,
        }));

      banks.push(...pageBanks);

      if (response.data.length < perPage) {
        break;
      }
    }

    return banks;
  }

  async lookupAccount(
    accountNumber: string,
    bankCode: string,
  ): Promise<IBeneficiaryAccountLookupResult> {
    const banks = await this.getBanks();

    const selectedBank = banks.find((bank) => bank.code === bankCode);

    if (!selectedBank) {
      throw new AppError(
        'The selected bank is not currently supported. Please select another bank.',
        422,
      );
    }

    const response = await this.request<IPaystackAccountResponse>(
      '/bank/resolve',
      {
        account_number: accountNumber,
        bank_code: bankCode,
      },
    );

    const resolvedAccount = response.data;

    if (
      !resolvedAccount ||
      typeof resolvedAccount.account_name !== 'string' ||
      typeof resolvedAccount.account_number !== 'string'
    ) {
      throw new AppError(
        'The bank account could not be verified. Check the account number and selected bank.',
        422,
      );
    }

    if (resolvedAccount.account_number !== accountNumber) {
      throw new AppError(
        'The payment provider returned account details that do not match the supplied account number.',
        422,
      );
    }

    return {
      accountName: resolvedAccount.account_name,
      accountNumber: resolvedAccount.account_number,
      bankCode,
      bankName: selectedBank.name,
      providerReference: null,
    };
  }
}

export default PaystackBankIntegration;
