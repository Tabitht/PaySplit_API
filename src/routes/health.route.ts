import { Router } from 'express';

import {
  livenessCheck,
  readinessCheck,
} from '../controllers/health.controller.js';

const healthRouter: Router = Router();

/**
 * @openapi
 * /health/live:
 *   get:
 *     summary: Check application liveness
 *     description: Confirms that the PaySplit API process is running.
 *     servers:
 *       - url: /
 *         description: Health endpoints are mounted outside the API prefix.
 *     tags:
 *       - Health
 *     responses:
 *       200:
 *         description: Application is running.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: PaySplit API is running.
 */
healthRouter.get('/live', livenessCheck);

/**
 * @openapi
 * /health/ready:
 *   get:
 *     summary: Check application readiness
 *     description: Checks whether the API can communicate with PostgreSQL.
 *     servers:
 *       - url: /
 *         description: Health endpoints are mounted outside the API prefix.
 *     tags:
 *       - Health
 *     responses:
 *       200:
 *         description: Application and database are ready.
 *       503:
 *         description: A required dependency is unavailable.
 */
healthRouter.get('/ready', readinessCheck);

export default healthRouter;
