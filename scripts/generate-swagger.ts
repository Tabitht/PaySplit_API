import { mkdir, writeFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

import swaggerJsdoc from 'swagger-jsdoc';

import { swaggerDefinition } from '../src/config/swagger-definition.js';

const projectRoot = fileURLToPath(new URL('../', import.meta.url)).replace(
  /\\/g,
  '/',
);
const routeAnnotationsGlob = posix.join(
  projectRoot,
  'src',
  'routes',
  '**',
  '*.ts',
);
const generatedDirectory = new URL('../src/generated/', import.meta.url);
const generatedDocument = new URL(
  '../src/generated/openapi.json',
  import.meta.url,
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const generateSwaggerDocument = async (): Promise<void> => {
  const swaggerOptions: swaggerJsdoc.Options = {
    definition: swaggerDefinition,
    apis: [routeAnnotationsGlob],
  };

  const swaggerSpec = swaggerJsdoc(swaggerOptions);

  if (!isRecord(swaggerSpec) || !isRecord(swaggerSpec.paths)) {
    throw new Error(
      'Swagger generation did not discover any documented paths.',
    );
  }

  const pathCount = Object.keys(swaggerSpec.paths).length;

  if (pathCount === 0) {
    throw new Error(
      'Swagger generation did not discover any documented paths.',
    );
  }

  await mkdir(generatedDirectory, { recursive: true });
  await writeFile(
    generatedDocument,
    `${JSON.stringify(swaggerSpec, null, 2)}\n`,
  );

  console.info(
    `Generated Swagger document from route annotations (${pathCount} paths).`,
  );
};

generateSwaggerDocument().catch((error: unknown) => {
  console.error(
    'Failed to generate Swagger document.',
    error instanceof Error
      ? error
      : new Error('Unknown Swagger generation failure.', {
          cause: error,
        }),
  );
  process.exitCode = 1;
});
