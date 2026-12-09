import { z } from 'zod';
import { updateUserProfileSchema } from '../schemas/user.schema.js';

export type UpdateUserProfileDto = z.infer<typeof updateUserProfileSchema>;

export interface UserProfileDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  countryCode: string | null;
  phoneNumber: string | null;
  emailVerifiedAt: Date | null;
  onboardingCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}
