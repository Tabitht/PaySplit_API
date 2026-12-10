import type { PrismaClient } from '../generated/prisma/client.js';

import type {
  IUserProfileRecord,
  IUserProfileRepository,
  IUpdateUserProfile,
} from '../interfaces/user.interface.js';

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
}

export default UserRepository;
