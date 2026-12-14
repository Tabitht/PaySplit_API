import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { dashboardController } from '../dependencies/dashboard.dependencies.js';

const dashboardRouter: Router = Router();

/**
 * @openapi
 * /dashboard:
 *   get:
 *     summary: Get the authenticated user's financial dashboard
 *     description: Returns authoritative salary, allocation, wallet, split and recent transaction summaries.
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DashboardResponse'
 *       401:
 *         description: Authentication required.
 */
dashboardRouter.get('/', authenticate, dashboardController.getDashboard);

export default dashboardRouter;
