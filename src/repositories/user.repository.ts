import type { PrismaClient } from '../generated/prisma/client.js';

import type {
  IUserProfileRecord,
  IUserProfileRepository,
  IUpdateUserProfile,
} from '../interfaces/user.interface.js';
import { AppError } from '../utils/appError.util.js';

class UserRepository implements IUserProfileRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private mapProfile(user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    countryCode: string | null;
    phoneNumber: string | null;
    emailVerifiedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    kycProfile: {
      status: IUserProfileRecord['kycStatus'] & {};
      livenessStatus: NonNullable<IUserProfileRecord['kycLivenessStatus']>;
    } | null;
  }): IUserProfileRecord {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      countryCode: user.countryCode,
      phoneNumber: user.phoneNumber,
      emailVerifiedAt: user.emailVerifiedAt,
      kycStatus: user.kycProfile?.status ?? null,
      kycLivenessStatus: user.kycProfile?.livenessStatus ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async findProfileByUserId(
    userId: string,
  ): Promise<IUserProfileRecord | null> {
    const user = await this.prisma.user.findFirst({
      where: {
        id: userId,
        deletedAt: null,
      },
      include: {
        kycProfile: {
          select: {
            status: true,
            livenessStatus: true,
          },
        },
      },
    });

    if (!user) {
      return null;
    }

    return this.mapProfile(user);
  }

  async findPasswordHashByUserId(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findFirst({
      where: {
        id: userId,
        deletedAt: null,
      },
      select: { passwordHash: true },
    });

    return user?.passwordHash ?? null;
  }

  async updateProfile(data: IUpdateUserProfile): Promise<IUserProfileRecord> {
    const user = await this.prisma.user.update({
      where: {
        id: data.userId,
      },
      data: {
        countryCode: data.countryCode,
        phoneNumber: data.phoneNumber,
      },
      include: {
        kycProfile: {
          select: {
            status: true,
            livenessStatus: true,
          },
        },
      },
    });

    return this.mapProfile(user);
  }

  async closeAccount(userId: string, closedAt: Date): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const account = await transaction.salaryAccount.findUnique({
        where: { userId },
        select: { availableBalance: true },
      });

      if (account && account.availableBalance > BigInt(0)) {
        throw new AppError(
          'Account closure requires a zero salary-account balance.',
          409,
        );
      }

      const pendingFinancialActivity =
        (await transaction.splitExecution.count({
          where: {
            userId,
            status: 'PENDING',
          },
        })) +
        (await transaction.beneficiaryTransfer.count({
          where: {
            allocation: {
              execution: {
                userId,
              },
            },
            status: {
              in: ['QUEUED', 'PROCESSING', 'PENDING', 'UNKNOWN'],
            },
          },
        }));

      if (pendingFinancialActivity > 0) {
        throw new AppError(
          'Account closure requires all pending financial activity to finish.',
          409,
        );
      }

      const closed = await transaction.user.updateMany({
        where: {
          id: userId,
          deletedAt: null,
        },
        data: {
          deletedAt: closedAt,
        },
      });

      if (closed.count !== 1) {
        return false;
      }

      await transaction.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
        },
        data: {
          revokedAt: closedAt,
        },
      });

      await transaction.resetToken.updateMany({
        where: {
          userId,
          usedAt: null,
        },
        data: {
          usedAt: closedAt,
        },
      });

      await transaction.verificationToken.updateMany({
        where: {
          userId,
          usedAt: null,
        },
        data: {
          usedAt: closedAt,
        },
      });

      return true;
    });
  }
}

export default UserRepository;
