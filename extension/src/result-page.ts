// The page that shows the result of a check. No editor code here.
export interface Result { passed: boolean; exercise: string; message: string; tries: number; actions: string[] }
export interface PageFiles { script: string; style: string; source: string; nonce: string }

export const resultTitle = (passed: boolean) => (passed ? 'Passed' : 'Almost there');
/** The message is written by a model, so it is shown as text and never read as HTML. */
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function resultPage({ passed, exercise, message, tries, actions }: Result, { script, style, source, nonce }: PageFiles): string {
  const buttons = actions.map((action) => `<button data-action="${escape(action)}">${escape(action)}</button>`).join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${source}">
<link rel="stylesheet" href="${style}"></head>
<body><main class="${passed ? 'pass' : 'retry'}" role="dialog" aria-labelledby="title" aria-describedby="message">
<small>${escape(exercise)}</small><h1 id="title">${resultTitle(passed)}</h1><p id="message">${escape(message)}</p>
<footer><span>${tries === 1 ? '1 check' : `${tries} checks`} so far</span>${buttons}<button id="close" class="main">Close</button></footer>
</main><script nonce="${nonce}" src="${script}"></script></body></html>`;
}
