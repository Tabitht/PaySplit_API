import swaggerJsdoc from 'swagger-jsdoc';

import { env } from './env.js';

const swaggerOptions: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',

    info: {
      title: 'PaySplit API',
      version: '1.0.0',
      description:
        'API documentation for PaySplit, a salary allocation and financial management platform.',
    },

    servers: [
      {
        url: `${env.SWAGGER_URL}${env.API_PREFIX}`,
        description: 'Local development API server',
      },
    ],

    tags: [
      {
        name: 'Health',
        description: 'Application health and availability checks',
      },
      {
        name: 'Authentication',
        description:
          'User registration, authentication, email verification and session management.',
      },
    ],

    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Short-lived access token.',
        },

        refreshCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'paysplit_refresh',
          description: 'HttpOnly refresh-token cookie.',
        },

        csrfCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'paysplit_csrf',
          description: 'Signed CSRF token cookie.',
        },

        csrfHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'x-csrf-token',
          description: 'CSRF token matching the CSRF cookie.',
        },
      },

      schemas: {
        RegisterRequest: {
          type: 'object',
          required: ['firstName', 'lastName', 'email', 'password'],
          properties: {
            firstName: {
              type: 'string',
              example: 'Jane',
            },
            lastName: {
              type: 'string',
              example: 'Doe',
            },
            email: {
              type: 'string',
              format: 'email',
              example: 'janedoe@gmail.com',
            },
            password: {
              type: 'string',
              format: 'password',
              minLength: 8,
              example: 'Password@123',
            },
            confirmPassword: {
              type: 'string',
              format: 'password',
              minLength: 8,
              example: 'Password@123',
            },
          },
        },

        LoginRequest: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: {
              type: 'string',
              format: 'email',
              example: 'janedoe@gmail.com',
            },
            password: {
              type: 'string',
              format: 'password',
              example: 'Password@123',
            },
          },
        },

        EmailRequest: {
          type: 'object',
          required: ['email'],
          properties: {
            email: {
              type: 'string',
              format: 'email',
              example: 'user@example.com',
            },
          },
        },

        TokenRequest: {
          type: 'object',
          required: ['token'],
          properties: {
            token: {
              type: 'string',
              example: 'verification-or-reset-token',
            },
          },
        },

        ResetPasswordRequest: {
          type: 'object',
          required: ['token', 'newPassword', 'confirmPassword'],
          properties: {
            token: {
              type: 'string',
            },
            newPassword: {
              type: 'string',
              format: 'password',
              minLength: 12,
            },
            confirmPassword: {
              type: 'string',
              format: 'password',
            },
          },
        },

        ChangePasswordRequest: {
          type: 'object',
          required: ['currentPassword', 'newPassword', 'confirmNewPassword'],
          properties: {
            currentPassword: {
              type: 'string',
              format: 'password',
            },
            newPassword: {
              type: 'string',
              format: 'password',
              minLength: 12,
            },
            confirmNewPassword: {
              type: 'string',
              format: 'password',
            },
          },
        },

        AuthenticatedUser: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
            },
            firstName: {
              type: 'string',
            },
            lastName: {
              type: 'string',
            },
            email: {
              type: 'string',
              format: 'email',
            },
            role: {
              type: 'string',
              enum: ['USER', 'ADMIN'],
            },
            status: {
              type: 'string',
              enum: ['ACTIVE', 'SUSPENDED'],
            },
            countryCode: {
              type: 'string',
              nullable: true,
            },
            phoneNumber: {
              type: 'string',
              nullable: true,
            },
            avatarUrl: {
              type: 'string',
              nullable: true,
            },
            emailVerifiedAt: {
              type: 'string',
              format: 'date-time',
              nullable: true,
            },
          },
        },

        AuthSessionResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: true,
            },
            message: {
              type: 'string',
            },
            data: {
              type: 'object',
              properties: {
                user: {
                  $ref: '#/components/schemas/AuthenticatedUser',
                },
                accessToken: {
                  type: 'string',
                  description: 'Short-lived JWT access token.',
                },
              },
            },
          },
        },

        MessageResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: true,
            },
            message: {
              type: 'string',
            },
          },
        },

        ErrorResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false,
            },
            message: {
              type: 'string',
            },
          },
        },

        TransactionAccount: {
          type: 'object',
          required: ['type', 'id', 'label'],
          properties: {
            type: {
              type: 'string',
              enum: [
                'PROVIDER',
                'SALARY_ACCOUNT',
                'WALLET',
                'BENEFICIARY',
                'PLATFORM',
              ],
            },
            id: {
              type: 'string',
              nullable: true,
            },
            label: {
              type: 'string',
            },
          },
        },

        TransactionLedgerEntry: {
          type: 'object',
          required: [
            'id',
            'accountType',
            'accountId',
            'side',
            'amount',
            'balanceBefore',
            'balanceAfter',
            'createdAt',
          ],
          properties: {
            id: { type: 'string' },
            accountType: {
              type: 'string',
              enum: [
                'PROVIDER',
                'SALARY_ACCOUNT',
                'WALLET',
                'BENEFICIARY',
                'PLATFORM',
              ],
            },
            accountId: { type: 'string', nullable: true },
            side: { type: 'string', enum: ['DEBIT', 'CREDIT'] },
            amount: { type: 'string', description: 'Amount in kobo.' },
            balanceBefore: {
              type: 'string',
              description: 'Account balance before the entry in kobo.',
            },
            balanceAfter: {
              type: 'string',
              description: 'Account balance after the entry in kobo.',
            },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },

        TransactionDetails: {
          type: 'object',
          required: [
            'id',
            'reference',
            'type',
            'status',
            'amount',
            'feeAmount',
            'source',
            'destination',
            'createdAt',
            'completedAt',
          ],
          properties: {
            id: { type: 'string' },
            reference: { type: 'string' },
            type: {
              type: 'string',
              enum: [
                'SALARY_RECEIVED',
                'WALLET_ALLOCATION',
                'BENEFICIARY_TRANSFER',
                'WALLET_TO_SALARY',
                'FEE',
                'REFUND',
                'REVERSAL',
              ],
            },
            status: {
              type: 'string',
              enum: ['PENDING', 'SUCCESSFUL', 'FAILED', 'REVERSED', 'RETRYING'],
            },
            amount: { type: 'string', description: 'Amount in kobo.' },
            feeAmount: { type: 'string', description: 'Fee in kobo.' },
            description: { type: 'string', nullable: true },
            source: { $ref: '#/components/schemas/TransactionAccount' },
            destination: {
              $ref: '#/components/schemas/TransactionAccount',
            },
            providerReference: { type: 'string', nullable: true },
            createdAt: { type: 'string', format: 'date-time' },
            completedAt: {
              type: 'string',
              format: 'date-time',
              nullable: true,
            },
            ledgerEntries: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/TransactionLedgerEntry',
              },
            },
          },
        },

        TransactionPageResponse: {
          type: 'object',
          required: ['success', 'message', 'data'],
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: {
              type: 'object',
              required: ['items', 'pagination'],
              properties: {
                items: {
                  type: 'array',
                  items: {
                    $ref: '#/components/schemas/TransactionDetails',
                  },
                },
                pagination: {
                  type: 'object',
                  required: ['page', 'limit', 'total', 'totalPages'],
                  properties: {
                    page: { type: 'integer', minimum: 1 },
                    limit: { type: 'integer', minimum: 1 },
                    total: { type: 'integer', minimum: 0 },
                    totalPages: { type: 'integer', minimum: 0 },
                  },
                },
              },
            },
          },
        },

        TransactionDetailsResponse: {
          type: 'object',
          required: ['success', 'message', 'data'],
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: {
              $ref: '#/components/schemas/TransactionDetails',
            },
          },
        },

        TransactionReceiptResponse: {
          type: 'object',
          required: ['success', 'message', 'data'],
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: {
              type: 'object',
              required: [
                'reference',
                'amount',
                'feeAmount',
                'date',
                'source',
                'destination',
                'status',
              ],
              properties: {
                reference: { type: 'string' },
                amount: { type: 'string' },
                feeAmount: { type: 'string' },
                date: { type: 'string', format: 'date-time' },
                source: {
                  $ref: '#/components/schemas/TransactionAccount',
                },
                destination: {
                  $ref: '#/components/schemas/TransactionAccount',
                },
                status: {
                  type: 'string',
                  enum: ['SUCCESSFUL'],
                },
              },
            },
          },
        },

        DashboardResponse: {
          type: 'object',
          required: ['success', 'message', 'data'],
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: {
              type: 'object',
              required: [
                'salaryAccount',
                'salaryReceived',
                'totalAllocated',
                'totalWalletBalance',
                'salaryRemaining',
                'nextExpectedSalaryDate',
                'nextExpectedSplitDate',
                'recentSplitActivity',
                'wallets',
                'recentTransactions',
                'setupPrompts',
                'runNow',
              ],
              properties: {
                salaryAccount: {
                  type: 'object',
                  nullable: true,
                  properties: {
                    id: { type: 'string' },
                    provider: {
                      type: 'string',
                      enum: ['PAYSTACK', 'MONNIFY'],
                    },
                    status: {
                      type: 'string',
                      enum: ['PENDING', 'ACTIVE', 'FAILED', 'SUSPENDED'],
                    },
                    accountName: { type: 'string', nullable: true },
                    accountNumberLast4: {
                      type: 'string',
                      nullable: true,
                    },
                    bankName: { type: 'string', nullable: true },
                    currency: { type: 'string' },
                    availableBalance: { type: 'string' },
                  },
                },
                salaryReceived: {
                  type: 'object',
                  properties: {
                    periodLabel: {
                      type: 'string',
                      example: 'Current calendar month',
                    },
                    from: { type: 'string', format: 'date-time' },
                    to: { type: 'string', format: 'date-time' },
                    amount: { type: 'string' },
                  },
                },
                totalAllocated: { type: 'string' },
                totalWalletBalance: { type: 'string' },
                salaryRemaining: { type: 'string' },
                nextExpectedSalaryDate: {
                  type: 'string',
                  format: 'date',
                  nullable: true,
                },
                nextExpectedSplitDate: {
                  type: 'string',
                  format: 'date',
                  nullable: true,
                },
                recentSplitActivity: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      type: {
                        type: 'string',
                        enum: ['AUTOMATIC', 'MANUAL'],
                      },
                      status: {
                        type: 'string',
                        enum: [
                          'PENDING',
                          'SUCCESSFUL',
                          'PARTIALLY_COMPLETED',
                          'FAILED',
                        ],
                      },
                      salaryAmount: { type: 'string' },
                      allocatedAmount: { type: 'string' },
                      pendingAmount: { type: 'string' },
                      remainingAmount: { type: 'string' },
                      createdAt: {
                        type: 'string',
                        format: 'date-time',
                      },
                    },
                  },
                },
                wallets: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      category: { type: 'string' },
                      balance: { type: 'string' },
                    },
                  },
                },
                recentTransactions: {
                  type: 'array',
                  items: {
                    $ref: '#/components/schemas/TransactionDetails',
                  },
                },
                setupPrompts: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      code: {
                        type: 'string',
                        enum: [
                          'SALARY_ACCOUNT_REQUIRED',
                          'SALARY_ACCOUNT_SETUP',
                          'EXPECTED_SALARY_DATE_REQUIRED',
                          'ACTIVE_SPLIT_RULE_REQUIRED',
                        ],
                      },
                      message: { type: 'string' },
                      action: {
                        type: 'string',
                        enum: [
                          'SET_UP_SALARY_ACCOUNT',
                          'COMPLETE_SALARY_SETUP',
                          'SET_EXPECTED_SALARY_DATE',
                          'CREATE_SPLIT_RULE',
                        ],
                      },
                    },
                  },
                },
                runNow: {
                  type: 'object',
                  properties: {
                    eligible: { type: 'boolean' },
                    availableAmount: { type: 'string' },
                    reason: { type: 'string', nullable: true },
                  },
                },
              },
            },
          },
        },

        NotificationPreferenceResponse: {
          type: 'object',
          required: ['success', 'message', 'data'],
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: {
              type: 'object',
              required: [
                'optionalEmailEnabled',
                'optionalPushEnabled',
                'optionalSmsEnabled',
                'supportedOptionalChannels',
                'mandatoryChannels',
                'createdAt',
                'updatedAt',
              ],
              properties: {
                optionalEmailEnabled: { type: 'boolean' },
                optionalPushEnabled: { type: 'boolean' },
                optionalSmsEnabled: { type: 'boolean' },
                supportedOptionalChannels: {
                  type: 'array',
                  items: { type: 'string', enum: ['EMAIL'] },
                },
                mandatoryChannels: {
                  type: 'array',
                  items: { type: 'string', enum: ['EMAIL'] },
                },
                createdAt: { type: 'string', format: 'date-time' },
                updatedAt: { type: 'string', format: 'date-time' },
              },
            },
          },
        },
      },
    },
  },

  apis: ['./src/routes/**/*.ts', './dist/routes/**/*.js'],
};

export const swaggerSpec = swaggerJsdoc(swaggerOptions);
