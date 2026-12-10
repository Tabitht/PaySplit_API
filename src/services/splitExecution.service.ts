import { AppError } from '../utils/appError.util.js';

import type {
  ISplitExecutionRepository,
  ISplitExecutionRecord,
  ISplitExecutionService,
} from '../interfaces/splitExecution.interface.js';

import type { SplitExecutionDto } from '../dtos/splitExecution.dto.js';

class SplitExecutionService implements ISplitExecutionService {
  constructor(private readonly repository: ISplitExecutionRepository) {}

  private mapExecution(
    execution: ISplitExecutionRecord,
  ): SplitExecutionDto {
    return {
      id: execution.id,
      type: execution.type,
      status: execution.status,
      salaryAmount: execution.salaryAmount.toString(),
      allocatedAmount: execution.allocatedAmount.toString(),
      remainingAmount: execution.remainingAmount.toString(),
      walletAmount: execution.walletAmount.toString(),
      beneficiaryAmount: execution.beneficiaryAmount.toString(),
      createdAt: execution.createdAt,
      allocations: execution.allocations.map((allocation) => ({
        id: allocation.id,
        ruleId: allocation.ruleId,
        ruleName: allocation.ruleName,
        destinationType: allocation.destinationType,
        destinationId: allocation.destinationId,
        destinationName: allocation.destinationName,
        allocationMethod: allocation.allocationMethod,
        requestedAmount: allocation.requestedAmount.toString(),
        actualAmount: allocation.actualAmount.toString(),
        priority: allocation.priority,
        status: allocation.status,
        reason: allocation.reason,
        transactionReference: allocation.transactionReference,
        createdAt: allocation.createdAt,
      })),
    };
  }

  async previewRunNow(userId: string): Promise<SplitExecutionDto> {
    return this.mapExecution(await this.repository.previewRunNow(userId));
  }

  async runNow(userId: string): Promise<SplitExecutionDto> {
    try {
      return this.mapExecution(await this.repository.runNow(userId));
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes('salary account balance')
      ) {
        throw new AppError(
          'No eligible confirmed salary funds are available for a split.',
          422,
        );
      }

      throw error;
    }
  }

  async getExecutions(userId: string): Promise<SplitExecutionDto[]> {
    const executions = await this.repository.findExecutionsByUserId(userId);
    return executions.map((execution) => this.mapExecution(execution));
  }

  async getExecutionById(
    userId: string,
    executionId: string,
  ): Promise<SplitExecutionDto> {
    const execution = await this.repository.findExecutionById(
      userId,
      executionId,
    );

    if (!execution) {
      throw new AppError('Split execution not found.', 404);
    }

    return this.mapExecution(execution);
  }

  async processConfirmedSalaryPayment(
    userId: string,
    providerReference: string,
    amount: bigint,
  ): Promise<SplitExecutionDto> {
    return this.mapExecution(
      await this.repository.processConfirmedSalaryPayment(
        userId,
        providerReference,
        amount,
      ),
    );
  }
}

export default SplitExecutionService;
