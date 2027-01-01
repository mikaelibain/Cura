import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const contentType = (file) => ({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
}[path.extname(file).toLowerCase()] ?? 'application/octet-stream');

// The address people write to, shown on the help, privacy, terms and copyright pages. It is a setting, not code:
// GitHub, Settings, Secrets and variables, Actions, Variables, CONTACT_EMAIL.
const contact = (process.env.CONTACT_EMAIL ?? '').trim();
if (contact && !/^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(contact)) throw new Error('CONTACT_EMAIL should be one plain email address.');
const NO_CONTACT = 'A contact address will be added here before launch.';
const withContact = page => contact ? page.replaceAll(NO_CONTACT, `Write to <a href="mailto:${contact}">${contact}</a>.`) : page;

const assets = {};
const addFile = (filename, urlPath) => {
  const bytes = /\.html$/.test(filename) ? Buffer.from(withContact(readFileSync(filename, 'utf8'))) : readFileSync(filename);
  const binary = /\.(?:woff2|ttf|png|jpe?g|webp|ico)$/i.test(filename);
  assets[urlPath] = {
    contentType: contentType(filename),
    body: binary ? bytes.toString('base64') : bytes.toString('utf8'),
    ...(binary ? { encoding: 'base64' } : {}),
    // Files under these folders never change under the same name. The others can, so they are kept briefly.
    ...(urlPath === '/index.html' ? { cacheControl: 'no-cache' } : /^\/(?:assets|fonts|template-assets)\//.test(urlPath) ? {} : { cacheControl: 'public, max-age=3600' }),
  };
};
const addTree = (directory, urlPrefix) => {
  if (!statSync(directory, { throwIfNoEntry: false })?.isDirectory()) return;
  for (const name of readdirSync(directory)) {
    const filename = path.join(directory, name);
    if (statSync(filename).isDirectory()) addTree(filename, `${urlPrefix}/${name}`);
    else addFile(filename, `${urlPrefix}/${name}`);
  }
};

addFile('dist/index.html', '/index.html');
addTree('dist/assets', '/assets');
addTree('dist/fonts', '/fonts');
// The interface font lives with the template art, which is otherwise left out. Without it the site
// falls back to whatever font the phone has.
const uiFont = 'template-assets/first-ten/fonts/DMSans.ttf';
if (existsSync(path.join('dist', uiFont))) addFile(path.join('dist', uiFont), '/' + uiFont);
for (const name of ['favicon.ico', 'favicon.svg', 'robots.txt', 'privacy.html', 'terms.html', 'help.html', 'copyright.html', 'pages.css', 'apple-touch-icon.png', 'icon-192.png', 'social-card.png']) {
  if (statSync(path.join('dist', name), { throwIfNoEntry: false })?.isFile()) addFile(path.join('dist', name), `/${name}`);
}

let worker = readFileSync('worker/index.js', 'utf8');
// Allow the bot check's address only when the bot check is switched on.
const botCheck = process.env.VITE_TURNSTILE_SITE_KEY || readFileSync('src/account/config.ts', 'utf8').match(/VITE_TURNSTILE_SITE_KEY \|\| '([^']+)'/)?.[1];
if (botCheck) worker = worker.replace("script-src 'self';", "script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com;");
// The test site uses its own database. Building it with the live site's address by mistake must not work.
const config = readFileSync('src/account/config.ts', 'utf8');
const liveUrl = config.match(/VITE_SUPABASE_URL \|\| '([^']+)'/)[1], liveKey = config.match(/VITE_SUPABASE_PUBLISHABLE_KEY \|\| '([^']+)'/)[1];
const databaseUrl = process.env.VITE_SUPABASE_URL || liveUrl, databaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || liveKey;
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(databaseUrl)) throw new Error('VITE_SUPABASE_URL should look like https://something.supabase.co');
if (process.env.CURA_SITE === 'staging' && databaseUrl === liveUrl) throw new Error('The test site needs its own Supabase project. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
if (!worker.includes(liveUrl) || !worker.includes(liveKey)) throw new Error('worker/index.js and src/account/config.ts name different databases.');
worker = worker.replaceAll(liveUrl, databaseUrl).replaceAll(liveKey, databaseKey);
if (!worker.includes('__CURA_STATIC_ASSETS__')) throw new Error('Worker asset placeholder is missing.');
mkdirSync('dist/server', { recursive: true });
mkdirSync('dist/.openai', { recursive: true });
const shareService=readFileSync('src/publicShare.mjs','utf8').replace(/^export /gm,'');
const labelNames='asWord,isPrivate,kindOf,typeOf,labelsOf,isType,isPair',productLabels=readFileSync('src/productLabels.mjs','utf8').replace(/^export /gm,'');
if(!worker.includes('/*__CURA_PRODUCT_LABELS__*/'))throw new Error('Worker label placeholder is missing.');
writeFileSync('dist/server/index.js', worker.replace('/*__CURA_PRODUCT_LABELS__*/',()=>`const {${labelNames}}=(()=>{${productLabels}\nreturn {${labelNames}};})();`).replace('__CURA_STATIC_ASSETS__', () => JSON.stringify(assets)).replace('__CURA_SHARE_SERVICE__',()=>`const {handlePublicShare,removeShare}=(()=>{${shareService}\nreturn {handlePublicShare,removeShare};})();`));
// Only the ChatGPT Sites copy has this file, so a fresh download must build without it.
if (existsSync('.openai/hosting.json')) copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json');

// Cloudflare serves these itself (see "assets" in wrangler.jsonc): free, unlimited, and without waking the
// Worker, so a flood of visits cannot use up its daily allowance on them. The Worker keeps its own copy
// for hosts without that feature. Pages stay with the Worker, which marks shared links as unlisted.
const served = Object.keys(assets).filter(urlPath => /^\/(?:assets|fonts|template-assets)\//.test(urlPath) || /^\/(?:favicon\.|[\w-]+\.png$)/.test(urlPath));
rmSync('dist/static', { recursive: true, force: true });
for (const urlPath of served) {
  const target = path.join('dist/static', urlPath);
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(path.join('dist', urlPath), target);
}
const kept = '  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n  X-Content-Type-Options: nosniff\n  Strict-Transport-Security: max-age=31536000\n';
writeFileSync('dist/static/_headers', ['/assets/*', '/fonts/*', '/template-assets/*'].map(rule => rule + '\n' + kept).join('')
  + served.filter(urlPath => urlPath.endsWith('.png')).map(urlPath => urlPath + '\n  ! Cache-Control\n  Cache-Control: public, max-age=86400\n  X-Content-Type-Options: nosniff\n').join('')
  + "/favicon.*\n  ! Cache-Control\n  Cache-Control: public, max-age=3600\n  X-Content-Type-Options: nosniff\n  Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\n");

// The Worker embeds the application shell and compiled bundles. Keep the
// deployable archive small; template imagery is not required for URL imports.
for (const name of ['assets', 'fonts', 'template-assets', 'template-previews', 'index.html']) {
  rmSync(path.join('dist', name), { recursive: true, force: true });
}
console.log(`Built Worker with ${Object.keys(assets).length} embedded app assets.`);
