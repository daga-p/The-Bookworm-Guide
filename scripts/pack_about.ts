/** Tidies the output of fetch_about.py and packs it for the preview build.
    usage: npx vite-node scripts/pack_about.ts ABOUT.json OUT.json   Lists the books left without a usable description. */
import { readFileSync, writeFileSync } from 'node:fs';
import { tidy } from '../src/lib/about';
import { BOOKS } from '../src/lib/catalogue';

const [from, to] = process.argv.slice(2), raw = JSON.parse(readFileSync(from, 'utf8'));
const english = (t: string) => (t.match(/\b(the|and|of|to|a|in|is|his|her|with|that|for)\b/gi)?.length ?? 0) / t.split(/\s+/).length > 0.17;
const out: Record<string, unknown> = {}, gaps: string[] = [];
for (const b of BOOKS) {
  const r = raw[b.id]; let t = r ? tidy(r.about) : '';
  if (t.length < 60 || !english(t)) t = '';
  if (!t && !b.about) gaps.push(`${b.id}\t${b.t}\t${b.a}`);
  out[b.id] = [b.about ? '' : t, r?.stars ?? []];
}
writeFileSync(to, JSON.stringify(out));
console.log(gaps.join('\n')); console.log(BOOKS.length, 'books,', gaps.length, 'without a description');
