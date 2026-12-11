export interface IDojahIdentityLookupResponse {
  entity?: unknown;
  message?: unknown;
  status?: unknown;
  error?: unknown;
  [key: string]: unknown;
}

export interface IDojahNormalizedIdentity {
  identityFound: boolean;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null;
  phoneNumber: string | null;
  photoAvailable: boolean;
}

export interface IDojahIdentityClient {
  verifyBvn(bvn: string): Promise<IDojahIdentityLookupResponse>;
  verifyNin(nin: string): Promise<IDojahIdentityLookupResponse>;
}
