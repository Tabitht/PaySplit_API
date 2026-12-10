import type { Request, Response } from 'express';

import type { ISplitExecutionService } from '../interfaces/splitExecution.interface.js';

class SplitExecutionController {
  constructor(private readonly service: ISplitExecutionService) {}

  async previewRunNow(req: Request, res: Response): Promise<void> {
    const preview = await this.service.previewRunNow(req.auth!.id);
    res.status(200).json({
      success: true,
      message: 'Manual split preview retrieved successfully.',
      data: preview,
    });
  }

  async runNow(req: Request, res: Response): Promise<void> {
    const execution = await this.service.runNow(req.auth!.id);
    res.status(201).json({
      success: true,
      message: 'Manual split executed.',
      data: execution,
    });
  }

  async getExecutions(req: Request, res: Response): Promise<void> {
    const executions = await this.service.getExecutions(req.auth!.id);
    res.status(200).json({
      success: true,
      message: 'Split execution history retrieved successfully.',
      data: executions,
    });
  }

  async getExecutionById(req: Request, res: Response): Promise<void> {
    const executionId = Array.isArray(req.params.executionId)
      ? req.params.executionId[0]!
      : req.params.executionId!;
    const execution = await this.service.getExecutionById(
      req.auth!.id,
      executionId,
    );
    res.status(200).json({
      success: true,
      message: 'Split execution retrieved successfully.',
      data: execution,
    });
  }
}

export default SplitExecutionController;
