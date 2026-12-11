import { swaggerSpec } from '../dist/config/swagger.js';

const expectedOperations = new Map([
  ['/health/live', ['get']],
  ['/health/ready', ['get']],
  ['/auth/csrf', ['get']],
  ['/auth/register', ['post']],
  ['/auth/login', ['post']],
  ['/auth/verify-email', ['post']],
  ['/auth/resend-verification', ['post']],
  ['/auth/forgot-password', ['post']],
  ['/auth/reset-password', ['post']],
  ['/auth/refresh', ['post']],
  ['/auth/logout', ['post']],
  ['/auth/change-password', ['post']],
  ['/kyc', ['get']],
  ['/kyc/identity', ['post']],
  ['/kyc/liveness', ['post']],
  ['/profile', ['get', 'patch']],
  ['/wallets', ['get', 'post']],
  ['/wallets/{walletId}', ['delete', 'get', 'patch']],
  ['/beneficiaries/banks', ['get']],
  ['/beneficiaries/account-lookup', ['post']],
  ['/beneficiaries', ['get', 'post']],
  ['/beneficiaries/{beneficiaryId}', ['delete', 'get', 'patch']],
  ['/split-rules', ['get', 'post']],
  ['/split-rules/{ruleId}', ['delete', 'get', 'patch']],
  ['/split-rules/{ruleId}/activate', ['post']],
  ['/split-rules/{ruleId}/pause', ['post']],
  ['/split-rules/{ruleId}/resume', ['post']],
  ['/split-executions/preview-run-now', ['post']],
  ['/split-executions/run-now', ['post']],
  ['/split-executions', ['get']],
  ['/split-executions/{executionId}', ['get']],
  ['/salary-account', ['get', 'post']],
  ['/salary-account/identification', ['post']],
  ['/salary-settings', ['get', 'patch']],
  ['/paystack/webhook', ['post']],
  ['/monnify/webhook', ['post']],
  ['/beneficiary-transfers/otp', ['post']],
]);

const actualOperations = new Map();

for (const [path, operations] of Object.entries(swaggerSpec.paths ?? {})) {
  const methods = Object.keys(operations).filter((method) =>
    [
      'get',
      'post',
      'put',
      'patch',
      'delete',
      'options',
      'head',
      'trace',
    ].includes(method),
  );

  actualOperations.set(path, methods.sort());
}

const missingOperations = [];
const unexpectedOperations = [];

for (const [path, methods] of expectedOperations) {
  const actualMethods = actualOperations.get(path);

  if (!actualMethods) {
    missingOperations.push(path);
    continue;
  }

  const expectedMethods = [...methods].sort();

  if (
    actualMethods.length !== expectedMethods.length ||
    actualMethods.some((method, index) => method !== expectedMethods[index])
  ) {
    missingOperations.push(
      `${path} (expected ${expectedMethods.join(', ')}, found ${actualMethods.join(', ')})`,
    );
  }
}

for (const path of actualOperations.keys()) {
  if (!expectedOperations.has(path)) {
    unexpectedOperations.push(path);
  }
}

if (missingOperations.length > 0 || unexpectedOperations.length > 0) {
  throw new Error(
    [
      'Swagger specification validation failed.',
      missingOperations.length > 0
        ? `Missing or mismatched operations: ${missingOperations.join(', ')}`
        : '',
      unexpectedOperations.length > 0
        ? `Unexpected paths: ${unexpectedOperations.join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n'),
  );
}

const requiredSchemas = ['RegisterRequest', 'AuthenticatedUser'];
const requiredSecuritySchemes = [
  'bearerAuth',
  'refreshCookie',
  'csrfCookie',
  'csrfHeader',
];

for (const schema of requiredSchemas) {
  if (!swaggerSpec.components?.schemas?.[schema]) {
    throw new Error(`Swagger component schema "${schema}" is missing.`);
  }
}

for (const scheme of requiredSecuritySchemes) {
  if (!swaggerSpec.components?.securitySchemes?.[scheme]) {
    throw new Error(`Swagger security scheme "${scheme}" is missing.`);
  }
}

console.log(
  `Swagger validation passed: ${actualOperations.size} paths and ${[
    ...actualOperations.values(),
  ].reduce((total, methods) => total + methods.length, 0)} operations.`,
);
