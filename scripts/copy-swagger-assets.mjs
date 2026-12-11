import { copyFile, mkdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const outputDirectory = join(projectRoot, 'public', 'swagger-ui');

const requiredAssets = [
  'swagger-ui.css',
  'swagger-ui-bundle.js',
  'swagger-ui-standalone-preset.js',
  'favicon-32x32.png',
];

let swaggerUiDirectory;

try {
  swaggerUiDirectory = dirname(require.resolve('swagger-ui-dist'));
} catch (error) {
  throw new Error(
    'Unable to resolve swagger-ui-dist. Run "pnpm install" before copying Swagger UI assets.',
    { cause: error },
  );
}

await mkdir(outputDirectory, { recursive: true });

for (const asset of requiredAssets) {
  const sourcePath = join(swaggerUiDirectory, asset);
  const destinationPath = join(outputDirectory, asset);

  try {
    const source = await stat(sourcePath);

    if (!source.isFile()) {
      throw new Error('The resolved path is not a file.');
    }

    await copyFile(sourcePath, destinationPath);
  } catch (error) {
    throw new Error(
      `Failed to copy required Swagger UI asset "${asset}" from "${sourcePath}".`,
      { cause: error },
    );
  }
}

console.log(
  `Copied ${requiredAssets.length} Swagger UI assets to ${outputDirectory}`,
);
