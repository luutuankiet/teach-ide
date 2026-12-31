// Sends the changes to focus sessions one after the other, and keeps what the reader typed until it is saved.
// It outlives the pages: an answer can come when the reader is on another page already.
import type { FocusChange, FromHome, ToHome } from '../../../src/home/messages';
import { expectOf, moveOn, readDrafts, type Draft, type FocusSession } from './sessions';

type Unsent = FocusChange extends infer C ? C extends FocusChange ? Omit<C, 'ask' | 'expect'> : never : never;
type Send = (message: FromHome) => void;
type Job = { base: FocusSession | null; make: (session: FocusSession) => Unsent; send: Send; draft?: string; done?: string; undo?: () => void };
export type DraftKind = 'title' | 'notes';
const SAVE_DELAY = 1000;
/** A save can wait 6 seconds for another program, and then reads the exercises again. */
const LATE = 20_000;
const keyOf = (kind: DraftKind, id: string) => `${kind}|${id}`;

class Changes {
  /** What the last change came to, in words. */
  note = $state('');
  problem = $state('');
  isBusy = $state(false);
  /** The answer takes far too long. The reader can stop waiting; until then it is still taken. */
  isLate = $state(false);
  /** The session the reader is asked about before it is deleted, as it was then: new notes from outside stop the delete. */
  deleting = $state.raw<FocusSession | null>(null);
  /** Texts that are not saved yet, by `kind|session id`. `base` is the session as it was when typing began. */
  drafts = $state<Record<string, Draft>>({});
  /** Ids of the exercises picked in the list, the search and on the Map: one set for all of them. */
  picks = $state<string[]>([]);
  setPicked(id: string, isPicked: boolean) { this.picks = isPicked ? [...new Set([...this.picks, id])] : this.picks.filter((other) => other !== id); }

  private queue: Job[] = [];
  private running: { ask: number; job: Job; change: Unsent } | null = null;
  // Not from 1: after a reload an old answer must not look like a new one.
  private ask = Date.now();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private lateTimer: ReturnType<typeof setTimeout> | undefined;
  private isRestored = false;

  /** Only once in the life of the tab: later the drafts here are the newer ones. */
  restore(saved: unknown) {
    if (!this.isRestored) this.drafts = { ...readDrafts(saved), ...this.drafts };
    this.isRestored = true;
  }

  /** Drops the typed texts that are in the file already: their answer was lost, for example by a reload. */
  settle(sessions: Record<string, FocusSession>) {
    for (const [key, { text }] of Object.entries(this.drafts)) {
      const [kind, id] = key.split('|') as [DraftKind, string];
      if (this.running?.job.draft !== key && sessions[id]?.[kind] === text) this.drop(kind, id);
    }
  }

  /** `undo` gives back what the reader chose when the change is refused. `make` runs when it is this change's turn, with the session as our own earlier changes left it. */
  change(send: Send, session: FocusSession | null, make: Job['make'], done = '', undo?: Job['undo']) {
    this.note = this.problem = '';
    this.queue.push({ base: session, make, send, done, undo });
    this.next();
  }

