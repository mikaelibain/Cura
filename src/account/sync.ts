// Saves one canvas online. The app always saves to the device first; this follows a moment later.
export type SaveResult =
  | { kind: 'saved'; revision: number }
  | { kind: 'changed-elsewhere'; revision: number; data: unknown }
  | { kind: 'gone' }          // deleted on another device
  | { kind: 'too-soon' }
  | { kind: 'offline' }
  | { kind: 'signed-out' }
  | { kind: 'refused'; message: string };

export type SyncState = 'saved' | 'saving' | 'offline' | 'refused' | 'clash' | 'gone' | 'signed-out';
export type SyncUpdate = { state: SyncState; message?: string; revision: number; remote?: { revision: number; data: unknown } };

// The database may return the same canvas with its fields in another order.
export function sameCanvas(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const key of keys) if (!sameCanvas(x[key], y[key])) return false;
  return true;
}

type Options = {
  revision: number;
  /** What the account holds at that revision, when it is known. */
  data?: unknown;
  save: (data: unknown, revision: number) => Promise<SaveResult>;
  onUpdate: (update: SyncUpdate) => void;
  onDirty: (dirty: boolean, revision: number) => void;
  delay?: number;
  maxDelay?: number;
  retry?: number;
};

export class CanvasSync {
  private pending: unknown;
  private hasPending = false;
  private running: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private firstChange = 0;
  private failures = 0;
  private stopped = false;
  revision: number;
  /** The last version known to be in the account. */
  stored: unknown;
  state: SyncState = 'saved';

  private options: Options;

  constructor(options: Options) { this.options = options; this.revision = options.revision; this.stored = options.data; }

  get dirty() { return this.hasPending || this.running !== null; }

  change(data: unknown) {
    if (this.stopped) return;
    this.pending = data;
    if (!this.hasPending) this.firstChange = Date.now();
    this.hasPending = true;
    this.options.onDirty(true, this.revision);
    if (this.state === 'clash' || this.state === 'gone' || this.state === 'signed-out') return;
    this.failures = 0;
    this.report('saving');
    const { delay = 2500, maxDelay = 10_000 } = this.options;
    this.schedule(Math.max(0, Math.min(delay, this.firstChange + maxDelay - Date.now())));
  }

  // Saves now and waits. True when everything is stored online.
  async flush(): Promise<boolean> {
    for (let i = 0; i < 6 && this.dirty && !this.stopped; i += 1) {
      clearTimeout(this.timer);
      await this.run();
      if (!this.hasPending) break;
      if (this.state !== 'saving') break;
      await new Promise(resolve => setTimeout(resolve, this.options.retry ?? 1200));
    }
    return !this.dirty;
  }

  retryNow() { if (!this.stopped && this.hasPending && this.state === 'offline') this.schedule(0); }

  signedOut() { clearTimeout(this.timer); this.report('signed-out'); }
  signedInAgain() { if (this.state === 'signed-out') { this.state = 'offline'; this.retryNow(); } }

  // The account moved on without anything in the canvas changing, for example because it was renamed.
  caughtUp(revision: number) { if (!this.dirty) { this.revision = revision; this.options.onDirty(false, revision); } }

  // "Replace with mine" after a clash: carry on from the newer version.
  overwrite(revision: number, data?: unknown) {
    this.revision = revision;
    this.state = 'saving';
    if (data !== undefined || this.hasPending) this.change(data ?? this.pending);
  }

  pause() { clearTimeout(this.timer); }
  resume() { if (this.hasPending) this.schedule(0); }
  stop() { this.stopped = true; clearTimeout(this.timer); }

  private report(state: SyncState, extra: Partial<SyncUpdate> = {}) {
    this.state = state;
    if (!this.stopped) this.options.onUpdate({ state, revision: this.revision, ...extra });
  }

  private schedule(wait: number) { clearTimeout(this.timer); this.timer = setTimeout(() => void this.run(), wait); }

  private run(): Promise<void> {
    if (this.running) return this.running;
    if (this.stopped || !this.hasPending || ['clash', 'gone', 'signed-out'].includes(this.state)) return Promise.resolve();
    this.running = this.send().finally(() => { this.running = null; });
    return this.running;
  }

  private async send() {
    const data = this.pending;
    let result: SaveResult;
    try { result = await this.options.save(data, this.revision); } catch { result = { kind: 'offline' }; }
    if (this.stopped) return;
    // The last save may have arrived even though its answer was lost.
    if (result.kind === 'changed-elsewhere' && sameCanvas(result.data, JSON.parse(JSON.stringify(data)))) result = { kind: 'saved', revision: result.revision };
    const { retry = 1200, delay = 2500 } = this.options;
    if (result.kind === 'saved') {
      this.revision = result.revision;
      this.stored = data;
      this.failures = 0;
      if (this.pending === data) {
        this.pending = undefined; this.hasPending = false;
        this.options.onDirty(false, this.revision);
        this.report('saved');
      } else {
        this.firstChange = Date.now();
        this.options.onDirty(true, this.revision);
        this.schedule(delay);
      }
    } else if (result.kind === 'too-soon') this.schedule(retry);
    else if (result.kind === 'offline') {
      this.failures += 1;
      this.report('offline');
      this.schedule(Math.min(60_000, 5000 * 2 ** (this.failures - 1)));
    } else if (result.kind === 'refused') this.report('refused', { message: result.message });
    else if (result.kind === 'gone') this.report('gone');
    else if (result.kind === 'signed-out') this.report('signed-out');
    else this.report('clash', { remote: { revision: result.revision, data: result.data } });
  }
}
