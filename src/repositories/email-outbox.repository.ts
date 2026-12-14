import type { PrismaClient } from '../generated/prisma/client.js';

import type {
  IClaimedOutboxEmail,
  IClaimOutboxEmails,
  ICreateOutboxEmail,
  IEmailOutboxRepository,
  IMarkOutboxEmailSent,
  IScheduleOutboxEmailRetry,
} from '../interfaces/email-outbox.interface.js';

class EmailOutboxRepository implements IEmailOutboxRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createEmail(data: ICreateOutboxEmail): Promise<boolean> {
    try {
      await this.prisma.outboxEmail.create({
        data: {
          deduplicationKey: data.deduplicationKey,
          recipient: data.recipient,
          type: data.type,
          encryptedPayload: data.encryptedPayload,
          ...(data.maxAttempts !== undefined
            ? { maxAttempts: data.maxAttempts }
            : {}),
        },
      });

      return true;
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        return false;
      }

      throw error;
    }
  }

  /**
   * Claims available emails for processing.
   *
   * PostgreSQL row locking with SKIP LOCKED prevents concurrent
   * workers from claiming the same email.
   *
   * Expired processing locks are eligible for recovery.
   */
  async claimAvailableEmails(
    data: IClaimOutboxEmails,
  ): Promise<IClaimedOutboxEmail[]> {
    return this.prisma.$transaction(async (transaction) => {
      // Permanently fail abandoned emails that have exhausted
      // their retry allowance.
      await transaction.$executeRaw`
        UPDATE "OutboxEmail"
        SET
          "status" = 'FAILED',
          "lockedAt" = NULL,
          "lockToken" = NULL,
          "lastError" = COALESCE(
            "lastError",
            'Email processing lease expired after maximum attempts.'
          ),
          "updatedAt" = ${data.now}
        WHERE
          "status" = 'PROCESSING'
          AND "lockedAt" <= ${data.staleLockBefore}
          AND "attempts" >= "maxAttempts"
      `;

      return transaction.$queryRaw<IClaimedOutboxEmail[]>`
        WITH candidates AS (
          SELECT "id"
          FROM "OutboxEmail"
          WHERE
            (
              "status" = 'PENDING'
              AND "availableAt" <= ${data.now}
              AND "attempts" < "maxAttempts"
            )
            OR
            (
              "status" = 'PROCESSING'
              AND "lockedAt" <= ${data.staleLockBefore}
              AND "attempts" < "maxAttempts"
            )
          ORDER BY "availableAt" ASC, "createdAt" ASC
          FOR UPDATE SKIP LOCKED
          LIMIT ${data.limit}
        )
        UPDATE "OutboxEmail" AS email
        SET
          "status" = 'PROCESSING',
          "lockedAt" = ${data.now},
          "lockToken" = ${data.lockToken},
          "attempts" = email."attempts" + 1,
          "updatedAt" = ${data.now}
        FROM candidates
        WHERE email."id" = candidates."id"
        RETURNING
          email."id",
          email."recipient",
          email."type",
          email."encryptedPayload",
          email."attempts",
          email."maxAttempts",
          email."lockToken"
      `;
    });
  }

  /**
   * Marks an email as successfully delivered.
   *
   * The lock token ensures an expired worker cannot update a
   * record that has already been reclaimed by another worker.
   */
  async markEmailAsSent(data: IMarkOutboxEmailSent): Promise<boolean> {
    const result = await this.prisma.outboxEmail.updateMany({
      where: {
        id: data.emailId,
        status: 'PROCESSING',
        lockToken: data.lockToken,
      },
      data: {
        status: 'SENT',
        sentAt: data.sentAt,
        lockedAt: null,
        lockToken: null,
        lastError: null,
      },
    });

    return result.count === 1;
  }

  /**
   * Schedules a retry or permanently fails the email when
   * the maximum number of attempts has been reached.
   */

  async scheduleEmailRetry(data: IScheduleOutboxEmailRetry): Promise<boolean> {
    const hasExhaustedRetries = data.attempts >= data.maxAttempts;

    const updateData = {
      status: hasExhaustedRetries ? ('FAILED' as const) : ('PENDING' as const),
      lockedAt: null,
      lockToken: null,
      lastError: data.error.slice(0, 2000),
      ...(!hasExhaustedRetries && {
        availableAt: data.retryAt,
      }),
    };

    const result = await this.prisma.outboxEmail.updateMany({
      where: {
        id: data.emailId,
        status: 'PROCESSING',
        lockToken: data.lockToken,
      },
      data: updateData,
    });

    return result.count === 1;
  }
}

export default EmailOutboxRepository;
