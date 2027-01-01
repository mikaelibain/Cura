import { AuthClient, type Session } from '@supabase/auth-js';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import type { SaveResult } from './sync';
import type { SavedLink } from '../savedLinks';

export type CanvasRow = { id: string; name: string; revision: number; updated_at: string; deleted_at: string | null };
export type DeletedBoard = { board_id: string; board: { name?: string; [key: string]: unknown }; items: { id: string }[]; deleted_at: string };
export type CanvasData = { items: { id: string }[]; outfits: { id: string }[]; [key: string]: unknown };

export const sessionKey = 'cura-session-v1';
export const auth = new AuthClient({
  url: `${SUPABASE_URL}/auth/v1`,
  headers: { apikey: SUPABASE_KEY },
  storageKey: sessionKey,
  flowType: 'pkce',
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: true,
});

export class CloudError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}

const PLAIN: Record<string, string> = {
  too_many_canvases: 'You already have 5 canvases. Delete one first.',
  canvas_too_large: 'This canvas is too big to save online. Remove some boards or products.',
  too_many_boards: 'A canvas can hold up to 100 boards. Remove one to save online.',
  too_many_products: 'A canvas can hold up to 500 products. Remove some to save online.',
  board_full: 'A board can hold up to 50 products. Remove some to save online.',
  account_suspended: 'This account is paused, so changes are not saved online. Contact Cura if you think this is a mistake.',
  too_many_links: 'You can keep 200 saved links. Remove some first.',
  no_room: 'This browser has no room to set your changes aside. Tap Done to keep them, or Keep both.',
  canvas_bad_shape: 'This canvas could not be saved online. It is still on this device.',
};
export const plainError = (error: unknown): string =>
  error instanceof CloudError ? PLAIN[error.code] ?? (error.status === 0 ? 'You seem to be offline. Try again in a moment.' : 'That did not work. Please try again.') : 'That did not work. Please try again.';

// The database cannot store the null character, or half of an emoji left by a cut-off title.
const clean = (_key: string, value: unknown) => typeof value === 'string'
  ? value.replace(/\u0000/g, '').replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd') : value;

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { data } = await auth.getSession();
  const session: Session | null = data.session;
  if (!session) throw new CloudError('signed_out', 401);
  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method,
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: body === undefined ? undefined : JSON.stringify(body, clean),
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store',
    });
  } catch { throw new CloudError('offline', 0); }
  const answer = await response.json().catch(() => null) as { message?: string } | null;
  if (!response.ok) throw new CloudError(answer?.message ?? 'failed', response.status);
  return answer as T;
}

export const authHeader = async (): Promise<Record<string, string>> => {
  try { const { data } = await auth.getSession(); return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}; } catch { return {}; }
};
export const adminOverview = () => request<Record<string, unknown>>('POST', 'rpc/admin_overview', {});
export const adminTrends = () => request<{ smallest: number; hidden: number; rows: { month: string; name: string; detail: string; total: number }[] }>('POST', 'rpc/admin_trends', {});
export const adminGrowth = () => request<import('./trends').Growth>('POST', 'rpc/admin_growth', {});
export const deleteAccount = () => request<unknown>('POST', 'rpc/delete_my_account', {});
export async function downloadEverything() {
  const { data } = await auth.getUser();
  if (!data.user) throw new CloudError('signed_out', 401);
  const rows = await listCanvases();
  const canvases = [];
  for (const entry of rows) canvases.push(await loadCanvas(entry.id));
  return {
    madeBy: 'Cura', madeAt: new Date().toISOString(),
    account: { email: data.user.email, name: data.user.user_metadata?.full_name, picture: data.user.user_metadata?.avatar_url, created: data.user.created_at },
    canvases,
    earlierCopies: await request<unknown[]>('GET', 'canvas_history?select=canvas_id,revision,saved_at,data&order=id.desc'),
    deletedBoards: await request<unknown[]>('GET', 'deleted_boards?select=canvas_id,board_id,deleted_at,board,items&order=deleted_at.desc'),
    savedLinks: await listSavedLinks(),
    importsByMonth: await request<unknown[]>('GET', 'import_usage?select=month,used&order=month.desc'),
  };
}

