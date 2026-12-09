import type { IAuthenticatedUser } from '../interfaces/auth-user.interface.js';

declare global {
  namespace Express {
    interface Request {
      auth?: IAuthenticatedUser;
    }
  }
}

export {};
