import request from 'supertest';

import app from '../../src/app.js';
import { prisma } from '../../src/config/database.js';

describe('Health endpoints', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('GET /health/live', () => {
    it('should confirm that the API is running', async () => {
      const response = await request(app).get('/health/live');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        message: 'PaySplit API is running.',
      });
    });
  });

  describe('GET /health/ready', () => {
    it('should confirm that the API and database are ready', async () => {
      const response = await request(app).get('/health/ready');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        message: 'PaySplit API is ready.',
        dependencies: {
          database: 'connected',
        },
      });
    });
  });

  describe('Unknown routes', () => {
    it('should return 404 for an unregistered route', async () => {
      const response = await request(app).get('/api/v1/non-existent');

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        success: false,
        message: 'Route GET /api/v1/non-existent not found.',
      });
    });
  });
});
