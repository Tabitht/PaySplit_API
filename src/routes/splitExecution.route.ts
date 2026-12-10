import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { splitExecutionController } from '../dependencies/splitExecution.dependencies.js';
import { requireCompletedOnboarding } from '../dependencies/onboarding.dependencies.js';

const router: Router = Router();

router.post(
  '/preview-run-now',
  authenticate,
  requireCompletedOnboarding,
  splitExecutionController.previewRunNow.bind(splitExecutionController),
);

router.post(
  '/run-now',
  authenticate,
  requireCompletedOnboarding,
  splitExecutionController.runNow.bind(splitExecutionController),
);

router.get(
  '/',
  authenticate,
  splitExecutionController.getExecutions.bind(splitExecutionController),
);

router.get(
  '/:executionId',
  authenticate,
  splitExecutionController.getExecutionById.bind(splitExecutionController),
);

export default router;
