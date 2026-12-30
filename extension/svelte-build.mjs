// Lets esbuild read .svelte files. Their styles go into the page's one .css file: the pages' content rule blocks styles added by a script.
import { readFileSync } from 'node:fs';
import { compile } from 'svelte/compiler';

export function svelte() {
  const styles = new Map();
  return {
    name: 'svelte',
    setup(build) {
      build.onLoad({ filter: /\.svelte$/ }, ({ path }) => {
        const { js, css } = compile(readFileSync(path, 'utf8'), { filename: path, css: 'external', runes: true });
        styles.set(path, css?.code ?? '');
        return { contents: `${js.code}\nimport ${JSON.stringify(`${path}?styles`)};`, loader: 'js' };
      });
      build.onResolve({ filter: /\.svelte\?styles$/ }, ({ path }) => ({ path, namespace: 'svelte-styles' }));
      build.onLoad({ filter: /.*/, namespace: 'svelte-styles' }, ({ path }) => ({ contents: styles.get(path.slice(0, -'?styles'.length)), loader: 'css' }));
    },
  };
}
