import { REELS } from './data.js';

// Draws each reel twice: the video (front) and the note (back).
export const FW = 540, FH = 960;
const FONT = '"Instrument Sans", system-ui, sans-serif';

function canvas(scale) {
  const c = document.createElement('canvas');
  c.width = FW * scale; c.height = FH * scale;
  const g = c.getContext('2d'); g.scale(scale, scale);
  return [c, g];
}
function type(g, size, weight, narrow) {
  g.font = `${weight} ${size}px ${FONT}`;
  if ('fontStretch' in g) g.fontStretch = narrow ? 'condensed' : 'normal';
  if ('letterSpacing' in g) g.letterSpacing = narrow ? `${-size * 0.03}px` : '0px';
}
function wrap(g, text, max) {
  const out = []; let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > max && line) { out.push(line); line = w; } else line = t;
  }
  out.push(line); return out;
}
function para(g, text, x, y, max, lh) {
  for (const l of wrap(g, text, max)) { g.fillText(l, x, y); y += lh; }
  return y;
}
const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); };
const line = (g, pts, w, color) => { g.strokeStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };

const ART = {
  jar(g, r) {
    g.fillStyle = r.hi; g.beginPath(); g.roundRect(150, 420, 240, 40, 12); g.fill();
    g.fillStyle = r.fg; g.beginPath(); g.roundRect(130, 474, 280, 356, 54); g.fill();
    g.save(); g.clip(); g.fillStyle = '#E9B98A'; g.fillRect(130, 700, 280, 140); g.fillStyle = r.hi; g.fillRect(130, 640, 280, 34);
    for (let i = 0; i < 26; i++) { circle(g, 145 + (i * 97) % 255, 712 + (i * 53) % 110, 7); g.fillStyle = i % 3 ? '#D79B66' : '#FFF4EC'; g.fill(); }
    g.restore();
  },
  squat(g, r) {
    line(g, [[70, 838], [470, 838]], 10, r.fg);
    line(g, [[80, 470], [460, 470]], 14, r.hi);
    for (const x of [96, 444]) { g.fillStyle = r.hi; g.beginPath(); g.roundRect(x - 16, 400, 32, 140, 14); g.fill(); }
    circle(g, 270, 420, 46); g.fillStyle = r.fg; g.fill();
    line(g, [[270, 490], [270, 660]], 62, r.fg);
    line(g, [[258, 668], [140, 690], [176, 822]], 42, r.fg); line(g, [[282, 668], [400, 690], [364, 822]], 42, r.fg);
  },
  pie(g, r) {
    const c = [270, 630], a = -Math.PI / 2; let s = a;
    for (const [part, col, off] of [[.5, r.fg, 0], [.3, r.hi, 0], [.2, '#FFF4F2', 26]]) {
      const e = s + part * Math.PI * 2, m = (s + e) / 2;
      g.fillStyle = col; g.beginPath(); g.moveTo(c[0] + Math.cos(m) * off, c[1] + Math.sin(m) * off); g.arc(c[0] + Math.cos(m) * off, c[1] + Math.sin(m) * off, 196, s, e); g.fill(); s = e;
    }
  },
  drip(g, r) {
    g.fillStyle = r.fg; g.beginPath(); g.moveTo(110, 430); g.lineTo(430, 430); g.lineTo(310, 610); g.lineTo(230, 610); g.fill();
    g.fillStyle = '#7A4A32'; g.beginPath(); g.moveTo(160, 470); g.lineTo(380, 470); g.lineTo(306, 582); g.lineTo(234, 582); g.fill();
    line(g, [[270, 626], [270, 690]], 10, r.hi);
    g.fillStyle = r.hi; g.beginPath(); g.roundRect(150, 700, 240, 140, [12, 12, 60, 60]); g.fill();
    g.strokeStyle = r.hi; g.lineWidth = 22; g.beginPath(); g.arc(396, 758, 38, -1.3, 1.5); g.stroke();
  },
  grid(g, r) {
    for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = y === 0 ? r.hi : (x + y * 3) % 5 === 0 ? r.fg : 'rgba(228,241,234,.2)';
      g.beginPath(); g.roundRect(60 + x * 108, 430 + y * 70, 96, 58, 8); g.fill();
    }
  },
  sun(g, r) {
    circle(g, 270, 580, 170); g.fillStyle = r.hi; g.fill();
    g.fillStyle = r.fg; g.beginPath(); g.moveTo(40, 850); g.lineTo(210, 600); g.lineTo(300, 720); g.lineTo(360, 650); g.lineTo(500, 850); g.fill();
    g.fillStyle = r.bg; g.beginPath(); g.moveTo(166, 665); g.lineTo(210, 600); g.lineTo(256, 662); g.lineTo(228, 690); g.lineTo(206, 668); g.lineTo(186, 688); g.fill();
  },
  leaf(g, r) {
    line(g, [[270, 840], [262, 640], [300, 440]], 12, r.fg);
    const leaf = (x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.fillStyle = r.fg; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-110, -40, -90, -190, 0, -230); g.bezierCurveTo(90, -190, 110, -40, 0, 0); g.fill(); line(g, [[0, -10], [0, -190]], 5, r.bg); g.restore(); };
    leaf(300, 470, .5, .72); leaf(264, 640, -1.15, .9); leaf(268, 700, 1.1, .85);
    line(g, [[222, 800], [318, 792]], 9, r.hi);
  },
  strings(g, r) {
    circle(g, 270, 690, 150); g.fillStyle = r.hi; g.fill(); circle(g, 270, 690, 118); g.fillStyle = '#2B0813'; g.fill();
    for (let i = 0; i < 6; i++) line(g, [[170 + i * 40, 400], [170 + i * 40, 860]], 3 + (5 - i) * 1.3, r.fg);
    for (const [x, y] of [[210, 450], [290, 500], [330, 450]]) { circle(g, x, y, 22); g.fillStyle = r.hi; g.fill(); }
  },
  horizon(g, r) {
    const k = g.createLinearGradient(0, 380, 0, 720); k.addColorStop(0, r.bg); k.addColorStop(1, r.hi); g.fillStyle = k; g.fillRect(0, 380, FW, 340);
    circle(g, 270, 700, 110); g.fillStyle = r.fg; g.fill(); g.fillStyle = '#16233D'; g.fillRect(0, 700, FW, 260);
    for (let i = 0; i < 6; i++) { g.fillStyle = r.fg; g.globalAlpha = .8 - i * .12; g.beginPath(); g.roundRect(180 + i * 12, 722 + i * 22, 180 - i * 24, 7, 4); g.fill(); } g.globalAlpha = 1;
  },
  fold(g, r) {
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#fff' : r.hi; g.beginPath(); g.roundRect(80 + i * 8, 750 - i * 84, 380 - i * 16, 74, [22, 22, 10, 10]); g.fill(); line(g, [[104 + i * 8, 802 - i * 84], [430 - i * 8, 802 - i * 84]], 3, 'rgba(58,13,27,.18)'); }
  },
  stretch(g, r) {
    circle(g, 330, 460, 44); g.fillStyle = r.fg; g.fill();
    line(g, [[322, 530], [270, 690], [400, 730], [396, 838]], 50, r.fg); line(g, [[316, 550], [210, 470], [120, 400]], 32, r.fg);
    line(g, [[180, 706], [330, 752]], 16, r.hi); line(g, [[210, 716], [196, 838]], 12, r.hi); line(g, [[180, 706], [170, 540]], 14, r.hi);
  },
  wave(g, r) {
    [60, 140, 240, 330, 210, 300, 130, 60, 26, 26, 120, 220, 90].forEach((h, i) => { g.fillStyle = i === 8 || i === 9 ? r.hi : r.fg; g.beginPath(); g.roundRect(50 + i * 34, 630 - h / 2, 20, h, 10); g.fill(); });
  },
};

