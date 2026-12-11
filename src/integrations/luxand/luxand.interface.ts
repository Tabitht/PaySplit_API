export interface ILuxandLivenessResult {
  isLive: boolean;
  confidenceScore: number | null;
}

export interface ILuxandLivenessClient {
  detectLiveness(
    photo: Buffer,
    contentType: string,
  ): Promise<ILuxandLivenessResult>;
}
