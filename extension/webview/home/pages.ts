// The pages in the order of the navigation. Their ids are in src/home/messages.ts.
import type { Component } from 'svelte';
import type { PageId } from '../../src/home/messages';
import type { PageProps } from './page-props';
import Exercises from './exercises/Page.svelte';
import Focus from './focus/Page.svelte';
import Map from './map/Page.svelte';
import Roadmaps from './roadmaps/Page.svelte';
import Skills from './skills/Page.svelte';

export const PAGES: { id: PageId; title: string; component: Component<PageProps> }[] = [
  { id: 'exercises', title: 'Exercises', component: Exercises },
  { id: 'map', title: 'Map', component: Map },
  { id: 'roadmaps', title: 'Roadmaps', component: Roadmaps },
  { id: 'skills', title: 'Skills', component: Skills },
  { id: 'focus', title: 'Focus', component: Focus },
];
