// The sample reel: a jar of overnight oats, drawn with Skia (CanvasKit).
// Every frame is a pure function of time, so the video scrubs both ways.
export const LENGTH = 20;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = t => t * t * (3 - 2 * t);
const span = (t, a, b) => clamp((t - a) / (b - a));
const rnd = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

const JL = 92, JR = 268, FLOOR = 530; // inside of the jar
const layer = (n, seed, y0, h, t0, t1) => Array.from({ length: n }, (_, i) => {
  const u = (i + rnd(seed + i)) / n;
  return { x: JL + 10 + rnd(seed + i * 3.3) * (JR - JL - 20), y: y0 - u * h - 3, born: t0 + u * (t1 - t0), a: rnd(seed + i * 7.7) * 6.28, s: 0.75 + rnd(seed + i * 1.9) * 0.5,
    mx: JL + 10 + rnd(seed + i * 5.1) * (JR - JL - 20), my: FLOOR - 6 - rnd(seed + i * 9.3) * 196 };
});
const OATS = layer(210, 3, FLOOR, 78, 1, 3.8), POWDER = layer(230, 400, FLOOR - 176, 20, 11, 12.8), CHIA = layer(150, 900, FLOOR - 196, 14, 13.5, 15.2);

const BACKDROP = `
uniform float2 size; uniform float t; uniform float night;
half4 main(float2 p) {
  float2 q = p / size;
  float w = sin(q.x * 3.1 + t * .25 + sin(q.y * 4.0 + t * .2)) * .5 + .5;
  half3 day = mix(half3(.953,.718,.745), half3(.99,.83,.82), half(smoothstep(.2, 1., w * (1. - q.y * .5))));
  half3 dusk = mix(half3(.10,.13,.27), half3(.23,.05,.11), half(q.y));
  half3 c = mix(day, dusk, half(night));
  float2 g = floor(p / float2(18., 18.)); float r = fract(sin(dot(g, float2(12.9, 78.2))) * 43758.5);
  float d = length(fract(p / 18.) - .5);
  c += half3(1., .9, .8) * half(night * step(.965, r) * step(q.y, .5) * smoothstep(.12, .0, d) * (.6 + .4 * sin(t * 2. + r * 40.)));
  return half4(c, 1);
}`;

