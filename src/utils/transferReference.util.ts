import { randomUUID } from 'node:crypto';

export const makeTransferReference = (): string =>
  `PS${randomUUID().replace(/-/g, '')}`;
