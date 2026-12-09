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
        url: `http://localhost:${env.PORT}`,
        description: 'Local development server',
      },
    ],

    tags: [
      {
        name: 'Health',
        description: 'Application health and availability checks',
      },
    ],
  },

  apis: ['./src/routes/**/*.ts', './dist/routes/**/*.js'],
};

export const swaggerSpec = swaggerJsdoc(swaggerOptions);
