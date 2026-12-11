import express from 'express';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';

import { env } from './config/env.js';
import { logger } from './config/logger.js';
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

const require = createRequire(import.meta.url);
const helmet = require('helmet') as typeof import('helmet').default;

const app: express.Application = express();
const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));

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
app.use(
  (
    pinoHttp as unknown as (options: {
      logger: typeof logger;
    }) => express.RequestHandler
  )({ logger }),
);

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

// Public assets are served by Vercel's CDN and by Express in local/Render environments.
app.use(express.static(publicDirectory));

// API documentation
app.get(['/api-docs', '/api-docs/'], (_request, response) => {
  response.type('html').send(`
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>PaySplit API Documentation</title>
        <link rel="icon" type="image/png" href="/swagger-ui/favicon-32x32.png" />
        <link rel="stylesheet" href="/swagger-ui/swagger-ui.css" />
        <script defer src="/swagger-ui/swagger-ui-bundle.js"></script>
        <script defer src="/swagger-ui/swagger-ui-standalone-preset.js"></script>
        <script defer src="/swagger-ui/swagger-initializer.js"></script>
      </head>
      <body>
        <div id="swagger-ui"></div>
      </body>
    </html>
  `);
});

app.get('/api-docs.json', (_request, response) => {
  response.json(swaggerSpec);
});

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

// Handle unknown routes
app.use(notFoundHandler);

// Central error handler
app.use(errorHandler);

export default app;
