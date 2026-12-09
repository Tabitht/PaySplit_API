import type { RequestHandler } from 'express';

import { env } from '../config/env.js';

import type { IAuthService } from '../interfaces/auth.interface.js';

import type {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResendVerificationEmailDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from '../dtos/auth.dto.js';

import { AppError } from '../utils/appError.util.js';

export const REFRESH_TOKEN_COOKIE_NAME = 'paysplit_refresh';

const REFRESH_TOKEN_COOKIE_PATH = `${env.API_PREFIX}/auth`;

const REFRESH_TOKEN_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite:
    env.NODE_ENV === 'production' ? ('none' as const) : ('lax' as const),
  path: REFRESH_TOKEN_COOKIE_PATH,
};

class AuthController {
  constructor(private readonly authService: IAuthService) {}

  private getSessionMetadata(req: Parameters<RequestHandler>[0]) {
    return {
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    };
  }

  private setRefreshTokenCookie(
    res: Parameters<RequestHandler>[1],
    refreshToken: string,
    expiresAt: Date,
  ): void {
    res.cookie(REFRESH_TOKEN_COOKIE_NAME, refreshToken, {
      ...REFRESH_TOKEN_COOKIE_OPTIONS,
      maxAge: Math.max(0, expiresAt.getTime() - Date.now()),
    });
  }

  private clearRefreshTokenCookie(res: Parameters<RequestHandler>[1]): void {
    res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, REFRESH_TOKEN_COOKIE_OPTIONS);
  }

  private setNoStoreHeader(res: Parameters<RequestHandler>[1]): void {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
  }

  public register: RequestHandler = async (req, res): Promise<void> => {
    await this.authService.register(req.body as RegisterDto);

    res.status(201).json({
      success: true,
      message:
        'Registration successful. Please check your email to verify your account.',
    });
  };

  public login: RequestHandler = async (req, res): Promise<void> => {
    const session = await this.authService.login(
      req.body as LoginDto,
      this.getSessionMetadata(req),
    );

    this.setRefreshTokenCookie(
      res,
      session.refreshToken,
      session.refreshTokenExpiresAt,
    );

    this.setNoStoreHeader(res);

    res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: {
        user: session.user,
        accessToken: session.accessToken,
      },
    });
  };

  public verifyEmail: RequestHandler = async (req, res): Promise<void> => {
    await this.authService.verifyEmail(req.body as VerifyEmailDto);

    res.status(200).json({
      success: true,
      message: 'Email address verified successfully.',
    });
  };

  public resendVerificationEmail: RequestHandler = async (
    req,
    res,
  ): Promise<void> => {
    await this.authService.resendVerificationEmail(
      req.body as ResendVerificationEmailDto,
    );

    res.status(200).json({
      success: true,
      message:
        'If an account with that email exists and requires verification, a verification email will be sent.',
    });
  };

  public forgotPassword: RequestHandler = async (req, res): Promise<void> => {
    await this.authService.requestPasswordReset(req.body as ForgotPasswordDto);

    res.status(200).json({
      success: true,
      message:
        'If an account with that email exists, password reset instructions will be sent.',
    });
  };

  public resetPassword: RequestHandler = async (req, res): Promise<void> => {
    await this.authService.resetPassword(req.body as ResetPasswordDto);

    res.status(200).json({
      success: true,
      message: 'Password reset successfully. Please log in again.',
    });
  };

  public refresh: RequestHandler = async (req, res): Promise<void> => {
    const refreshToken: unknown = req.cookies?.[REFRESH_TOKEN_COOKIE_NAME];

    if (typeof refreshToken !== 'string' || !refreshToken) {
      throw new AppError('Authentication is no longer valid.', 401);
    }

    const session = await this.authService.refreshSession(
      refreshToken,
      this.getSessionMetadata(req),
    );

    this.setRefreshTokenCookie(
      res,
      session.refreshToken,
      session.refreshTokenExpiresAt,
    );

    this.setNoStoreHeader(res);

    res.status(200).json({
      success: true,
      message: 'Session refreshed successfully.',
      data: {
        user: session.user,
        accessToken: session.accessToken,
      },
    });
  };

  public logout: RequestHandler = async (req, res): Promise<void> => {
    const refreshToken: unknown = req.cookies?.[REFRESH_TOKEN_COOKIE_NAME];

    if (typeof refreshToken === 'string' && refreshToken) {
      await this.authService.logout(refreshToken);
    }

    this.clearRefreshTokenCookie(res);
    this.setNoStoreHeader(res);

    res.status(200).json({
      success: true,
      message: 'Logged out successfully.',
    });
  };

  public changePassword: RequestHandler = async (req, res): Promise<void> => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401);
    }

    await this.authService.changePassword(
      req.auth.id,
      req.body as ChangePasswordDto,
    );

    res.status(200).json({
      success: true,
      message:
        'Password changed successfully. Please log in again on your other devices.',
    });
  };
}

export default AuthController;