export function front(r, scale = 1) {
  const [c, g] = canvas(scale);
  g.fillStyle = r.bg; g.fillRect(0, 0, FW, FH);
  ART[r.art](g, r);
  g.fillStyle = r.fg; type(g, 84, 650, true); para(g, r.caption, 44, 128, FW - 80, 82);
  g.fillStyle = r.fg; g.globalAlpha = .25; g.beginPath(); g.roundRect(44, 904, FW - 88, 6, 3); g.fill();
  g.globalAlpha = 1; g.beginPath(); g.roundRect(44, 904, 60 + (r.day * 13) % 300, 6, 3); g.fill();
  return c;
}
export function back(r, scale = 1) {
  const [c, g] = canvas(scale); const ink = '#3A0D1B';
  g.fillStyle = '#fff'; g.fillRect(0, 0, FW, FH);
  g.fillStyle = r.bg; g.fillRect(0, 0, FW, 26);
  g.fillStyle = '#7C5963'; type(g, 25, 500); g.fillText(r.folder, 44, 86);
  g.textAlign = 'right'; g.fillText(r.from, FW - 44, 86); g.textAlign = 'left';
  g.fillStyle = ink; type(g, 72, 650, true); let y = para(g, r.title, 42, 162, FW - 80, 68);
  y += 2; type(g, 29, 600); const n = wrap(g, r.take, FW - 136).length;
  g.fillStyle = '#FFE8DB'; g.beginPath(); g.roundRect(40, y - 30, FW - 80, n * 38 + 44, 18); g.fill();
  g.fillStyle = ink; y = para(g, r.take, 66, y + 18, FW - 136, 38) + 46;
  type(g, 34, 650); g.fillText(r.head, 44, y); y += 22;
  type(g, 28, 450);
  for (const it of r.items) { g.fillStyle = '#E8DCDF'; g.fillRect(44, y, FW - 88, 2); g.fillStyle = ink; y = para(g, it, 44, y + 42, FW - 88, 36) - 16; }
  g.fillStyle = '#C2430B'; type(g, 25, 600); g.fillText(r.tags.map(x => '#' + x).join('  '), 44, FH - 44);
  return c;
}
export { REELS };
