import type { Request, Response } from 'express';

import type { ISplitRuleService } from '../interfaces/splitRule.interface.js';

class SplitRuleController {
  constructor(private readonly splitRuleService: ISplitRuleService) {}

  async createRule(req: Request, res: Response): Promise<void> {
    const rule = await this.splitRuleService.createRule(req.auth!.id, req.body);

    res.status(201).json({
      success: true,
      message: 'Split rule created successfully as a draft.',
      data: rule,
    });
  }

  async getRules(req: Request, res: Response): Promise<void> {
    const rules = await this.splitRuleService.getRules(req.auth!.id);

    res.status(200).json({
      success: true,
      message: 'Split rules retrieved successfully.',
      data: rules,
    });
  }

  async getRuleById(req: Request, res: Response): Promise<void> {
    const rule = await this.splitRuleService.getRuleById(
      req.auth!.id,
      Array.isArray(req.params.ruleId)
        ? req.params.ruleId[0]!
        : req.params.ruleId!,
    );

    res.status(200).json({
      success: true,
      message: 'Split rule retrieved successfully.',
      data: rule,
    });
  }

  async updateRule(req: Request, res: Response): Promise<void> {
    const rule = await this.splitRuleService.updateRule(
      req.auth!.id,
      Array.isArray(req.params.ruleId)
        ? req.params.ruleId[0]!
        : req.params.ruleId!,
      req.body,
    );

    res.status(200).json({
      success: true,
      message: 'Split rule updated successfully.',
      data: rule,
    });
  }

  async activateRule(req: Request, res: Response): Promise<void> {
    const rule = await this.splitRuleService.activateRule(
      req.auth!.id,
      Array.isArray(req.params.ruleId)
        ? req.params.ruleId[0]!
        : req.params.ruleId!,
    );

    res.status(200).json({
      success: true,
      message: 'Split rule activated successfully.',
      data: rule,
    });
  }

  async pauseRule(req: Request, res: Response): Promise<void> {
    const rule = await this.splitRuleService.pauseRule(
      req.auth!.id,
      Array.isArray(req.params.ruleId)
        ? req.params.ruleId[0]!
        : req.params.ruleId!,
    );

    res.status(200).json({
      success: true,
      message: 'Split rule paused successfully.',
      data: rule,
    });
  }

  async resumeRule(req: Request, res: Response): Promise<void> {
    const rule = await this.splitRuleService.resumeRule(
      req.auth!.id,
      Array.isArray(req.params.ruleId)
        ? req.params.ruleId[0]!
        : req.params.ruleId!,
    );

    res.status(200).json({
      success: true,
      message: 'Split rule resumed successfully.',
      data: rule,
    });
  }

  async deleteRule(req: Request, res: Response): Promise<void> {
    await this.splitRuleService.deleteRule(
      req.auth!.id,
      Array.isArray(req.params.ruleId)
        ? req.params.ruleId[0]!
        : req.params.ruleId!,
    );

    res.status(200).json({
      success: true,
      message: 'Split rule deleted successfully.',
    });
  }
}

export default SplitRuleController;
