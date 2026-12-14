import TransactionRepository from '../../../src/repositories/transaction.repository.js';
import {
  cleanTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
  testPrisma,
} from '../../setup/testDatabase.js';

const repository = new TransactionRepository(testPrisma);

const createUser = async () =>
  testPrisma.user.create({
    data: {
      firstName: 'Test',
      lastName: 'User',
      email: 'transaction@example.com',
      passwordHash: 'test-password-hash',
      emailVerifiedAt: new Date(),
    },
  });

const createTransaction = async (userId: string, reference: string) => {
  const transaction = await testPrisma.financialTransaction.create({
    data: {
      userId,
      reference,
      type: 'SALARY_RECEIVED',
      status: 'SUCCESSFUL',
      amount: BigInt(500000),
      description: 'Salary received',
      sourceAccountType: 'PROVIDER',
      destinationAccountType: 'SALARY_ACCOUNT',
      destinationAccountId: 'salary-account-1',
      providerReference: reference,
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

  return transaction;
};

describe('TransactionRepository integration tests', () => {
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

  it('should retrieve paginated transaction details and statements', async () => {
    const user = await createUser();
    const transaction = await createTransaction(user.id, 'salary:provider-ref');

    const page = await repository.findPage({
      userId: user.id,
      page: 1,
      limit: 20,
    });

    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({
      id: transaction.id,
      reference: 'salary:provider-ref',
      status: 'SUCCESSFUL',
    });
    expect(page.items[0]?.ledgerEntries).toHaveLength(2);

    const details = await repository.findById(user.id, transaction.id);
    expect(details?.ledgerEntries).toHaveLength(2);

    const statement = await repository.findStatement({
      userId: user.id,
      from: new Date(Date.now() - 60_000),
      to: new Date(Date.now() + 60_000),
    });
    expect(statement).toHaveLength(1);
  });

  it('should reject an unbalanced ledger transaction', async () => {
    const user = await createUser();
    const transaction = await testPrisma.financialTransaction.create({
      data: {
        userId: user.id,
        reference: 'salary:unbalanced',
        type: 'SALARY_RECEIVED',
        status: 'SUCCESSFUL',
        amount: BigInt(1000),
        sourceAccountType: 'PROVIDER',
        destinationAccountType: 'SALARY_ACCOUNT',
      },
    });

    await expect(
      testPrisma.$transaction(async (tx) => {
        await tx.financialLedgerEntry.create({
          data: {
            transactionId: transaction.id,
            accountType: 'PROVIDER',
            side: 'DEBIT',
            amount: BigInt(1000),
            balanceBefore: BigInt(1000),
            balanceAfter: BigInt(0),
          },
        });
      }),
    ).rejects.toThrow();
  });
});
