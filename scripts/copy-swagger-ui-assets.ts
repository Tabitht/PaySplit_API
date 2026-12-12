import { createRequire } from 'node:module';
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import { logger } from '../src/config/logger.js';

const require = createRequire(import.meta.url);

const swaggerUiDistDirectory = dirname(
  require.resolve('swagger-ui-dist/absolute-path'),
);
const publicSwaggerUiDirectory = new URL(
  '../public/swagger-ui/',
  import.meta.url,
);

const assetNames = [
  'swagger-ui.css',
  'swagger-ui-bundle.js',
  'swagger-ui-standalone-preset.js',
] as const;

const copySwaggerUiAssets = async (): Promise<void> => {
  await mkdir(publicSwaggerUiDirectory, { recursive: true });

  await Promise.all(
    assetNames.map((assetName) =>
      copyFile(
        resolve(swaggerUiDistDirectory, assetName),
        new URL(assetName, publicSwaggerUiDirectory),
      ),
    ),
  );

  await copyFile(
    new URL('./swagger-ui-initializer.js', import.meta.url),
    new URL('swagger-initializer.js', publicSwaggerUiDirectory),
  );

  logger.info(
    { assetCount: assetNames.length + 1 },
    'Copied Swagger UI assets to public/swagger-ui.',
  );
};

copySwaggerUiAssets().catch((error: unknown) => {
  logger.error(
    {
      err:
        error instanceof Error
          ? error
          : new Error('Unknown Swagger UI asset copy failure.', {
              cause: error,
            }),
    },
    'Failed to copy Swagger UI assets.',
  );
  process.exitCode = 1;
});
