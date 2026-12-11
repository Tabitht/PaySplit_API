import swaggerJsdoc from 'swagger-jsdoc';
import { fileURLToPath } from 'node:url';
import { posix } from 'node:path';

import { env } from './env.js';

const swaggerOrigin = (
  env.SWAGGER_URL ?? `http://localhost:${env.PORT}`
).replace(/\/+$/, '');

const apiPrefix = env.API_PREFIX.replace(/\/+$/, '');

const projectRoot = fileURLToPath(new URL('../../', import.meta.url)).replace(
  /\\/g,
  '/',
);
const routeAnnotationsDirectory =
  env.NODE_ENV === 'production'
    ? posix.join(projectRoot, 'dist', 'routes')
    : posix.join(projectRoot, 'src', 'routes');
const routeAnnotationsExtension = env.NODE_ENV === 'production' ? 'js' : 'ts';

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
        url: `${swaggerOrigin}${apiPrefix}`,
        description:
          env.NODE_ENV === 'production'
            ? 'Production API server'
            : 'Local development API server',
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
              example: 'Tabitha',
            },
            lastName: {
              type: 'string',
              example: 'Imafidon',
            },
            email: {
              type: 'string',
              format: 'email',
              example: 'tabithaimafidon@gmail.com',
            },
            password: {
              type: 'string',
              format: 'password',
              minLength: 8,
              example: 'Password123!',
            },
            confirmPassword: {
              type: 'string',
              format: 'password',
              minLength: 8,
              example: 'Password123!',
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
              example: 'tabithaimafidon@gmail.com',
            },
            password: {
              type: 'string',
              format: 'password',
              example: 'PaySplitLocalTest@123',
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
      },
    },
  },

  apis: [
    posix.join(
      routeAnnotationsDirectory,
      '**',
      `*.${routeAnnotationsExtension}`,
    ),
  ],
};

export const swaggerSpec = swaggerJsdoc(swaggerOptions);