  typed(send: Send, kind: DraftKind, session: FocusSession, text: string) {
    const key = keyOf(kind, session.id);
    const draft = this.drafts[key];
    this.drafts[key] = draft ? { ...draft, text } : { base: $state.snapshot(session) as FocusSession, text, problem: '' };
    clearTimeout(this.timers.get(key));
    if (kind === 'notes') this.timers.set(key, setTimeout(() => this.save(send, kind, session.id), SAVE_DELAY));
  }
  /** Saves what was typed. A refused text waits until the reader decides. */
  save(send: Send, kind: DraftKind, id: string) {
    const key = keyOf(kind, id), draft = this.drafts[key];
    clearTimeout(this.timers.get(key));
    if (!draft || draft.problem || this.queue.some((job) => job.draft === key)) return;
    if (draft.text.trim() === draft.base.title && kind === 'title') return this.drop(kind, id);
    if (kind === 'title' && !draft.text.trim()) return;
    // `problem` stays: leaving a field saves it, and a line that goes away then moves the button under the mouse.
    this.note = '';
    const make = (): Unsent => {
      const { text } = this.drafts[key] ?? draft;
      return kind === 'title' ? { do: 'rename', title: text } : { do: 'notes', notes: text };
    };
    this.queue.push({ base: draft.base, make, send, draft: key });
    this.next();
  }
  /** The reader saw `session`, and wants the typed text in its place. */
  replace(send: Send, kind: DraftKind, session: FocusSession) {
    const key = keyOf(kind, session.id);
    this.problem = '';
    this.drafts[key] = { ...this.drafts[key], base: $state.snapshot(session) as FocusSession, problem: '' };
    this.save(send, kind, session.id);
  }
  drop(kind: DraftKind, id: string) {
    clearTimeout(this.timers.get(keyOf(kind, id)));
    delete this.drafts[keyOf(kind, id)];
  }

  receive({ ask, session, problem }: Extract<ToHome, { type: 'saved' }>) {
    if (this.running?.ask !== ask) return;
    const { job, change } = this.running;
    this.running = null;
    clearTimeout(this.lateTimer);
    this.isLate = false;
    if (problem) this.refused(job, problem);
    else {
      this.note = job.done ?? '';
      if (session && job.base) this.follow(job.base, session, change.do === 'notes');
      if (job.draft) this.kept(job, change);
      if (change.do === 'delete' && job.base) for (const kind of ['title', 'notes'] as const) this.drop(kind, job.base.id);
    }
    this.next();
  }

  /** For an answer that never comes, as when the extension was started again. What is in the file is read again. */
  stopWaiting() {
    if (!this.running) return;
    const { ask, job } = this.running;
    this.receive({ type: 'saved', ask, session: null, problem: 'No answer came, so the last change may be saved or not. Look at the session before you repeat it.' });
    job.send({ type: 'refresh' });
  }

  private refused(job: Job, problem: string) {
    this.problem = problem;
    if (job.draft && this.drafts[job.draft]) this.drafts[job.draft].problem = problem;
    const isKept = ({ base, draft }: Job) => !!draft || !base || base.id !== job.base?.id;
    for (const one of [job, ...this.queue.filter((other) => !isKept(other))]) one.undo?.();
    this.queue = this.queue.filter(isKept);
  }
  private follow(sent: FocusSession, saved: FocusSession, withNotes: boolean) {
    for (const one of [...this.queue, ...Object.values(this.drafts)]) if (one.base) one.base = moveOn(one.base, sent, saved, withNotes);
    if (this.deleting) this.deleting = moveOn(this.deleting, sent, saved, withNotes);
  }
  /** More may have been typed while the save was under way: that part goes out next. */
  private kept({ draft: key, send }: Job, change: Unsent) {
    const now = this.drafts[key!];
    if (!now) return;
    const [kind, id] = key!.split('|') as [DraftKind, string];
    const sent = change.do === 'rename' ? change.title : change.do === 'notes' ? change.notes : '';
    if (now.text === sent) this.drop(kind, id);
    else if (kind === 'notes') this.save(send, kind, id);
  }
  private next() {
    // A text that was dropped or refused while it waited is not sent.
    this.queue = this.queue.filter(({ draft }) => !draft || (this.drafts[draft] && !this.drafts[draft].problem));
    if (!this.running && this.queue.length) {
      const job = this.queue.shift()!;
      if (job.draft && this.drafts[job.draft]) job.base = this.drafts[job.draft].base;
      const change = job.make(job.base!);
      this.running = { ask: ++this.ask, job, change };
      const save = { ask: this.ask, ...change, ...(job.base ? { expect: expectOf(job.base) } : {}) } as FocusChange;
      this.lateTimer = setTimeout(() => { this.isLate = true; }, LATE);
      job.send({ type: 'save', save: { focus: $state.snapshot(save) as FocusChange } });
    }
    this.isBusy = !!this.running;
  }
}
export const changes = new Changes();