const fields = 'id,name,revision,updated_at,deleted_at';
const row = (id: string) => `canvases?id=eq.${encodeURIComponent(id)}`;

export const listCanvases = () => request<CanvasRow[]>('GET', `canvases?select=${fields}&order=updated_at.desc`);
export const loadCanvas = async (id: string) => (await request<(CanvasRow & { data: CanvasData })[]>('GET', `${row(id)}&select=${fields},data`))[0] ?? null;
export const createCanvas = async (name: string, data: unknown) => (await request<CanvasRow[]>('POST', `canvases?select=${fields}`, { name, data }))[0];
export const renameCanvas = (id: string, name: string) => request<CanvasRow[]>('PATCH', `${row(id)}&select=${fields}`, { name });
export const trashCanvas = (id: string) => request<CanvasRow[]>('PATCH', `${row(id)}&select=${fields}`, { deleted_at: new Date().toISOString() });
export const restoreCanvas = (id: string) => request<CanvasRow[]>('PATCH', `${row(id)}&select=${fields}`, { deleted_at: null });
export const eraseCanvas = (id: string) => request<unknown>('DELETE', `${row(id)}&deleted_at=not.is.null&select=id`);
export type Copy = { id: number; saved_at: string; boards: number; products: number; names: string | null };
export const listCopies = (canvas: string) => request<Copy[]>('POST', 'rpc/list_copies', { canvas });
export const keepCopy = (canvas: string) => request<unknown>('POST', 'rpc/keep_copy', { canvas });
export const loadCopy = async (id: number) => (await request<{ data: CanvasData }[]>('GET', `canvas_history?id=eq.${id}&select=data`))[0]?.data ?? null;
export const listSavedLinks = async (): Promise<SavedLink[]> => (await request<{ share_id: string; title: string; owner_name: string; saved_at: string }[]>('GET', 'saved_links?select=share_id,title,owner_name,saved_at&order=saved_at.desc'))
  .map(link => ({ id: link.share_id, title: link.title, owner: link.owner_name, savedAt: link.saved_at }));
export const saveLinks = (links: SavedLink[]) => request<unknown>('POST', 'saved_links?select=share_id', links.map(link => ({ share_id: link.id, title: link.title.slice(0, 240), owner_name: link.owner.slice(0, 80) })));
export const forgetLink = (id: string) => request<unknown>('DELETE', `saved_links?share_id=eq.${encodeURIComponent(id)}&select=share_id`);
export type FoundAccount = { id: string; created: string; canvases: number; admin: boolean; suspended: boolean; reason: string | null };
export const findAccount = (email: string) => request<FoundAccount | null>('POST', 'rpc/admin_find', { email });
export const listDeletedBoards = (canvasId: string) => request<DeletedBoard[]>('GET', `deleted_boards?canvas_id=eq.${encodeURIComponent(canvasId)}&select=board_id,board,items,deleted_at&order=deleted_at.desc`);
export const eraseDeletedBoard = (canvasId: string, boardId: string) => request<unknown>('DELETE', `deleted_boards?canvas_id=eq.${encodeURIComponent(canvasId)}&board_id=eq.${encodeURIComponent(boardId)}&select=board_id`);

// Saves only if nobody else saved since "revision", so two devices cannot overwrite each other.
export async function saveCanvas(id: string, data: unknown, revision: number): Promise<SaveResult> {
  try {
    const saved = await request<CanvasRow[]>('PATCH', `${row(id)}&revision=eq.${revision}&select=${fields}`, { data });
    if (saved.length) return { kind: 'saved', revision: saved[0].revision };
    const latest = await loadCanvas(id);
    return !latest || latest.deleted_at ? { kind: 'gone' } : { kind: 'changed-elsewhere', revision: latest.revision, data: latest.data };
  } catch (error) {
    if (!(error instanceof CloudError)) throw error;
    if (error.code === 'save_too_soon') return { kind: 'too-soon' };
    if (error.code === 'canvas_deleted') return { kind: 'gone' };
    if (error.status === 401) return { kind: 'signed-out' };
    if (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500) return { kind: 'offline' };
    return { kind: 'refused', message: PLAIN[error.code] ?? 'This canvas could not be saved online. It is still on this device.' };
  }
}
