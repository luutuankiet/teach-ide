// The HTML of the learning map. The page asks for its data with `{ ready: true }`. No editor code here.
import type { PageFiles } from './result-page.ts';

export function mapPage({ script, style, source, nonce }: PageFiles): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Learning map</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${source}">
<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="${style}"></head>
<body><main id="page"></main><script nonce="${nonce}" src="${script}"></script></body></html>`;
}
