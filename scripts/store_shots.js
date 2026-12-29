// Takes the App Store screenshots from the built app in dist/ and puts them in store/screenshots/, which git ignores.
// usage: npx vite build && node scripts/store_shots.js
// They show real book covers, which stay out of this public repository, so they are made where they are uploaded.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url));
const DIST = at('dist'), OUT = at('store/screenshots/APP_IPHONE_67'), COVERS = process.env.COVERS ?? mkdtempSync(join(tmpdir(), 'covers-'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const NOW = Date.parse('2026-12-26T20:10:00Z'), day = (n) => new Date(NOW - n * 864e5).toISOString().slice(0, 10);
const problems = [];

// A made-up reader. No Smut, because store pages must suit all ages
const read = { OL66534W: 'liked', OL18012166W: 'loved', OL16509148W: 'loved', OL27482W: 'loved', OL66554W: 'liked', OL1095427W: 'loved', OL450063W: 'liked', OL17345493W: 'loved' };
const reader = {
  v: 1, onboarded: true, goal: 'next', genres: ['fantasy', 'classics', 'literary'], authors: ['Madeline Miller'], country: 'uk', theme: 'dark',
  read: Object.fromEntries(Object.entries(read).map(([id, r]) => [id, { r, on: day(20) }])),
  want: ['OL26443093W', 'OL20893680W', 'OL20157354W', 'OL66513W', 'OL4321141W', 'OL85892W'],
  current: 'OL16086747W', progress: { OL16086747W: { page: 182, total: 390 } }, days: [0, 1, 3, 4].map(day), reminders: { on: true, days: [1, 3, 6], time: '21:30' },
};

const tab = (name) => (p) => p.locator('nav[aria-label=Main] button', { hasText: name }).click();
const SHOTS = [
  ['1-home', 'Your next read: found!', '#5a20cf', '#fff', async () => {}],
  ['2-next', 'Suggestions that tell you why', '#dc1f7e', '#fff', tab('Next read')],
  ['3-toplist', 'Work through the Top 100s', '#ffd3e9', '#2a0b45', async (p) => { await tab('Top 100')(p); await p.getByRole('button', { name: /^Classics/ }).first().click(); }],
  ['4-reading', 'See how far you’ve got', '#5a20cf', '#fff', tab('Reading')],
  ['5-search', 'Search any book or author', '#ffd3e9', '#2a0b45', async (p) => {
    await p.getByRole('button', { name: /Search any book/ }).first().click();
    const box = p.locator('input[type=search]'); await box.fill('jane austen'); await p.waitForTimeout(3000); await box.blur();
  }],
];

const download = (url, file) => new Promise((done) => execFile('curl', ['-sfL', '-m', '20', '-o', file, url], (e) => done(!e && existsSync(file) && statSync(file).size > 1500)));
const asked = new Map();
/** A cover from Open Library or its archive, tried a few times because either can be slow */
function cover(n, size) {
  const key = `${n}-${size}`, file = join(COVERS, key + '.jpg');
  if (!asked.has(key)) asked.set(key, (async () => {
    if (existsSync(file) && statSync(file).size > 1500) return file;
    const p = String(n).padStart(10, '0'), box = `${size.toLowerCase()}_covers_${p.slice(0, 4)}`;
    const urls = [`https://covers.openlibrary.org/b/id/${n}-${size}.jpg?default=false`, ...(n >= 8e6 ? [`https://archive.org/download/${box}/${box}_${p.slice(4, 6)}.zip/${p}-${size}.jpg`] : [])];
    for (let t = 0; t < 6; t++) if (await download(urls[t % urls.length], file)) return file;
    return null;
  })());
  return asked.get(key);
}

const server = createServer((q, r) => {
  let f = join(DIST, normalize(decodeURIComponent(q.url.split('?')[0]))); if (f.endsWith('/')) f += 'index.html';
  if (!existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'text/plain' }); createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, ok));
const home = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const phone = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, locale: 'en-GB', isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
await phone.route(/githubusercontent|openlibrary\.org\/(search|works)/, (r) => r.abort());
await phone.route(/covers\.openlibrary\.org|archive\.org/, async (r) => {
  const n = Number(r.request().url().match(/(\d+)-[SML]\.jpg/)?.[1]), file = n && (await cover(n, 'L') ?? await cover(n, 'M'));
  if (n && !file) problems.push(`No cover ${n}`);
  await (file ? r.fulfill({ path: file, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' } }) : r.abort()).catch(() => {});
});
await phone.addInitScript((s) => localStorage.setItem('bookworm-guide:v1', s), JSON.stringify(reader));

async function screen([name, , , , go]) {
  const p = await phone.newPage(); p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  await p.clock.setFixedTime(NOW); await p.goto(home);
  await p.addStyleTag({ content: ':root{--top:59px!important;--bot:34px!important}' }); // the space an iPhone keeps for its clock and home bar
  await p.waitForTimeout(800); await go(p);
  for (let quiet = 0, n = -1; quiet < 4; await p.waitForTimeout(1000)) { await Promise.all(asked.values()); quiet = asked.size === n ? quiet + 1 : 0; n = asked.size; }
  const png = await p.screenshot(); await p.close(); return png.toString('base64');
}

const font = readdirSync(join(DIST, 'assets')).find((f) => /latin-(?!ext).*\.woff2$/.test(f));
const letters = readFileSync(join(DIST, 'assets', font)).toString('base64');
const W = 440, H = 956, w = W * 0.8, k = w / 402; // 6.9-inch iPhone, 1320 by 2868 pixels. Apple scales these down for smaller ones
const frame = (title, back, ink, png) => `<style>@font-face{font-family:I;src:url(data:font/woff2;base64,${letters});font-weight:400 700}
*{margin:0;box-sizing:border-box}body{width:${W}px;height:${H}px;background:${back};overflow:hidden;font-family:I;position:relative}
h1{color:${ink};font-size:${W * 0.098}px;line-height:1.05;letter-spacing:-.03em;font-weight:700;text-align:center;padding:${H * 0.052}px 28px 0;text-wrap:balance}
.f{position:absolute;left:${(W - w) / 2 - 8}px;top:${H * 0.195}px;border:8px solid #0d0319;border-radius:52px;overflow:hidden;background:#0d0319;width:${w + 16}px;height:${874 * k + 16}px}.f img{width:${w}px;display:block;border-radius:44px}
.b{position:absolute;top:${14 * k}px;left:0;right:0;height:${37 * k}px;color:#fff;font:600 ${17 * k}px I}.b i{position:absolute;left:50%;transform:translateX(-50%);width:${122 * k}px;height:${36 * k}px;border-radius:40px;background:#000}.b span{position:absolute;left:${48 * k}px;top:${8 * k}px}</style>
<h1>${title}</h1><div class="f"><img src="data:image/png;base64,${png}"><div class="b"><span>9:41</span><i></i></div></div>`;

rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const paper = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3 })).newPage();
for (const s of SHOTS) {
  await paper.setContent(frame(s[1], s[2], s[3], await screen(s)));
  await paper.evaluate(() => document.fonts.ready); await paper.waitForTimeout(200);
  await paper.screenshot({ path: join(OUT, s[0] + '.png') }); console.log(s[0], createHash('md5').update(readFileSync(join(OUT, s[0] + '.png'))).digest('hex'));
}
await browser.close(); server.close();
console.log(`${asked.size} cover files asked for`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
