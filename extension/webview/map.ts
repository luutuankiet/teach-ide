// The learning map: hands the extension's messages to the page and sends back what the reader did.
import { mount } from 'svelte';
import './svelte-page.css';
import MapPage from './map/MapPage.svelte';
import type { FromMap } from './map-messages';

declare function acquireVsCodeApi(): { postMessage(message: unknown): void };
const editor = acquireVsCodeApi();
const page = mount(MapPage, { target: document.getElementById('page')!, props: { send: (message: FromMap) => editor.postMessage(message) } });
window.addEventListener('message', ({ data }) => page.receive(data));
editor.postMessage({ ready: true });
