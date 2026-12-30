// Loads a source file that imports others without their endings, which node alone cannot do.
import path from 'node:path';
import { build } from 'esbuild';

export async function bundled(file: string): Promise<any> {
  const { outputFiles } = await build({ entryPoints: [path.join(import.meta.dirname, '..', file)], bundle: true, format: 'esm', platform: 'node', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
}
