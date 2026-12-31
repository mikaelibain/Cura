import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const contentType = (file) => ({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
}[path.extname(file).toLowerCase()] ?? 'application/octet-stream');

const assets = {};
const addFile = (filename, urlPath) => {
  const bytes = readFileSync(filename);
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
for (const name of ['favicon.ico', 'favicon.svg', 'robots.txt', 'privacy.html', 'terms.html', 'help.html', 'copyright.html']) {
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
writeFileSync('dist/server/index.js', worker.replace('__CURA_STATIC_ASSETS__', () => JSON.stringify(assets)).replace('__CURA_SHARE_SERVICE__',()=>`const {handlePublicShare,removeShare}=(()=>{${shareService}\nreturn {handlePublicShare,removeShare};})();`));
// Only the ChatGPT Sites copy has this file, so a fresh download must build without it.
if (existsSync('.openai/hosting.json')) copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json');

// The Worker embeds the application shell and compiled bundles. Keep the
// deployable archive small; template imagery is not required for URL imports.
for (const name of ['assets', 'fonts', 'template-assets', 'template-previews', 'index.html']) {
  rmSync(path.join('dist', name), { recursive: true, force: true });
}
console.log(`Built Worker with ${Object.keys(assets).length} embedded app assets.`);
