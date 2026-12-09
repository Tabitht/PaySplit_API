class ResendDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResendDeliveryError';

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export default ResendDeliveryError;
