class LuxandIntegrationError extends Error {
  public readonly statusCode: number | null;
  public readonly retryable: boolean;

  constructor(
    message: string,
    statusCode: number | null = null,
    retryable = false,
  ) {
    super(message);

    this.name = 'LuxandIntegrationError';
    this.statusCode = statusCode;
    this.retryable = retryable;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export default LuxandIntegrationError;
