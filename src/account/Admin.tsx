import { useCallback, useEffect, useState } from 'react';
import { leaveOutThisBrowser } from '../counts';
import { ENOUGH_SAVES, changeOf, monthsOf, rising, trendsOf, type Growth } from './trends';
import { adminGrowth, adminOverview, adminTrends, auth, authHeader, findAccount, type FoundAccount } from './cloud';
import './account.css';

type Overview = {
  accounts: number; accounts_week: number; active_week: number; canvases: number; boards: number; products: number; database_bytes: number; last_cleanup: string | null; suspended: number; joined: number; came_back: number;
  days: { day: string; name: string; total: number }[];
  stores: { name: string; detail: string; total: number }[];
  log: { id: number; at: string; action: string; target: string }[];
};
type Trends = Awaited<ReturnType<typeof adminTrends>>;
type Server = { used?: { name: string; used: number; most: number }[]; reports: { id: string; reportedAt: string; title: string }[]; feedback?: { id: string; text: string; email: string; at: string }[]; switches: Record<string, boolean>; keys: Record<string, boolean>; limits?: { database: number; paid: number } };

const NAMES: Record<string, string> = {
  visit: 'Visits', ceiling_reached: 'Turned away at a daily ceiling', board_made: 'Boards made', import_complete: 'Imports, complete', import_partly: 'Imports, partly', import_failed: 'Imports, failed', import_refused: 'Imports refused (unsafe or adult)',
  import_paid: 'Paid lookups', import_limit: 'Reached the import limit', price_check: 'Price checks', store_click: 'Store clicks', share_made: 'Links shared', share_refused: 'Shares refused (words or unsafe links)',
  share_viewed: 'Shared boards opened', share_copied: 'Shared boards copied', share_reported: 'Reports', sign_in: 'Sign-ins', guest_locked: 'Locked guest visits', template_used: 'Templates used', save_failed: 'Canvases that could not be saved', crash: 'Screens that crashed', server_error: 'Server errors',
};
const SWITCHES: Record<string, string> = { IMPORTS_OFF: 'Importing', PAID_IMPORTS_OFF: 'Paid lookups', GUEST_PAID_OFF: 'Paid lookups without an account', IMAGES_OFF: 'Store pictures', SHARING_OFF: 'Sharing', SEARCH_OFF: 'Picture search' };
const KEYS: Record<string, string> = { FIRECRAWL_API_KEY: 'Firecrawl (paid lookups)', BRAVE_SEARCH_API_KEY: 'Brave (picture search)', GOOGLE_WEB_RISK_API_KEY: 'Web Risk (dangerous links)', RESEND_API_KEY: 'Resend (report emails)', ALERT_EMAIL: 'Your alert address', COUNTS_KEY: 'Counting' };
const number = (value: number) => Number(value).toLocaleString();
const when = (value: string | null) => value ? new Date(value).toLocaleString() : 'not yet';

const place = (code: string) => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code; } catch { return code; } };
const words = (detail: string) => detail.replaceAll('-', ' ').replace(/^./, letter => letter.toUpperCase());
const shown = (name: string, detail: string) => name.endsWith('_country') ? place(detail) : name === 'store' ? detail : name === 'price' ? detail.replaceAll('-', ' ').replace(/^[a-z]{3}/, code => code.toUpperCase())
  : name === 'pair' ? detail.split('.').map((part, at) => at ? part.replaceAll('-', ' ') : words(part)).join(' + ') : name.includes('brand') ? detail.split('-').map(words).join(' ') : words(detail);
const SECTIONS: [string, Record<string, string>][] = [
  ['Products and brands', { type: 'Types of product', brand: 'Brands', kind: 'Kinds of product', price: 'Price ranges', store: 'Stores' }],
  ['What they are like', { hair_type: 'Made for this hair', hair_style: 'Hair styles', format: 'Formats', scent: 'Scents', ingredient: 'Ingredients', claim: 'Claims', finish: 'Makeup finish' }],
  ['On the same board', { pair: 'Seen together' }],
  ['After saving', { bought_type: 'Types bought', bought_brand: 'Brands bought', removed_type: 'Types removed', removed_brand: 'Brands removed', checked_type: 'Types price-checked', checked_brand: 'Brands price-checked' }],
  ['Where', { save_country: 'Countries saving', visit_country: 'Countries visiting' }],
];
const TRENDS: Record<string, string> = Object.assign({}, ...SECTIONS.map(([, lists]) => lists));
const percent = (part: number) => `${(part * 100).toFixed(part < .1 ? 1 : 0)}%`;

