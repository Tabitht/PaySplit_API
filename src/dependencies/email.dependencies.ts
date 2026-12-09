import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

import EmailOutboxRepository from '../repositories/email-outbox.repository.js';
import ResendClient from '../integrations/resend/resend.client.js';
import EmailOutboxService from '../services/email-outbox.service.js';
import EmailOutboxWorker from '../jobs/workers/email-outbox.worker.js';

export const emailOutboxRepository = new EmailOutboxRepository(prisma);

export const resendClient = new ResendClient();

export const emailOutboxService = new EmailOutboxService(
  emailOutboxRepository,
  resendClient,
  logger,
);

export const emailOutboxWorker = new EmailOutboxWorker(
  emailOutboxService,
  logger,
);
