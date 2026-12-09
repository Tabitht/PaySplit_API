import { randomUUID } from 'node:crypto';

import EmailOutboxRepository from '../../../src/repositories/email-outbox.repository.js';
import {
  cleanTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
  testPrisma,
} from '../../setup/testDatabase.js';

const repository = new EmailOutboxRepository(testPrisma);

const createOutboxEmail = async (maxAttempts = 5) => {
  return testPrisma.outboxEmail.create({
    data: {
      deduplicationKey: randomUUID(),
      recipient: 'test@example.com',
      type: 'VERIFY_EMAIL',
      encryptedPayload: 'encrypted-test-payload',
      maxAttempts,
      availableAt: new Date(Date.now() - 60_000),
    },
  });
};

const createClaimData = (lockToken: string) => ({
  limit: 10,
  now: new Date(),
  staleLockBefore: new Date(Date.now() - 60_000),
  lockToken,
});

describe('EmailOutboxRepository integration tests', () => {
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

  describe('claimAvailableEmails', () => {
    it('should claim pending emails and increment their attempts', async () => {
      const email = await createOutboxEmail();

      const claimedEmails = await repository.claimAvailableEmails(
        createClaimData('worker-lock-1'),
      );

      expect(claimedEmails).toHaveLength(1);
      expect(claimedEmails[0]).toMatchObject({
        id: email.id,
        recipient: email.recipient,
        type: email.type,
        attempts: 1,
        maxAttempts: 5,
        lockToken: 'worker-lock-1',
      });

      const updatedEmail = await testPrisma.outboxEmail.findUnique({
        where: { id: email.id },
      });

      expect(updatedEmail).toMatchObject({
        status: 'PROCESSING',
        attempts: 1,
        lockToken: 'worker-lock-1',
      });
    });

    it('should not allow concurrent workers to claim the same email', async () => {
      await createOutboxEmail();

      const [firstWorker, secondWorker] = await Promise.all([
        repository.claimAvailableEmails(createClaimData('worker-lock-1')),
        repository.claimAvailableEmails(createClaimData('worker-lock-2')),
      ]);

      expect(firstWorker.length + secondWorker.length).toBe(1);
    });
  });

  describe('markEmailAsSent', () => {
    it('should mark a claimed email as sent with the correct lock token', async () => {
      const email = await createOutboxEmail();

      await repository.claimAvailableEmails(createClaimData('worker-lock-1'));

      const result = await repository.markEmailAsSent({
        emailId: email.id,
        lockToken: 'worker-lock-1',
        sentAt: new Date(),
      });

      expect(result).toBe(true);

      const updatedEmail = await testPrisma.outboxEmail.findUnique({
        where: { id: email.id },
      });

      expect(updatedEmail).toMatchObject({
        status: 'SENT',
        lockToken: null,
        lockedAt: null,
      });

      expect(updatedEmail?.sentAt).toBeInstanceOf(Date);
    });

    it('should not mark an email as sent with an incorrect lock token', async () => {
      const email = await createOutboxEmail();

      await repository.claimAvailableEmails(createClaimData('worker-lock-1'));

      const result = await repository.markEmailAsSent({
        emailId: email.id,
        lockToken: 'incorrect-lock-token',
        sentAt: new Date(),
      });

      expect(result).toBe(false);

      const updatedEmail = await testPrisma.outboxEmail.findUnique({
        where: { id: email.id },
      });

      expect(updatedEmail?.status).toBe('PROCESSING');
    });
  });

  describe('scheduleEmailRetry', () => {
    it('should return an email to pending when retries remain', async () => {
      const email = await createOutboxEmail(3);

      const [claimedEmail] = await repository.claimAvailableEmails(
        createClaimData('worker-lock-1'),
      );

      const retryAt = new Date(Date.now() + 60_000);

      const result = await repository.scheduleEmailRetry({
        emailId: email.id,
        lockToken: 'worker-lock-1',
        attempts: claimedEmail!.attempts,
        maxAttempts: claimedEmail!.maxAttempts,
        retryAt,
        error: 'Temporary email provider failure',
      });

      expect(result).toBe(true);

      const updatedEmail = await testPrisma.outboxEmail.findUnique({
        where: { id: email.id },
      });

      expect(updatedEmail).toMatchObject({
        status: 'PENDING',
        lockToken: null,
        lockedAt: null,
        lastError: 'Temporary email provider failure',
      });

      expect(updatedEmail?.availableAt.getTime()).toBe(retryAt.getTime());
    });

    it('should mark an email as failed when retry attempts are exhausted', async () => {
      const email = await createOutboxEmail(1);

      const [claimedEmail] = await repository.claimAvailableEmails(
        createClaimData('worker-lock-1'),
      );

      const result = await repository.scheduleEmailRetry({
        emailId: email.id,
        lockToken: 'worker-lock-1',
        attempts: claimedEmail!.attempts,
        maxAttempts: claimedEmail!.maxAttempts,
        retryAt: new Date(Date.now() + 60_000),
        error: 'Maximum retries reached',
      });

      expect(result).toBe(true);

      const updatedEmail = await testPrisma.outboxEmail.findUnique({
        where: { id: email.id },
      });

      expect(updatedEmail).toMatchObject({
        status: 'FAILED',
        lockToken: null,
        lockedAt: null,
        lastError: 'Maximum retries reached',
      });
    });
  });
});
