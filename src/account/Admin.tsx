import { useCallback, useEffect, useState } from 'react';
import { leaveOutThisBrowser } from '../counts';
import { adminOverview, adminTrends, auth, authHeader, findAccount, type FoundAccount } from './cloud';
import './account.css';

type Overview = {
  accounts: number; accounts_week: number; active_week: number; canvases: number; boards: number; products: number; database_bytes: number; last_cleanup: string | null; suspended: number; joined: number; came_back: number;
  days: { day: string; name: string; total: number }[];
  stores: { name: string; detail: string; total: number }[];
  log: { id: number; at: string; action: string; target: string }[];
};
type Trends = Awaited<ReturnType<typeof adminTrends>>;
type Server = { used?: { name: string; used: number; most: number }[]; reports: { id: string; reportedAt: string; title: string }[]; feedback?: { id: string; text: string; email: string; at: string }[]; switches: Record<string, boolean>; keys: Record<string, boolean> };

const NAMES: Record<string, string> = {
  visit: 'Visits', ceiling_reached: 'Turned away at a daily ceiling', board_made: 'Boards made', import_complete: 'Imports, complete', import_partly: 'Imports, partly', import_failed: 'Imports, failed', import_refused: 'Imports refused (unsafe or adult)',
  import_paid: 'Paid lookups', import_limit: 'Reached the import limit', price_check: 'Price checks', store_click: 'Store clicks', share_made: 'Links shared', share_refused: 'Shares refused (words or unsafe links)',
  share_viewed: 'Shared boards opened', share_copied: 'Shared boards copied', share_reported: 'Reports', sign_in: 'Sign-ins', guest_locked: 'Locked guest visits', template_used: 'Templates used', save_failed: 'Canvases that could not be saved', crash: 'Screens that crashed', server_error: 'Server errors',
};
const SWITCHES: Record<string, string> = { IMPORTS_OFF: 'Importing', PAID_IMPORTS_OFF: 'Paid lookups', GUEST_PAID_OFF: 'Paid lookups without an account', IMAGES_OFF: 'Store pictures', SHARING_OFF: 'Sharing', SEARCH_OFF: 'Picture search' };
const KEYS: Record<string, string> = { FIRECRAWL_API_KEY: 'Firecrawl (paid lookups)', BRAVE_SEARCH_API_KEY: 'Brave (picture search)', GOOGLE_WEB_RISK_API_KEY: 'Web Risk (dangerous links)', RESEND_API_KEY: 'Resend (report emails)', ALERT_EMAIL: 'Your alert address', COUNTS_KEY: 'Counting' };
const number = (value: number) => Number(value).toLocaleString();
const when = (value: string | null) => value ? new Date(value).toLocaleString() : 'not yet';

const TRENDS: Record<string, string> = { brand: 'Brands saved', store: 'Stores saved from', kind: 'Kinds of product', price: 'Price ranges', save_country: 'Countries saving', visit_country: 'Countries visiting' };
const place = (code: string) => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code; } catch { return code; } };
const shown = (name: string, detail: string) => name.endsWith('_country') ? place(detail) : name === 'store' ? detail : name === 'price' ? detail.replaceAll('-', ' ').replace(/^[a-z]{3}/, code => code.toUpperCase()) : detail.replaceAll('-', ' ');

