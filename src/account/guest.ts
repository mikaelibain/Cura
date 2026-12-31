// Without an account, boards live on this device: editable for 7 days, then view-only, then removed after 14.
const DAY = 86_400_000;
export const GUEST_EDIT_DAYS = 7;
export const GUEST_REMIND_DAY = 5;
export const GUEST_KEEP_DAYS = 14;

export type GuestPhase = 'none' | 'open' | 'reminder' | 'locked' | 'expired';
export type GuestStatus = { phase: GuestPhase; editUntil: Date | null; keepUntil: Date | null; daysLeft: number };

export function guestStatus(startedAt: number | null, now = Date.now()): GuestStatus {
  if (startedAt === null || !Number.isFinite(startedAt)) return { phase: 'none', editUntil: null, keepUntil: null, daysLeft: GUEST_EDIT_DAYS };
  // A device clock that was set wrong must not lock or remove anything early.
  const start = Math.min(startedAt, now), age = (now - start) / DAY;
  return {
    phase: age >= GUEST_KEEP_DAYS ? 'expired' : age >= GUEST_EDIT_DAYS ? 'locked' : age >= GUEST_REMIND_DAY ? 'reminder' : 'open',
    editUntil: new Date(start + GUEST_EDIT_DAYS * DAY),
    keepUntil: new Date(start + GUEST_KEEP_DAYS * DAY),
    daysLeft: Math.max(0, Math.ceil(GUEST_EDIT_DAYS - age)),
  };
}

type SavedCanvas = { items?: unknown; outfits?: unknown; sections?: unknown };
const filled = (value: unknown) => Array.isArray(value) && value.length > 0;
export const hasWork = (canvas: SavedCanvas | null | undefined): boolean =>
  Boolean(canvas && (filled(canvas.items) || filled(canvas.outfits) || filled(canvas.sections)));
