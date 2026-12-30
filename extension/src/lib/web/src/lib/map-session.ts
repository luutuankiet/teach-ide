// Where the active focus session sits on the Map: which exercises it holds, what is
// cleared, which one is next, and how much of it lies inside each branch.

export type SessionPart = { total: number; cleared: number };
export type SessionMarks = {
  /** Every session exercise that still exists, by its id in the graph. */
  flags: Map<string, 'left' | 'cleared'>;
  /** The exercise "Working on" leads back to. */
  next: string | null;
  /** Every branch above a session exercise. It follows main parents, as the branch's own "6/9" does. */
  inside: Map<string, SessionPart>;
};

/** "2/5": cleared, of all session exercises in this branch. */
export const partText = (p: SessionPart) => `${p.cleared}/${p.total}`;
