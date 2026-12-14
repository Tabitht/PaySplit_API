import express from 'express';
import { createRequire } from 'node:module';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';

import { env } from './config/env.js';
import httpLogger from './middleware/httpLogger.middleware.js';
import { swaggerSpec } from './config/swagger.js';

import healthRouter from './routes/health.route.js';

import { globalApiRateLimiter } from './middleware/rateLimiter.middleware.js';

import { notFoundHandler } from './middleware/notFound.middleware.js';

import { errorHandler } from './middleware/errorHandler.middleware.js';

import authRoutes from './routes/auth.route.js';
import kycRoutes from './routes/kyc.route.js';
import userRoutes from './routes/user.route.js';
import walletRoutes from './routes/wallet.route.js';
import beneficiaryRoutes from './routes/beneficiary.route.js';
import splitRuleRoutes from './routes/splitRule.route.js';
import splitExecutionRoutes from './routes/splitExecution.route.js';
import salaryAccountRouter from './routes/salaryAccount.route.js';
import paystackRoutes from './routes/paystack.route.js';
import monnifyRoutes from './routes/monnify.route.js';
import beneficiaryTransferRoutes from './routes/beneficiaryTransfer.route.js';
import transactionRoutes from './routes/transaction.route.js';
import dashboardRoutes from './routes/dashboard.route.js';
import notificationPreferenceRoutes from './routes/notificationPreference.route.js';

const require = createRequire(import.meta.url);
const helmet = require('helmet') as typeof import('helmet').default;

const app: express.Application = express();

// Paystack must verify the exact raw JSON body.
app.use(
  `${env.API_PREFIX}/paystack`,
  express.raw({ type: 'application/json', limit: '10kb' }),
);

// Monnify must verify the exact raw JSON body.
app.use(
  `${env.API_PREFIX}/monnify`,
  express.raw({ type: 'application/json', limit: '10kb' }),
);

// HTTP request logging
app.use(httpLogger);

// Security headers
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  }),
);

// Request body parsing
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Cookie parsing
app.use(cookieParser());

// API documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// API Landing page
app.use(express.static('public'));

// Health endpoints
app.use('/health', healthRouter);

// Global API rate limiting
app.use(env.API_PREFIX, globalApiRateLimiter);

// Feature routes
app.use(`${env.API_PREFIX}/auth`, authRoutes);
app.use(`${env.API_PREFIX}/kyc`, kycRoutes);
app.use(`${env.API_PREFIX}/profile`, userRoutes);
app.use(`${env.API_PREFIX}/wallets`, walletRoutes);
app.use(`${env.API_PREFIX}/beneficiaries`, beneficiaryRoutes);
app.use(`${env.API_PREFIX}/split-rules`, splitRuleRoutes);
app.use(`${env.API_PREFIX}/split-executions`, splitExecutionRoutes);
app.use(env.API_PREFIX, salaryAccountRouter);
app.use(`${env.API_PREFIX}/paystack`, paystackRoutes);
app.use(`${env.API_PREFIX}/monnify`, monnifyRoutes);
app.use(`${env.API_PREFIX}/beneficiary-transfers`, beneficiaryTransferRoutes);
app.use(`${env.API_PREFIX}/transactions`, transactionRoutes);
app.use(`${env.API_PREFIX}/dashboard`, dashboardRoutes);
app.use(
  `${env.API_PREFIX}/notification-preferences`,
  notificationPreferenceRoutes,
);

// Handle unknown routes
app.use(notFoundHandler);

// Central error handler
app.use(errorHandler);

export default app;
