// The data of the exercise home: the saved answer at once, then the true one. The rest of the
// extension uses only this file of the folder. No editor code.
import { Worker } from 'node:worker_threads';
import type { HomeData } from './read.ts';
import type { Found } from './messages.ts';
import type { Question, Reply, Setup } from './worker.ts';

export type { HomeData } from './read.ts';
export type HomeOptions = {
  /** Where the database goes: the extension's global storage, so each editor has its own. */
  folder: string;
  /** The open folders, asked again for every refresh. */
  projects: () => string[];
  /** The starter skill map in the packaged plugin. */
  starterFile?: string;
  /** The bundled worker, `dist/home-worker.js`. */
  workerFile: string;
};
export type HomeStatus = { didRead: boolean; storage: 'file' | 'memory'; note: string | null };

export class Home {
  private worker: Worker | null = null;
  private waiting = new Map<number, { done: (reply: Reply) => void; fail: (e: Error) => void }>();
  private listeners = new Set<(data: HomeData) => void>();
  private data: HomeData | null = null;
  private digest: string | null = null;
  private count = 0;
  private running: Promise<HomeData> | null = null;
  private queued: Promise<HomeData> | null = null;
  private isClosed = false;
  private readonly options: HomeOptions;
  /** How the last refresh went, for a log line. */
  status: HomeStatus = { didRead: false, storage: 'memory', note: null };

  /** Use openHome(). */
  constructor(options: HomeOptions) { this.options = options; }

  /** The newest answer this window has; null until the first refresh on a new computer. */
  current(): HomeData | null { return this.data; }

  /** Checks the small files and reads them when one changed. A call during a check gets one more check. */
  refresh(): Promise<HomeData> {
    if (!this.running) return this.running = this.check().finally(() => { this.running = null; });
    return this.queued ??= this.running.catch(() => null).then(() => { this.queued = null; return this.refresh(); });
  }

  /** Calls `listener` with each new answer; a refresh that finds nothing new is silent. Gives a function that stops it. */
  onChange(listener: (data: HomeData) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  async close(): Promise<void> {
    this.isClosed = true;
    this.listeners.clear();
    const { worker } = this;
    if (!worker) return;
    const ended = new Promise((done) => worker.once('exit', done));
    worker.postMessage('close');
    await ended;
  }

  /** The saved answer, without looking at the small files. */
  async load(): Promise<void> { this.take(await this.ask('load')); }

  /** Looks in the newest answer this window has, with or without a database file. */
  async search(query: string): Promise<Found> { return (await this.ask('search', query)).found!; }

  private async check(): Promise<HomeData> {
    const reply = await this.ask('refresh');
    this.status = { didRead: reply.didRead, storage: reply.storage, note: reply.note };
    if (this.take(reply)) for (const listener of [...this.listeners]) listener(this.data!);
    return this.data!;
  }

  private take({ body, digest }: Reply): boolean {
    if (body === null) return false;
    this.data = JSON.parse(body) as HomeData;
    this.digest = digest;
    return true;
  }

  private async ask(ask: Question['ask'], query?: string): Promise<Reply> {
    if (this.isClosed) throw new Error('the home is closed');
    this.worker ??= this.start();
    const question: Question = { id: ++this.count, ask, projects: this.options.projects(), shown: this.digest, query };
    const reply = await new Promise<Reply>((done, fail) => {
      this.waiting.set(question.id, { done, fail });
      this.worker!.postMessage(question);
    });
    if (reply.error) throw new Error(reply.error);
    return reply;
  }

  private start(): Worker {
    const { folder, starterFile, workerFile } = this.options;
    const worker = new Worker(workerFile, { workerData: { folder, starterFile, workerFile } satisfies Setup });
    worker.on('message', (reply: Reply) => { this.waiting.get(reply.id)?.done(reply); this.waiting.delete(reply.id); });
    // A worker that ended is started again by the next refresh.
    const ended = (e: Error) => {
      if (this.worker === worker) this.worker = null;
      for (const { fail } of this.waiting.values()) fail(e);
      this.waiting.clear();
    };
    worker.on('error', ended);
    worker.on('exit', () => ended(new Error('the home stopped reading')));
    return worker;
  }
}

/** Opens the home with the saved answer, if there is one. Call refresh() next: the saved answer may be old. */
export async function openHome(options: HomeOptions): Promise<Home> {
  const home = new Home(options);
  await home.load();
  return home;
}
