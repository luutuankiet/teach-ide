// The HTML of the exercise home. The page asks for its data with a `ready` message. No editor code here.
import type { PageFiles } from '../result-page.ts';

export function homePage({ script, style, source, nonce }: PageFiles): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Exercise home</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${source}">
<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="${style}"></head>
<body><div id="page"></div><script nonce="${nonce}" src="${script}"></script></body></html>`;
}
