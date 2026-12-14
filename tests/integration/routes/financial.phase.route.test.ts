import request from 'supertest';

import app from '../../../src/app.js';
import { signAccessToken } from '../../../src/utils/jwt.util.js';
import {
  cleanTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
  testPrisma,
} from '../../setup/testDatabase.js';

describe('Dashboard, transaction and notification routes', () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  beforeEach(async () => {
    await cleanTestDatabase();
  });

  afterAll(async () => {
    await cleanTestDatabase();
    await disconnectTestDatabase();
  });

  it('should expose dashboard, transaction history and notification preferences', async () => {
    const user = await testPrisma.user.create({
      data: {
        firstName: 'Test',
        lastName: 'User',
        email: 'financial-phase@example.com',
        passwordHash: 'test-password-hash',
        emailVerifiedAt: new Date(),
      },
    });

    await testPrisma.salaryAccount.create({
      data: {
        userId: user.id,
        status: 'ACTIVE',
        availableBalance: BigInt(250000),
        providerCustomerCode: 'customer-code',
        providerAccountId: 'provider-account-id',
        accountName: 'PaySplit Salary',
        accountNumberEncrypted: 'encrypted-account-number',
        accountNumberLast4: '1234',
        accountNumberFingerprint: 'account-fingerprint',
        bankName: 'Test Bank',
        bankSlug: 'test-bank',
        assignedAt: new Date(),
      },
    });

    await testPrisma.salarySettings.create({
      data: {
        userId: user.id,
        expectedSalaryDay: 25,
        timezone: 'Africa/Lagos',
      },
    });

    await testPrisma.wallet.create({
      data: {
        userId: user.id,
        name: 'Savings',
        category: 'SAVINGS',
        balance: BigInt(100000),
      },
    });

    const transaction = await testPrisma.financialTransaction.create({
      data: {
        userId: user.id,
        reference: 'salary:provider-ref',
        type: 'SALARY_RECEIVED',
        status: 'SUCCESSFUL',
        amount: BigInt(500000),
        description: 'Salary received',
        sourceAccountType: 'PROVIDER',
        destinationAccountType: 'SALARY_ACCOUNT',
        destinationAccountId: 'salary-account-1',
        providerReference: 'provider-ref',
        completedAt: new Date(),
      },
    });

    await testPrisma.financialLedgerEntry.createMany({
      data: [
        {
          transactionId: transaction.id,
          accountType: 'PROVIDER',
          side: 'DEBIT',
          amount: BigInt(500000),
          balanceBefore: BigInt(500000),
          balanceAfter: BigInt(0),
        },
        {
          transactionId: transaction.id,
          accountType: 'SALARY_ACCOUNT',
          accountId: 'salary-account-1',
          side: 'CREDIT',
          amount: BigInt(500000),
          balanceBefore: BigInt(0),
          balanceAfter: BigInt(500000),
        },
      ],
    });

    const token = await signAccessToken({
      userId: user.id,
      role: 'USER',
    });

    const dashboardResponse = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${token}`);

    expect(dashboardResponse.status).toBe(200);
    expect(dashboardResponse.body.data.salaryReceived.amount).toBe('500000');
    expect(dashboardResponse.body.data.totalWalletBalance).toBe('100000');

    const transactionResponse = await request(app)
      .get('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`);

    expect(transactionResponse.status).toBe(200);
    expect(transactionResponse.body.data.items).toHaveLength(1);

    const detailsResponse = await request(app)
      .get(`/api/v1/transactions/${transaction.id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(detailsResponse.status).toBe(200);
    expect(detailsResponse.body.data.ledgerEntries).toHaveLength(2);

    const preferencesResponse = await request(app)
      .get('/api/v1/notification-preferences')
      .set('Authorization', `Bearer ${token}`);

    expect(preferencesResponse.status).toBe(200);
    expect(preferencesResponse.body.data.optionalEmailEnabled).toBe(true);

    const updatePreferencesResponse = await request(app)
      .patch('/api/v1/notification-preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({ optionalEmailEnabled: false });

    expect(updatePreferencesResponse.status).toBe(200);
    expect(updatePreferencesResponse.body.data.optionalEmailEnabled).toBe(
      false,
    );
  });
});