export async function createJar(canvas) {
  if (!window.CanvasKitInit) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/canvaskit.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  const CK = await window.CanvasKitInit({ locateFile: f => 'vendor/' + f });
  const fit = () => { const d = Math.min(devicePixelRatio, 2), w = canvas.clientWidth; canvas.width = Math.round(w * d); canvas.height = Math.round(w * 16 / 9 * d); };
  fit();
  let surface = CK.MakeWebGLCanvasSurface(canvas) || CK.MakeSWCanvasSurface(canvas);
  if (!surface) throw new Error('no surface');
  const effect = CK.RuntimeEffect.Make(BACKDROP);
  const col = (h, a = 1) => CK.Color(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a);
  const fill = (h, a = 1) => { const p = new CK.Paint(); p.setAntiAlias(true); p.setColor(col(h, a)); return p; };
  const stroke = (h, w, a = 1) => { const p = fill(h, a); p.setStyle(CK.PaintStyle.Stroke); p.setStrokeWidth(w); p.setStrokeCap(CK.StrokeCap.Round); p.setStrokeJoin(CK.StrokeJoin.Round); return p; };
  const rr = (l, t, r, b, x) => CK.RRectXY(CK.LTRBRect(l, t, r, b), x, x);
  const P = {
    oat: fill('#E8C08F'), oat2: fill('#D9A56B'), oatline: stroke('#B97F48', 1), oatbed: fill('#DDAF78'), milk: fill('#FFFDF8', .82), stream: fill('#FFFDF8'), yog: fill('#FFFFFF'), powder: fill('#F2D9A8'), chia: fill('#3B2B2E'),
    mixed: fill('#F0DCC0'), glass: fill('#FFFFFF', .2), edge: stroke('#FFFFFF', 5, .85), shine: stroke('#FFFFFF', 7, .55), lid: fill('#FF6A2B'), lid2: fill('#D94E12'), spoon: stroke('#5A1226', 11), bowl: fill('#5A1226'), moon: fill('#FFE8C9'), table: fill('#5A1226', .28), swirl: stroke('#FFFFFF', 5, .5),
  };
  P.table.setMaskFilter(CK.MaskFilter.MakeBlur(CK.BlurStyle.Normal, 12, true));
  // Blur, then sharpen the alpha: falling dollops merge like real yogurt.
  const goo = new CK.Paint();
  goo.setImageFilter(CK.ImageFilter.MakeColorFilter(CK.ColorFilter.MakeMatrix([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 22, -9]), CK.ImageFilter.MakeBlur(7, 7, CK.TileMode.Decal, null)));
  const jar = rr(JL - 6, 268, JR + 6, FLOOR + 8, 38), inside = rr(JL, 262, JR, FLOOR + 2, 32);
  const bg = new CK.Paint();

  function grains(c, list, t, stir, draw) {
    for (const g of list) {
      if (t < g.born) continue;
      const f = clamp((t - g.born) / 0.42); let x = g.x, y = g.y;
      if (f < 1) { y = 40 + (g.y - 40) * f * f; x += Math.sin(g.a + f * 5) * 5 * (1 - f); }
      if (stir > 0) { const s = ease(stir), sw = Math.sin(stir * 3.14); x = x + (g.mx - x) * s + Math.sin(t * 7 + g.y * .05) * 16 * sw; y = y + (g.my - y) * s + Math.cos(t * 7 + g.x * .05) * 8 * sw; x = clamp(x, JL + 6, JR - 6); }
      draw(c, x, y, g);
    }
  }
  const oat = (c, x, y, g) => { c.save(); c.translate(x, y); c.rotate(g.a * 57.3, 0, 0); c.drawOval(CK.LTRBRect(-6.5 * g.s, -4 * g.s, 6.5 * g.s, 4 * g.s), g.s > 1 ? P.oat : P.oat2); c.drawLine(-4 * g.s, 0, 4 * g.s, 0, P.oatline); c.restore(); };

  function render(t) {
    if (Math.abs(canvas.width - Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2))) > 1 && canvas.clientWidth) { fit(); surface.delete(); surface = CK.MakeWebGLCanvasSurface(canvas) || CK.MakeSWCanvasSurface(canvas); }
    const c = surface.getCanvas(), night = ease(span(t, 18, 19.3)), stir = span(t, 16, 17.7);
    c.save(); c.scale(canvas.width / 360, canvas.width / 360);
    const sh = effect.makeShader([360, 640, t, night]); bg.setShader(sh); c.drawPaint(bg); sh.delete();
    if (night > 0) { P.moon.setAlphaf(night); c.drawCircle(282, 118 + (1 - night) * 50, 26, P.moon); }
    const push = 1 + 0.05 * ease(span(t, 0, 20)); c.translate(180, 420); c.scale(push, push); c.translate(-180, -420);
    c.drawOval(CK.LTRBRect(64, FLOOR - 4, 296, FLOOR + 32), P.table);
    c.drawRRect(jar, P.glass);

    c.save(); c.clipRRect(inside, CK.ClipOp.Intersect, true);
    const oats = span(t, 1, 3.8) * 78, milk = ease(span(t, 4.6, 7.4)), my = FLOOR - oats * .1 - milk * 122;
    if (oats > 2) c.drawRect(CK.LTRBRect(JL, FLOOR - oats * .92, JR, FLOOR + 4), P.oatbed);
    if (milk > 0) {
      const amp = 5 * Math.sin(milk * 3.14) + .6, b = new CK.PathBuilder(); b.moveTo(JL, my + Math.sin(t * 6) * amp);
      for (let x = JL; x <= JR; x += 8) b.lineTo(x, my + Math.sin(x * .06 + t * 6) * amp);
      b.lineTo(JR, FLOOR + 4); b.lineTo(JL, FLOOR + 4); b.close(); const path = b.detachAndDelete(); P.milk.setAlphaf(.78); c.drawPath(path, P.milk); path.delete();
    }
    if (stir > 0) { P.mixed.setAlphaf(ease(clamp(stir * 2.2))); c.drawRect(CK.LTRBRect(JL, FLOOR - 206, JR, FLOOR + 4), P.mixed); }
    grains(c, OATS, t, stir, oat);
    // Yogurt
    const yo = span(t, 8, 10.4);
    if (yo > 0 && stir < 1) {
      goo.setAlphaf(1 - ease(clamp(stir * 1.5))); c.saveLayer(goo);
      c.drawRect(CK.LTRBRect(JL - 20, FLOOR - 122 - 56 * ease(span(t, 8.5, 10.6)), JR + 20, FLOOR - 120), P.yog);
      [[130, 0], [214, .24], [168, .48], [236, .66]].forEach(([x, d], i) => { const f = clamp((yo - d) / .3); if (f > 0) c.drawCircle(x, 60 + f * f * 318 - i * 4, 27 - Math.max(0, f - .8) * 30, P.yog); });
      c.restore();
    }
    grains(c, POWDER, t, stir, (k, x, y, g) => k.drawCircle(x, y, 3.4 * g.s, P.powder));
    grains(c, CHIA, t, stir, (k, x, y, g) => k.drawCircle(x, y, 2.3 * g.s, P.chia));
    if (stir > 0 && stir < 1) for (let i = 0; i < 4; i++) { const y = 360 + i * 40, x = 180 + Math.sin(t * 7 + i) * 40; c.drawArc(CK.LTRBRect(x - 40, y - 12, x + 40, y + 12), t * 300 + i * 90, 170, false, P.swirl); }
    c.restore();

    if (milk > 0 && milk < 1) { const wob = Math.sin(t * 14) * 1.6; c.drawRect(CK.LTRBRect(174 + wob, -10, 186 + wob, my + 4), P.stream); }
    if (stir > 0 && stir < 1) { const x = 180 + Math.sin(t * 7) * 44, up = (1 - Math.sin(stir * 3.14)) * 260; c.save(); c.translate(0, -up); c.drawLine(x + 34, 110, x, 440, P.spoon); c.drawOval(CK.LTRBRect(x - 17, 420, x + 17, 474), P.bowl); c.restore(); }
    c.drawRRect(jar, P.edge); c.drawLine(JL + 12, 318, JL + 12, 446, P.shine);
    const lid = span(t, 17.9, 18.6);
    if (lid > 0) { const y = 238 - (1 - lid * lid) * 270; c.drawRRect(rr(JL + 2, y + 6, JR - 2, y + 36, 8), P.lid2); c.drawRRect(rr(JL + 2, y, JR - 2, y + 28, 8), P.lid); }
    c.restore(); surface.flush();
  }
  return { render };
}
