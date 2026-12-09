import { SignJWT, jwtVerify } from 'jose';

import { env } from '../config/env.js';

export type AuthRole = 'USER' | 'ADMIN';

export interface IAccessTokenPayload {
  userId: string;
  role: AuthRole;
}

const JWT_SECRET = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

export const signAccessToken = async (
  payload: IAccessTokenPayload,
): Promise<string> => {
  return new SignJWT({
    role: payload.role,
    tokenType: 'access',
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(payload.userId)
    .setIssuer(env.APP_URL)
    .setAudience(env.APP_URL)
    .setIssuedAt()
    .setExpirationTime(env.JWT_ACCESS_EXPIRES_IN)
    .sign(JWT_SECRET);
};

export const verifyAccessToken = async (
  token: string,
): Promise<IAccessTokenPayload | null> => {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: env.APP_URL,
      audience: env.APP_URL,
    });

    if (
      typeof payload.sub !== 'string' ||
      (payload.role !== 'USER' && payload.role !== 'ADMIN') ||
      payload.tokenType !== 'access'
    ) {
      return null;
    }

    return {
      userId: payload.sub,
      role: payload.role,
    };
  } catch {
    return null;
  }
};
