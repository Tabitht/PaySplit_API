import dotenv from 'dotenv';

const result = dotenv.config({
  path: '.env.test',
  override: true,
  quiet: true,
});

if (result.error) {
  throw new Error(`Failed to load .env.test: ${result.error.message}`);
}

const databaseUrl = process.env['DATABASE_URL'];

if (!databaseUrl) {
  throw new Error('DATABASE_URL is missing from .env.test.');
}

const databaseName = new URL(databaseUrl).pathname.replace(/^\/+/, '');

if (databaseName !== 'paysplit_test_db') {
  throw new Error(
    `Unsafe test database: "${databaseName}". Expected "paysplit_test_db".`,
  );
}

process.env['NODE_ENV'] = 'test';
