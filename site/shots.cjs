// Takes the real app screens used on the page. Needs ../app/dist (npx expo export -p web).
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.join(__dirname, '../app/dist');
const T = { '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.ttf': 'font/ttf', '.css': 'text/css' };
http.createServer((q, r) => { let p = path.join(DIST, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(DIST, 'index.html'); r.setHeader('Content-Type', T[path.extname(p)] || 'application/octet-stream'); fs.createReadStream(p).pipe(r); }).listen(8111);
(async () => {
  const { REELS } = await import('./src/data.js');
  const names = [...new Set(REELS.map(r => r.folder))];
  const at = d => new Date(2026, 11, d, 9).getTime();
  const full = { title: 'Overnight oats in one jar', takeaway: 'Mix it at night. Breakfast is done before you wake up.', summary: 'One jar, five ingredients, no cooking. The base keeps for four days in the fridge.',
    keyPoints: ['Greek yogurt and protein powder together carry the protein, so the powder taste stays mild.', 'Chia seeds soak up milk and thicken the jar overnight.', 'Rolled oats hold their bite. Instant oats turn to paste.'],
    sections: [{ heading: 'Ingredients', items: ['1/2 cup rolled oats', '3/4 cup milk', '1/2 cup Greek yogurt', '1 scoop vanilla protein powder', '1 tbsp chia seeds'] }, { heading: 'Steps', items: ['Layer everything in a 500 ml jar.', 'Stir for 30 seconds, down to the corners.', 'Close the lid and chill for 6 hours.'] }, { heading: 'From the comments', items: ['Creator: use 1 cup of milk if you skip the yogurt.', 'A viewer says frozen berries go in at night, fresh ones in the morning.'] }],
    actionItems: ['Make four jars on Sunday night'], mentions: ['500 ml jar: fits one portion with room to stir'], tags: ['recipe', 'protein'], source: 'video' };
  const items = REELS.map((r, i) => ({ id: r.id, url: r.from === 'YouTube' ? 'https://youtube.com/shorts/x' + i : 'https://www.instagram.com/reel/x' + i + '/', platform: r.from.toLowerCase(), status: 'saved', createdAt: at(r.day), savedAt: at(r.day), folderId: r.folder, result: r.id === 'oats' ? full : { title: r.title, takeaway: r.take, summary: r.take, keyPoints: [], sections: [{ heading: r.head, items: r.items }], actionItems: [], mentions: [], tags: r.tags, source: 'video' } }));
  const q = (id, platform, status, extra) => ({ id, url: platform === 'youtube' ? 'https://youtube.com/shorts/' + id : 'https://www.instagram.com/reel/' + id + '/', platform, status, createdAt: at(23), ...extra });
  const R = i => ({ title: REELS[i].title, summary: REELS[i].take, keyPoints: [], actionItems: [], tags: [], source: 'video' });
  const queue = [q('q1', 'instagram', 'ready', { result: full }), q('q2', 'youtube', 'ready', { result: R(3) }), q('q3', 'instagram', 'ready', { result: R(8) }), q('q4', 'youtube', 'ready', { result: R(6) })];
  const seed = JSON.stringify({ folders: names.map(n => ({ id: n, name: n, createdAt: at(1) })), settings: { provider: 'gemini', keys: { gemini: 'x' }, models: {} }, items: [...queue, ...items] });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, colorScheme: 'light', locale: 'en-GB' });
  await ctx.addInitScript(s => localStorage.setItem('recap:v1', s), seed);
  const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(2026, 11, 23, 10)).catch(() => {});
  await page.route('**/generativelanguage.googleapis.com/**', r => r.abort());
  const go = async (u, wait, name) => { await page.goto('http://localhost:8111' + u); await page.getByText(wait).first().waitFor(); await page.waitForTimeout(1200); await page.screenshot({ path: `img/${name}.png` }); };
  await go('/', 'Review 4', 'inbox'); await go('/notes', 'Tokyo in three days', 'notes');
  await page.setViewportSize({ width: 390, height: 2300 }); await go('/note/oats', 'Takeaway', 'note');
  const marks = await page.evaluate(() => { const o = {}; for (const h of ['Takeaway', 'Key points', 'Ingredients', 'Steps', 'From the comments', 'Do this', 'Mentioned', 'Folder']) { const e = [...document.querySelectorAll('div')].filter(d => d.children.length === 0 && d.textContent.trim() === h)[0]; if (e) o[h] = Math.round(e.getBoundingClientRect().top); } return o; });
  console.log(JSON.stringify(marks)); process.exit(0);
})();
