import type { Request, Response } from 'express';

import type { IDashboardService } from '../interfaces/dashboard.interface.js';

class DashboardController {
  constructor(private readonly dashboardService: IDashboardService) {}

  getDashboard = async (req: Request, res: Response): Promise<void> => {
    const dashboard = await this.dashboardService.getDashboard(req.auth!.id);

    res.status(200).json({
      success: true,
      message: 'Dashboard retrieved successfully.',
      data: dashboard,
    });
  };
}

export default DashboardController;