// What people save, as groups. The database leaves out anything counted fewer than 20 times.
function GroupTotals({ trends }: { trends: Trends | null }) {
  const all = trends?.rows ?? [], months = monthsOf(all), [chosen, setMonth] = useState(''), month = chosen || months[0] || '', rows = trendsOf(all, month), up = rising(all, month), saves = Number(all.find(row => row.month === month && row.name === 'saves')?.total ?? 0);
  const save = () => {
    const csv = ['month,total,what,times,share of saves', ...months.flatMap(when => trendsOf(all, when)).map(row => [row.month.slice(0, 7), TRENDS[row.name] ?? row.name, shown(row.name, row.detail), row.total, row.share === null ? '' : percent(row.share)].map(value => `"${String(value).replaceAll('"', '""')}"`).join(','))].join('\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); link.download = 'cura-group-totals.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const list = (name: string) => { const found = rows.filter(row => row.name === name).slice(0, 10); return found.length > 0 && <div key={name}><h4>{TRENDS[name]}</h4><table><tbody>{found.map(row => <tr key={row.detail}>
    <td>{shown(name, row.detail)}</td><td className="number">{number(row.total)}</td>{row.share !== null && <td className="number admin-share">{percent(row.share)}</td>}</tr>)}</tbody></table></div>; };
  return <><h2 id="trends">What people save</h2>
    {!trends ? <p>Run database part 7 in Supabase to switch this on.</p> : !months.length ? <p>Nothing has been counted {trends.smallest} times yet.{trends.hidden > 0 && ` ${number(trends.hidden)} smaller groups are hidden.`}</p> : <>
      <p><label>Month <select value={month} onChange={event => setMonth(event.target.value)}>{months.map(entry => <option key={entry} value={entry}>{new Date(entry + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })}</option>)}</select></label> <button type="button" onClick={save}>Download</button></p>
      {saves > 0 && <p>{number(saves)} products saved. The percentage is how much of that each one is.</p>}
      <h3>Growing</h3>
      {up.length > 0 ? <div className="admin-scroll"><table><tbody>{up.map(row => <tr key={row.name + row.detail}><td>{shown(row.name, row.detail)}<br /><small>{TRENDS[row.name]}</small></td><td className="number">{percent(row.before!)} → <strong>{percent(row.share!)}</strong> of saves</td></tr>)}</tbody></table></div>
        : <p>Shows what takes up more of people’s saves than the month before. It needs two months with at least {ENOUGH_SAVES} saves each.</p>}
      {SECTIONS.map(([title, lists]) => { const filled = Object.keys(lists).map(list).filter(Boolean); return filled.length > 0 && <section key={title}><h3>{title}</h3><div className="admin-groups">{filled}</div></section>; })}</>}
    <p className="admin-note">Groups counted fewer than {trends?.smallest ?? 20} times are hidden, and erased when the month ends. The same person can be counted more than once, so say “saved 40 times”, never “40 people”. Health, pregnancy, faith, sex and similar products are never counted.</p></>;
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
  const [data, setData] = useState<Overview | null>(null), [server, setServer] = useState<Server | null>(null), [trends, setTrends] = useState<Trends | null>(null), [growth, setGrowth] = useState<Growth | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const { data: { session } } = await auth.getSession();
    if (!session) { setState('closed'); return; }
    try { setData(await adminOverview() as unknown as Overview); } catch (error) {
      setState((error as { status?: number }).status === 0 ? 'failed' : 'closed'); return;
    }
    leaveOutThisBrowser();
    setState('open');
    void adminTrends().then(setTrends, () => setTrends(null));
    void adminGrowth().then(setGrowth, () => setGrowth(null));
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
  const megabytes = data.database_bytes / 1_048_576, limits = server?.limits ?? { database: 500, paid: 200 }, paid = Number(growth?.paid_this_month ?? 0);
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10), many = (count: number, one: string, more = `${one}s`) => `${number(count)} ${count === 1 ? one : more}`;
  const attention: [string, string][] = [
    ...(server?.reports.length ? [[`${many(server.reports.length, 'reported board')} waiting`, '#reports']] : []),
    ...(server?.feedback?.length ? [[`${many(server.feedback.length, 'message')} from people`, '#messages']] : []),
    ...([['save_failed', 'canvas could not be saved', 'canvases could not be saved'], ['crash', 'screen crashed', 'screens crashed'], ['server_error', 'server error', 'server errors'], ['ceiling_reached', 'request turned away at a daily limit', 'requests turned away at a daily limit']] as const).flatMap(([name, one, more]) => sum(name, yesterday) > 0 ? [[`${many(sum(name, yesterday), one, more)} since yesterday`, '#activity']] : []),
    ...(server?.used ?? []).filter(limit => limit.used >= limit.most * .8).map(limit => [`${limit.name}: ${number(limit.used)} of ${number(limit.most)} used today`, '#costs']),
    ...(paid >= limits.paid * .8 ? [[`${number(paid)} of ${number(limits.paid)} paid lookups used this month`, '#costs']] : []),
    ...(megabytes >= limits.database * .8 ? [[`The database holds ${megabytes.toFixed(0)} of ${number(limits.database)} MB`, '#costs']] : []),
    ...(data.last_cleanup && Date.now() - Date.parse(data.last_cleanup) > 3 * 86_400_000 ? [['The daily clean-up has not run for 3 days', '#costs']] : []),
    ...Object.entries(server?.switches ?? {}).filter(([, off]) => off).map(([name]) => [`${SWITCHES[name] ?? name} is switched off`, '#services']),
    ...Object.entries(server?.keys ?? {}).filter(([, set]) => !set).map(([name]) => [`${KEYS[name] ?? name} is not set up`, '#services']),
    ...(data && !growth ? [['Run database part 8 in Supabase to see growth and the newer totals', '#growth']] : []),
  ] as [string, string][];
  const back = (came: number, could: number) => could < 10 ? 'Too few yet' : `${Math.round(came / could * 100)}%`;
  const table = (title: string, rows: [string, number][]) => rows.length > 0 && <><h2>{title}</h2><table><tbody>{rows.map(([name, total]) => <tr key={name}><td>{name}</td><td className="number">{number(total)}</td></tr>)}</tbody></table></>;

  return <main className="admin">
    <header><h1>Cura admin</h1><div><button type="button" disabled={busy} onClick={() => void load()}>Refresh</button> <a href="/">Back to Cura</a></div></header>
    <p className="admin-note">Only you can open this page. It shows totals, never names or anyone’s boards. Visits from this browser are left out.</p>
    {message && <p role="status">{message}</p>}

    <nav className="admin-jump" aria-label="On this page"><a href="#growth">Growth</a><a href="#trends">Trends</a><a href="#costs">Costs</a><a href="#reports">Reports</a><a href="#messages">Messages</a><a href="#activity">Activity</a><a href="#services">Services</a></nav>

    <h2>Needs a look</h2>
    {attention.length === 0 ? <p>{server ? 'Nothing right now.' : 'Checking…'}</p> : <ul className="admin-attention">{attention.map(([text, where]) => <li key={text}><a href={where}>{text}</a></li>)}</ul>}

    <h2 id="growth">Growth</h2>
    {growth ? <><dl className="admin-tiles">
      {([['People with an account', number(growth.people), changeOf(growth.weeks, 'joined') === 'too few to compare' ? '' : `New people ${changeOf(growth.weeks, 'joined')}`], ['Used Cura this week', number(growth.used_week), `${number(growth.used_day)} today, ${number(growth.used_month)} in 30 days`],
        ['Came back after a week', back(growth.back_week, growth.could_week), `${number(growth.back_week)} of ${number(growth.could_week)} who joined in the last 60 days`], ['Came back after a month', back(growth.back_month, growth.could_month), `${number(growth.back_month)} of ${number(growth.could_month)} who joined in the last 120 days`]] as const).map(([name, value, more]) => <div key={name}><dt>{name}{more && <small>{more}</small>}</dt><dd>{value}</dd></div>)}
    </dl>
    <div className="admin-scroll"><table><thead><tr><th scope="col">Week of</th><th scope="col" className="number">New people</th><th scope="col" className="number">Visits</th><th scope="col" className="number">Products saved</th></tr></thead>
      <tbody>{[...growth.weeks].reverse().map((week, place) => <tr key={week.week}><td>{new Date(week.week + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })}{place === 0 && ' (so far)'}</td><td className="number">{number(week.joined)}</td><td className="number">{number(week.visits)}</td><td className="number">{number(week.saves)}</td></tr>)}</tbody></table></div>
    <p className="admin-note">Products saved: {changeOf(growth.weeks, 'saves')}. Your own account is left out. Visits include people without an account, whose boards stay on their own devices.</p></>
      : <p>Run database part 8 in Supabase to see this.</p>}
    <p className="admin-note">In accounts now: {many(Number(data.canvases), 'canvas', 'canvases')}, {many(Number(data.boards), 'board')} and {many(Number(data.products), 'product')}.</p>

    <GroupTotals trends={trends} />

    <h2 id="costs">Costs and limits</h2>
    <div className="admin-scroll"><table><tbody>
      {growth && <tr><td>Paid lookups this month (Firecrawl)</td><td className={`number ${paid >= limits.paid * .8 ? 'is-off' : ''}`}>{number(paid)} of {number(limits.paid)}</td></tr>}
      <tr><td>Database</td><td className={`number ${megabytes >= limits.database * .8 ? 'is-off' : ''}`}>{megabytes.toFixed(0)} of {number(limits.database)} MB</td></tr>
      {server?.used?.map(limit => <tr key={limit.name}><td>{limit.name}, today</td><td className={`number ${limit.used >= limit.most * .8 ? 'is-off' : ''}`}>{number(limit.used)} of {number(limit.most)}</td></tr>)}
    </tbody></table></div>
    <p className="admin-note">The daily ones stop at their limit until midnight UTC, so a busy day cannot run up a bill. People without an account can use two thirds of them. Last daily clean-up: {when(data.last_cleanup)}.</p>

    <h2 id="reports">Reported boards</h2>
    {!server ? <p>Reports show here once Cura runs on Cloudflare.</p> : server.reports.length === 0 ? <p>None waiting.</p> : <div className="admin-scroll"><table><tbody>{server.reports.map(report => <tr key={report.id}>
      <td><a href={`/?share=${report.id}`} target="_blank" rel="noopener noreferrer">{report.title || 'Shared board'}</a><br /><small>Reported {when(report.reportedAt)}</small></td>
      <td className="number"><button type="button" disabled={busy} onClick={() => void decide(report.id, 'keep')}>Keep it</button> <button type="button" className="danger" disabled={busy} onClick={() => void decide(report.id, 'remove')}>Take down</button></td></tr>)}</tbody></table></div>}

    <h2 id="messages">Messages</h2>
    {!server?.feedback?.length ? <p>None waiting. People can write from Settings or their account menu.</p> : <><div className="admin-scroll"><table><tbody>{server.feedback.map(note => <tr key={note.id}>
      <td><div className="admin-message">{note.text}</div><small>{when(note.at)}{note.email && <> · {note.email}</>}</small></td>
      <td className="number"><button type="button" disabled={busy} onClick={() => void decide(note.id, 'feedback-done')}>Done, remove it</button></td></tr>)}</tbody></table></div>
      <p className="admin-note">Anyone can write here, so never open links or send passwords because a message asks. Messages are removed after 90 days.</p></>}

    <h2 id="activity">Activity</h2>
    {names.length === 0 ? <p>Nothing counted yet. Counting starts when COUNTS_KEY is set in Cloudflare.</p> : <div className="admin-scroll"><table><thead><tr><th scope="col">What</th><th scope="col" className="number">Today</th><th scope="col" className="number">7 days</th><th scope="col" className="number">30 days</th></tr></thead>
      <tbody>{names.map(name => <tr key={name}><td>{NAMES[name] ?? name}</td><td className="number">{number(sum(name, today))}</td><td className="number">{number(sum(name, week))}</td><td className="number">{number(sum(name, ''))}</td></tr>)}</tbody></table></div>}

    {table('Stores people open, 30 days', stores(['store_click']))}
    {table('Stores that are hard to import, 30 days', stores(['import_failed', 'import_partly']))}
    {table('Where errors happened, 30 days', stores(['server_error']))}

    <Accounts onDone={load} />
    {data.suspended > 0 && <p>{number(data.suspended)} paused now.</p>}

    {server && <><h2 id="services">Switches and services</h2><div className="admin-scroll"><table><tbody>
      {Object.entries(server.switches).map(([name, off]) => <tr key={name}><td>{SWITCHES[name] ?? name}</td><td className={off ? 'is-off' : ''}>{off ? 'Switched off' : 'On'}</td></tr>)}
      {Object.entries(server.keys).map(([name, set]) => <tr key={name}><td>{KEYS[name] ?? name}</td><td className={set ? '' : 'is-off'}>{set ? 'Set up' : 'Not set up'}</td></tr>)}
    </tbody></table></div><p className="admin-note">Change these in Cloudflare: Workers & Pages, cura, Settings, Variables and Secrets.</p></>}

    {data.log.length > 0 && <><h2>What you did</h2><div className="admin-scroll"><table><tbody>{data.log.map(entry => <tr key={entry.id}><td>{entry.action}</td><td>{entry.target}</td><td>{when(entry.at)}</td></tr>)}</tbody></table></div></>}
  </main>;
}
