import type {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResendVerificationEmailDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from '../dtos/auth.dto.js';

import type { IAuthenticatedUser } from './auth-user.interface.js';

export interface IAuthUserRecord extends IAuthenticatedUser {
  passwordHash: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IAuthSessionMetadata {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface IRefreshTokenRecord {
  id: string;
  hashedToken: string;
  userId: string;
  tokenFamilyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedBy: string | null;
}

export interface ICreateAuthUser {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
}

export interface ICreateRefreshToken {
  hashedToken: string;
  userId: string;
  tokenFamilyId: string;
  expiresAt: Date;
  ip: string | null;
  userAgent: string | null;
}

export interface ICreateOneTimeToken {
  hashedToken: string;
  userId: string;
  expiresAt: Date;
}

export interface ICreateOutboxEmail {
  deduplicationKey: string;
  recipient: string;
  type: 'VERIFY_EMAIL' | 'RESET_PASSWORD';
  encryptedPayload: string;
  maxAttempts?: number;
}

export interface ICreateUserWithVerification {
  user: ICreateAuthUser;
  verificationToken: ICreateOneTimeToken;
  email: ICreateOutboxEmail;
}

export interface ICreatePasswordResetRequest {
  userId: string;
  resetToken: ICreateOneTimeToken;
  email: ICreateOutboxEmail;
}

export interface ICreateRefreshTokenRotation {
  currentTokenHash: string;
  replacementToken: ICreateRefreshToken;
  rotatedAt: Date;
}

export interface IAuthRepository {
  createUserWithVerification(
    data: ICreateUserWithVerification,
  ): Promise<IAuthUserRecord>;

  findUserByEmail(email: string): Promise<IAuthUserRecord | null>;

  findUserById(userId: string): Promise<IAuthUserRecord | null>;

  verifyEmail(hashedToken: string, verifiedAt: Date): Promise<boolean>;

  createPasswordResetRequest(data: ICreatePasswordResetRequest): Promise<void>;

  resetPassword(
    hashedToken: string,
    passwordHash: string,
    resetAt: Date,
  ): Promise<boolean>;

  updatePasswordAndRevokeSessions(
    userId: string,
    passwordHash: string,
    changedAt: Date,
  ): Promise<void>;

  createVerificationRequest(
    userId: string,
    verificationToken: ICreateOneTimeToken,
    email: ICreateOutboxEmail,
  ): Promise<void>;

  createRefreshToken(data: ICreateRefreshToken): Promise<IRefreshTokenRecord>;

  findRefreshTokenByHash(
    hashedToken: string,
  ): Promise<IRefreshTokenRecord | null>;

  rotateRefreshToken(
    data: ICreateRefreshTokenRotation,
  ): Promise<IRefreshTokenRecord | null>;

  revokeRefreshToken(hashedToken: string, revokedAt: Date): Promise<boolean>;

  revokeAllUserRefreshTokens(userId: string, revokedAt: Date): Promise<void>;

  revokeRefreshTokenFamily(
    tokenFamilyId: string,
    revokedAt: Date,
  ): Promise<void>;
}

export interface IAuthSessionResult {
  user: IAuthenticatedUser;
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export interface IAuthService {
  register(data: RegisterDto): Promise<void>;

  login(
    data: LoginDto,
    metadata: IAuthSessionMetadata,
  ): Promise<IAuthSessionResult>;

  verifyEmail(data: VerifyEmailDto): Promise<void>;

  resendVerificationEmail(data: ResendVerificationEmailDto): Promise<void>;

  requestPasswordReset(data: ForgotPasswordDto): Promise<void>;

  resetPassword(data: ResetPasswordDto): Promise<void>;

  refreshSession(
    refreshToken: string,
    metadata: IAuthSessionMetadata,
  ): Promise<IAuthSessionResult>;

  logout(refreshToken: string): Promise<void>;

  changePassword(userId: string, data: ChangePasswordDto): Promise<void>;
}
