class SmtpDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SmtpDeliveryError';
  }
}

export default SmtpDeliveryError;
