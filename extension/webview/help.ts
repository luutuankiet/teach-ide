// The page "How exercises work": sends button presses to the extension and says when a phrase was copied.
declare function acquireVsCodeApi(): { postMessage(message: unknown): void };
const editor = acquireVsCodeApi();
const COPIED_FOR = 2000;

document.addEventListener('click', (event) => {
  const { copy, command } = (event.target as Element).closest<HTMLElement>('button')?.dataset ?? {};
  if (copy) editor.postMessage({ copy: Number(copy) });
  if (command) editor.postMessage({ command });
});
window.addEventListener('message', ({ data }) => {
  const button = document.querySelector<HTMLElement>(`button[data-copy="${Number(data.copied)}"]`);
  const said = document.getElementById('said')!;
  if (!button) return;
  button.textContent = said.textContent = 'Copied';
  setTimeout(() => { button.textContent = 'Copy'; said.textContent = ''; }, COPIED_FOR);
});
