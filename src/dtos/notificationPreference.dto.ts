export interface NotificationPreferenceDto {
  optionalEmailEnabled: boolean;
  optionalPushEnabled: boolean;
  optionalSmsEnabled: boolean;
  supportedOptionalChannels: Array<'EMAIL' | 'PUSH'>;
  mandatoryChannels: Array<'EMAIL'>;
  createdAt: Date;
  updatedAt: Date;
}
