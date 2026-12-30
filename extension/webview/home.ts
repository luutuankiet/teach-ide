// The exercise home: hands the extension's messages to the pages, and keeps the reader's view for a reload.
import { mount } from 'svelte';
import './svelte-page.css';
import { readView, type FromHome, type HomeView } from '../src/home/messages';
import Home from './home/Home.svelte';

declare function acquireVsCodeApi(): { postMessage(message: unknown): void; getState(): unknown; setState(state: unknown): void };
const editor = acquireVsCodeApi();
const send = (message: FromHome) => editor.postMessage(message);

let timer: ReturnType<typeof setTimeout> | undefined;
function keep(view: HomeView) {
  editor.setState(view);
  clearTimeout(timer);
  timer = setTimeout(() => send({ type: 'view', view }), 300); // for the next tab, this one has its own state
}
const home = mount(Home, { target: document.getElementById('page')!, props: { start: readView(editor.getState()), send, keep } });
window.addEventListener('message', ({ data }) => home.receive(data));
send({ type: 'ready' });
