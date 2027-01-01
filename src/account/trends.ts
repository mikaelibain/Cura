// Turning monthly totals into something to read: shares of all saves, and how they changed since the month before.
export type TrendRow = { month: string; name: string; detail: string; total: number };
export type Trend = TrendRow & { share: number | null; before: number | null };

// Totals of saves, so each can be shown as a share of everything saved that month. The others stand alone.
const SAVED = new Set(['brand', 'store', 'kind', 'price', 'save_country', 'type', 'hair_type', 'hair_style', 'format', 'scent', 'ingredient', 'claim', 'finish']);
// A share needs enough saves behind it in both months, or chance looks like a trend.
export const ENOUGH_SAVES = 200;

export const monthsOf = (rows: TrendRow[]) => [...new Set(rows.map(row => row.month))].sort().reverse();
const monthBefore = (month: string) => { if (!month) return ''; const [year, number] = month.split('-').map(Number); return new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 10); };

export function trendsOf(rows: TrendRow[], month: string): Trend[] {
  const earlier = monthBefore(month), savesIn = (when: string) => Number(rows.find(row => row.month === when && row.name === 'saves')?.total ?? 0);
  const saves = savesIn(month), savesBefore = savesIn(earlier), totals = new Map(rows.filter(row => row.month === earlier).map(row => [`${row.name} ${row.detail}`, Number(row.total)]));
  return rows.filter(row => row.month === month && row.name !== 'saves').map(row => {
    const share = SAVED.has(row.name) && saves > 0 ? Number(row.total) / saves : null, was = totals.get(`${row.name} ${row.detail}`);
    return { ...row, total: Number(row.total), share, before: share !== null && was !== undefined && savesBefore > 0 ? was / savesBefore : null };
  });
}

/** What takes up clearly more of what people save than a month ago, strongest first. */
export function rising(rows: TrendRow[], month: string, most = 8): Trend[] {
  const enough = [month, monthBefore(month)].every(when => Number(rows.find(row => row.month === when && row.name === 'saves')?.total ?? 0) >= ENOUGH_SAVES);
  return enough ? trendsOf(rows, month).filter(row => !['store', 'price', 'save_country', 'kind'].includes(row.name) && row.before !== null && row.share! >= row.before * 1.2)
    .sort((a, b) => b.share! / b.before! - a.share! / a.before!).slice(0, most) : [];
}

export type Growth = { people: number; used_day: number; used_week: number; used_month: number; could_week: number; back_week: number; could_month: number; back_month: number; paid_this_month: number; weeks: { week: string; joined: number; visits: number; saves: number }[] };
/** "up 12%" against the week before. This week is not over, so the last two full weeks are compared. */
export function changeOf(weeks: Growth['weeks'], what: 'joined' | 'visits' | 'saves'): string {
  const [earlier, last] = [weeks.at(-3)?.[what], weeks.at(-2)?.[what]].map(value => Number(value ?? 0));
  if (earlier < 10) return 'too few to compare';
  const change = Math.round((last / earlier - 1) * 100);
  return change === 0 ? 'the same as the week before' : `${change > 0 ? 'up' : 'down'} ${Math.abs(change)}% on the week before`;
}
