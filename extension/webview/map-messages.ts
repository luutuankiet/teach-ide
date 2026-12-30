// What the learning map and the extension send each other.
import type { LearningGraphInput } from '../src/lib/web/src/lib/learning-graph';
import type { Pin } from '../src/lib/web/src/lib/map-types';

/** To the page. Every field but `input` may be left out: the page then keeps what it has. */
export type ToMap = { input?: LearningGraphInput; pins?: Record<string, Pin>; picked?: string[]; opened?: string[]; selecting?: boolean; legendOpen?: boolean };
/** From the page, one field per message. `pins` holds all of them, not only the moved one. */
export type FromMap = { ready: true } | { selected: string | null } | { pins: Record<string, Pin> } | { picked: string[] } | { legendOpen: boolean };
