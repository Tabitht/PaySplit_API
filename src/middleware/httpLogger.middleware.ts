import { pinoHttp } from 'pino-http';

import { logger } from '../config/logger.js';

const httpLogger = pinoHttp({
  logger,

  serializers: {
    req(request) {
      return {
        id: request.id,
        method: request.method,
        url: request.url,
      };
    },

    res(response) {
      return {
        statusCode: response.statusCode,
      };
    },
  },

  customLogLevel(_request, response, error) {
    if (error || response.statusCode >= 500) {
      return 'error';
    }

    if (response.statusCode >= 400) {
      return 'warn';
    }

    return 'info';
  },

  customSuccessMessage(request, response) {
    return `${request.method} ${request.url} completed with ${response.statusCode}`;
  },

  customErrorMessage(request, response, error) {
    return `${request.method} ${request.url} failed with ${response.statusCode}: ${error?.message ?? 'Unknown error'}`;
  },
});

export default httpLogger;
