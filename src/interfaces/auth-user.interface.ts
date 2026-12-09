export interface IAuthenticatedUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED';
  countryCode: string | null;
  phoneNumber: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: Date | null;
}
