export interface IEmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface IEmailDeliveryResult {
  messageId: string;
}

export interface IEmailDeliveryClient {
  sendEmail(message: IEmailMessage): Promise<IEmailDeliveryResult>;
}
