// svelte-check reads the real types of these files; tsc only needs to know that they are components.
declare module '*.svelte' {
  import type { Component } from 'svelte';
  const component: Component<any>;
  export default component;
}
declare module '*.css';