// What people save, as groups. The database leaves out anything counted fewer than 20 times.
function GroupTotals({ trends }: { trends: Trends | null }) {
  const months = [...new Set((trends?.rows ?? []).map(row => row.month))], [chosen, setMonth] = useState(''), month = chosen || months[0];
  const save = () => {
    const csv = ['month,total,what,times', ...(trends?.rows ?? []).map(row => [row.month.slice(0, 7), TRENDS[row.name] ?? row.name, shown(row.name, row.detail), row.total].map(value => `"${String(value).replaceAll('"', '""')}"`).join(','))].join('\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); link.download = 'cura-group-totals.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return <><h2>What people save</h2>
    {!trends ? <p>Run database part 7 in Supabase to switch this on.</p> : !months.length ? <p>Nothing has been counted {trends.smallest} times yet.{trends.hidden > 0 && ` ${number(trends.hidden)} smaller groups are hidden.`}</p> : <>
      <p><label>Month <select value={month} onChange={event => setMonth(event.target.value)}>{months.map(entry => <option key={entry} value={entry}>{new Date(entry + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })}</option>)}</select></label> <button type="button" onClick={save}>Download</button></p>
      <div className="admin-groups">{Object.keys(TRENDS).map(name => { const rows = trends.rows.filter(row => row.month === month && row.name === name).slice(0, 10); return rows.length > 0 && <div key={name}><h3>{TRENDS[name]}</h3><table><tbody>{rows.map(row => <tr key={row.detail}><td>{shown(name, row.detail)}</td><td className="number">{number(row.total)}</td></tr>)}</tbody></table></div>; })}</div></>}
    <p className="admin-note">Groups counted fewer than {trends?.smallest ?? 20} times are hidden, and erased when the month ends. The same person can be counted more than once, so say “saved 40 times”, never “40 people”.</p></>;
}

function Accounts({ onDone }: { onDone: () => Promise<void> }) {
  const [email, setEmail] = useState(''), [found, setFound] = useState<FoundAccount | null>(null), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const look = async () => { setBusy(true); setMessage(''); setFound(null); try { const account = await findAccount(email); setFound(account); if (!account) setMessage('No account uses that address.'); } catch { setMessage('That did not work. Try again.'); } setBusy(false); };
  const change = async (action: 'pause' | 'unpause') => {
    if (!found) return;
    const reason = action === 'pause' ? window.prompt('Why? Only you see this note. Pausing stops saving and takes down everything they shared.') : '';
    if (reason === null) return;
    setBusy(true);
    const done = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json', ...await authHeader() }, body: JSON.stringify({ id: found.id, action, reason }) }).then(answer => answer.ok, () => false);
    setMessage(done ? action === 'pause' ? 'Paused.' : 'Working again.' : 'That did not work. Try again.');
    if (done) { setFound({ ...found, suspended: action === 'pause', reason }); await onDone(); }
    setBusy(false);
  };
  return <><h2>Pause an account</h2>
    <p className="admin-note">Use the exact email, for example when someone keeps sharing things that are not allowed. You never see their boards.</p>
    <form onSubmit={event => { event.preventDefault(); void look(); }}><label>Email <input type="email" required value={email} onChange={event => setEmail(event.target.value)} /></label> <button type="submit" disabled={busy}>Find</button></form>
    {message && <p role="status">{message}</p>}
    {found && <p>Joined {new Date(found.created).toLocaleDateString()}, {found.canvases} canvas{found.canvases === 1 ? '' : 'es'}. {found.admin ? 'This is an admin account, so it cannot be paused.' : found.suspended ? <>Paused{found.reason ? `: ${found.reason}` : ''}. <button type="button" disabled={busy} onClick={() => void change('unpause')}>Let them back in</button></> : <button type="button" className="danger" disabled={busy} onClick={() => void change('pause')}>Pause this account</button>}</p>}
  </>;
}

export function Admin() {
  const [state, setState] = useState<'opening' | 'closed' | 'open' | 'failed'>('opening');
  const [data, setData] = useState<Overview | null>(null), [server, setServer] = useState<Server | null>(null), [trends, setTrends] = useState<Trends | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const { data: { session } } = await auth.getSession();
    if (!session) { setState('closed'); return; }
    try { setData(await adminOverview() as unknown as Overview); } catch (error) {
      setState((error as { status?: number }).status === 0 ? 'failed' : 'closed'); return;
    }
    leaveOutThisBrowser();
    setState('open');
    void adminTrends().then(setTrends, () => setTrends(null));
    setServer(await fetch('/api/admin', { headers: await authHeader(), cache: 'no-store' }).then(answer => answer.ok ? answer.json() as Promise<Server> : null).catch(() => null));
  }, []);
  useEffect(() => { document.title = 'Cura admin'; void load(); }, [load]);

  const decide = async (id: string, action: 'remove' | 'keep' | 'feedback-done') => {
    if (action === 'remove' && !window.confirm('Take this board down? The link stops working for everyone and cannot be brought back.')) return;
    setBusy(true); setMessage('');
    const done = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json', ...await authHeader() }, body: JSON.stringify({ id, action }) }).then(answer => answer.ok, () => false);
    setMessage(done ? action === 'remove' ? 'Taken down.' : action === 'keep' ? 'Report cleared.' : 'Message removed.' : 'That did not work. Try again.');
    await load(); setBusy(false);
  };

  if (state === 'opening') return <main className="admin"><p role="status">Opening…</p></main>;
  // The same words whether someone is signed out or is not the owner.
  if (state !== 'open' || !data) return <main className="admin"><h1>{state === 'failed' ? 'No connection' : 'Nothing here'}</h1><p>{state === 'failed' ? 'Try again in a moment.' : 'If this is your page, sign in on Cura first, then come back.'}</p><p><a href="/">Go to Cura</a></p></main>;

  const today = new Date().toISOString().slice(0, 10), week = new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);
  const sum = (name: string, from: string) => data.days.filter(entry => entry.name === name && entry.day >= from).reduce((total, entry) => total + Number(entry.total), 0);
  const names = [...new Set([...Object.keys(NAMES), ...data.days.map(entry => entry.name)])].filter(name => sum(name, '') > 0);
  const stores = (picked: string[]) => {
    const totals = new Map<string, number>();
    data.stores.filter(entry => picked.includes(entry.name)).forEach(entry => totals.set(entry.detail, (totals.get(entry.detail) ?? 0) + Number(entry.total)));
    return [...totals].sort((a, b) => b[1] - a[1]).slice(0, 10);
  };
  const table = (title: string, rows: [string, number][]) => rows.length > 0 && <><h2>{title}</h2><table><tbody>{rows.map(([name, total]) => <tr key={name}><td>{name}</td><td className="number">{number(total)}</td></tr>)}</tbody></table></>;

  return <main className="admin">
    <header><h1>Cura admin</h1><div><button type="button" disabled={busy} onClick={() => void load()}>Refresh</button> <a href="/">Back to Cura</a></div></header>
    <p className="admin-note">Only you can open this page. It shows totals, never names or anyone’s boards. Visits from this browser are left out.</p>
    {message && <p role="status">{message}</p>}

    <h2>Reported boards</h2>
    {!server ? <p>Reports show here once Cura runs on Cloudflare.</p> : server.reports.length === 0 ? <p>None waiting.</p> : <div className="admin-scroll"><table><tbody>{server.reports.map(report => <tr key={report.id}>
      <td><a href={`/?share=${report.id}`} target="_blank" rel="noopener noreferrer">{report.title || 'Shared board'}</a><br /><small>Reported {when(report.reportedAt)}</small></td>
      <td className="number"><button type="button" disabled={busy} onClick={() => void decide(report.id, 'keep')}>Keep it</button> <button type="button" className="danger" disabled={busy} onClick={() => void decide(report.id, 'remove')}>Take down</button></td></tr>)}</tbody></table></div>}

    <h2>Messages</h2>
    {!server?.feedback?.length ? <p>None waiting. People can write from Settings or their account menu.</p> : <><div className="admin-scroll"><table><tbody>{server.feedback.map(note => <tr key={note.id}>
      <td><div className="admin-message">{note.text}</div><small>{when(note.at)}{note.email && <> · {note.email}</>}</small></td>
      <td className="number"><button type="button" disabled={busy} onClick={() => void decide(note.id, 'feedback-done')}>Done, remove it</button></td></tr>)}</tbody></table></div>
      <p className="admin-note">Anyone can write here, so never open links or send passwords because a message asks. Messages are removed after 90 days.</p></>}

    <h2>Now</h2>
    <dl className="admin-tiles">
      {([['Accounts', data.accounts], ['New this week', data.accounts_week], ['Active this week', data.active_week], ['Canvases', data.canvases], ['Boards', data.boards], ['Products', data.products]] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{number(value)}</dd></div>)}
      <div><dt>Database, of 500 MB free</dt><dd>{(data.database_bytes / 1_048_576).toFixed(0)} MB</dd></div>
    </dl>
    {data.joined > 0 && <p>Of {number(data.joined)} people who joined 1 to 5 weeks ago, {number(data.came_back)} came back after their first week.</p>}
    <p className="admin-note">These count accounts only. Guests’ boards stay on their own devices. Last daily clean-up: {when(data.last_cleanup)}.</p>

    <h2>Activity</h2>
    {names.length === 0 ? <p>Nothing counted yet. Counting starts when COUNTS_KEY is set in Cloudflare.</p> : <div className="admin-scroll"><table><thead><tr><th scope="col">What</th><th scope="col" className="number">Today</th><th scope="col" className="number">7 days</th><th scope="col" className="number">30 days</th></tr></thead>
      <tbody>{names.map(name => <tr key={name}><td>{NAMES[name] ?? name}</td><td className="number">{number(sum(name, today))}</td><td className="number">{number(sum(name, week))}</td><td className="number">{number(sum(name, ''))}</td></tr>)}</tbody></table></div>}

    {server?.used && server.used.length > 0 && <><h2>Limits today</h2><div className="admin-scroll"><table><tbody>{server.used.map(limit => <tr key={limit.name}><td>{limit.name}</td><td className={`number ${limit.used >= limit.most * .8 ? 'is-off' : ''}`}>{number(limit.used)} of {number(limit.most)}</td></tr>)}</tbody></table></div>
      <p className="admin-note">Each of these stops at its limit until midnight UTC. People without an account can use two thirds, so members always have some left.</p></>}

    <GroupTotals trends={trends} />

    {table('Stores people open, 30 days', stores(['store_click']))}
    {table('Stores that are hard to import, 30 days', stores(['import_failed', 'import_partly']))}
    {table('Where errors happened, 30 days', stores(['server_error']))}

    <Accounts onDone={load} />
    {data.suspended > 0 && <p>{number(data.suspended)} paused now.</p>}

    {server && <><h2>Switches and services</h2><div className="admin-scroll"><table><tbody>
      {Object.entries(server.switches).map(([name, off]) => <tr key={name}><td>{SWITCHES[name] ?? name}</td><td className={off ? 'is-off' : ''}>{off ? 'Switched off' : 'On'}</td></tr>)}
      {Object.entries(server.keys).map(([name, set]) => <tr key={name}><td>{KEYS[name] ?? name}</td><td className={set ? '' : 'is-off'}>{set ? 'Set up' : 'Not set up'}</td></tr>)}
    </tbody></table></div><p className="admin-note">Change these in Cloudflare: Workers & Pages, cura, Settings, Variables and Secrets.</p></>}

    {data.log.length > 0 && <><h2>What you did</h2><div className="admin-scroll"><table><tbody>{data.log.map(entry => <tr key={entry.id}><td>{entry.action}</td><td>{entry.target}</td><td>{when(entry.at)}</td></tr>)}</tbody></table></div></>}
  </main>;
}
