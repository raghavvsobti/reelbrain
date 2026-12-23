import {
  AmbientLight, BufferAttribute, CanvasTexture, DirectionalLight, ExtrudeGeometry, Fog, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, PMREMGenerator, Quaternion, Raycaster, Scene, Shape, ShapeGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { REELS, back, front } from './art.js';

const W = 1.35, H = 2.4, D = 0.07, R = 5, N = REELS.length, STEP = (Math.PI * 2) / N;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

/** The wheel of reels. scroll() feeds page progress 0..1, flip(i) opens one reel. */
export function createWheel(host, { onChange }) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.75 : 2));
  host.append(renderer.domElement);
  const scene = new Scene(); scene.fog = new Fog(0x3a0d1b, 13, 26);
  const pm = new PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  const cam = new PerspectiveCamera(30, 1, 0.1, 60); cam.position.z = 17;
  const amb = new AmbientLight(0xffffff, 0.6); scene.add(amb);
  const key = new DirectionalLight(0xffe2cf, 1.3); key.position.set(4, 7, 12); scene.add(key);

  // One rounded 9:16 slab, shared by every reel.
  const s = new Shape(), r = 0.13, w = W / 2, h = H / 2;
  s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  const face = new ShapeGeometry(s, 10), p = face.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / W + 0.5; uv[i * 2 + 1] = p.getY(i) / H + 0.5; }
  face.setAttribute('uv', new BufferAttribute(uv, 2));
  const body = new ExtrudeGeometry(s, { depth: D, bevelEnabled: false, curveSegments: 10 }); body.translate(0, 0, -D / 2);

  const wheel = new Group(), rig = new Group(); rig.add(wheel); scene.add(rig);
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const skin = c => {
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = aniso;
    return new MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.62, color: 0x8c8c8c, roughness: 0.32, metalness: 0, envMapIntensity: 0.5 });
  };
  const hi = innerWidth < 700 ? 1 : 1.25;
  const tiles = REELS.map((reel, i) => {
    const g = new Group(), a = i * STEP;
    const f = new Mesh(face, skin(front(reel, 1))); f.position.z = D / 2 + 0.002;
    const b = new Mesh(face, skin(back(reel, hi))); b.position.z = -D / 2 - 0.002; b.rotation.y = Math.PI;
    g.add(new Mesh(body, new MeshStandardMaterial({ color: reel.bg, roughness: 0.25, metalness: 0.35 })), f, b);
    const slot = new Group(); slot.position.set(0, Math.sin(a) * R, Math.cos(a) * R); slot.rotation.x = -a;
    wheel.add(slot); g.userData.i = i; g.userData.slot = slot; scene.add(g); return g;
  });
  const metal = new MeshStandardMaterial({ color: 0xff8a4d, roughness: 0.28, metalness: 0.9 });
  for (const x of [-W / 2 - 0.16, W / 2 + 0.16]) { const ring = new Mesh(new TorusGeometry(R, 0.022, 10, 160), metal); ring.rotation.y = Math.PI / 2; ring.position.x = x; wheel.add(ring); }

  let wide = true, vw = 1, vh = 1, theta = 0.3, vel = 0, scrollP = 0, manual = 0, open = 0, pick = 0, next = -1, tilt = [0, 0], tiltTo = [0, 0], raf = 0, last = 0, live = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pos = new Vector3(), quat = new Quaternion(), to = new Vector3(), qTo = new Quaternion(), Y = new Vector3(0, 1, 0);

  function size() {
    vw = host.clientWidth; vh = host.clientHeight; wide = vw / vh > 0.95;
    renderer.setSize(vw, vh, false); cam.aspect = vw / vh; cam.updateProjectionMatrix(); if (!raf) draw(0);
  }
  const front0 = () => Math.min(1, clamp((scrollP - 0.22) / 0.42));
  function target() { return next >= 0 ? 0 : Math.max(ease(front0()), manual); }

  function draw(dt) {
    const k = c => (dt ? 1 - Math.exp(-dt * c) : 1);
    const want = target(); open += (want - open) * k(next >= 0 ? 9 : 5.5);
    if (next >= 0 && open < 0.04) { pick = next; next = -1; onChange(pick, true); }
    // Spin like a thumb scroll. Once a reel is wanted, turn it to the front.
    const hold = want > 0.01 || next >= 0;
    if (hold) { const a = (next >= 0 ? next : pick) * STEP; let d = (a - theta) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; theta += d * k(4); vel = 0; }
    else { theta += ((still ? 0 : -0.14) + vel) * dt; vel *= Math.exp(-dt * 2.2); }
    tilt[0] += (tiltTo[0] - tilt[0]) * k(4); tilt[1] += (tiltTo[1] - tilt[1]) * k(4);

    const o = ease(clamp(open)), halfW = Math.tan(Math.PI / 12) * cam.position.z * cam.aspect;
    rig.position.set(wide ? mix(halfW * 0.5, halfW * 0.6, o) : mix(2.35, 1.6, o), wide ? -0.2 : mix(1.5, 2.2, o), mix(wide ? 1.6 : -0.6, wide ? -7 : -5, o));
    rig.rotation.set(0.04 + tilt[1] * 0.05, -0.56 + tilt[0] * 0.09, wide ? 0.13 : 0.1);
    wheel.rotation.x = theta; scene.updateMatrixWorld();

    key.intensity = mix(1.3, 0.12, o); amb.intensity = mix(0.6, 0.3, o);
    tiles.forEach((g, i) => {
      g.userData.slot.getWorldPosition(pos); g.userData.slot.getWorldQuaternion(quat);
      if (i === pick && o > 0.0005) {
        // Lift off, travel to the reader, turn over.
        const lift = clamp(o / 0.6), turn = ease(clamp((o - 0.35) / 0.65));
        const hw = Math.tan(Math.PI / 12) * (cam.position.z - (wide ? 10.9 : 7.6));
        to.set(wide ? hw * cam.aspect * 0.46 : 0, wide ? -0.06 : hw * 0.31, wide ? 10.9 : 7.6);
        pos.lerp(to, ease(lift)); pos.z += Math.sin(lift * Math.PI) * 0.9;
        qTo.setFromAxisAngle(Y, -0.12 * (1 - turn) + turn * (Math.PI + (wide ? -0.16 : 0)) + tilt[0] * 0.12);
        quat.slerp(new Quaternion().setFromAxisAngle(Y, -0.12), clamp(lift * 1.4)); quat.slerp(qTo, turn);
      }
      // Flat, even light on the open note, so it reads like paper.
      const lit = i === pick ? o : 0;
      for (const f of g.children) if (f.material.map) { f.material.emissiveIntensity = mix(0.72, 0.98, lit); f.material.color.setScalar(mix(0.26, 0.015, lit)); f.material.envMapIntensity = mix(0.22, 0, lit); f.material.roughness = mix(0.42, 1, lit); }
      g.position.copy(pos); g.quaternion.copy(quat);
    });
    renderer.render(scene, cam);
  }
  function loop(t) { raf = live ? requestAnimationFrame(loop) : 0; const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; draw(dt); }
  function play(on) { live = on; if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }

  const ray = new Raycaster(), m = new Vector2();
  function hit(e) {
    const b = host.getBoundingClientRect(); m.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(m, cam); const x = ray.intersectObjects(tiles, true)[0]; let g = x && x.object; while (g && g.userData.i === undefined) g = g.parent; return g ? g.userData.i : -1;
  }
  function flip(i) {
    const showing = target() > 0.5 || open > 0.5;
    if (showing && i === pick) { if (manual) { manual = 0; onChange(pick, front0() > 0.5); } return; }
    if (front0() < 0.5) manual = 1;
    if (open > 0.04) next = i; else { pick = i; onChange(i, true); }
  }
  let down = null;
  host.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, ly: e.clientY, moved: false }; });
  addEventListener('pointermove', e => {
    tiltTo = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1];
    if (!down) { if (live && e.pointerType === 'mouse' && host.contains(e.target)) host.style.cursor = hit(e) >= 0 ? 'pointer' : ''; return; }
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) down.moved = true;
    if (e.pointerType === 'mouse' && down.moved && !target()) { theta += (e.clientY - down.ly) * 0.006; vel = clamp((e.clientY - down.ly) * 0.25, -5, 5); }
    down.ly = e.clientY;
  }, { passive: true });
  addEventListener('pointerup', e => { if (down && !down.moved && host.contains(e.target)) { const i = hit(e); if (i >= 0) flip(i); else if (manual) { manual = 0; onChange(pick, false); } } down = null; });
  addEventListener('pointercancel', () => { down = null; });
  new ResizeObserver(size).observe(host); size();
  // Upload every texture now, so the first spin never stutters.
  tiles.forEach(g => g.children.forEach(c => c.material.map && renderer.initTexture(c.material.map)));
  return {
    play, flip, get pick() { return next >= 0 ? next : pick; },
    scroll(pr, dy) { scrollP = pr; if (pr > 0.02 && front0() === 0) vel = clamp(vel - dy * 0.004, -4, 4); if (front0() > 0) manual = 0; },
    test(pr, i = 0) { scrollP = pr; pick = i; theta = target() > 0.01 ? i * STEP : 0.3; for (let n = 0; n < 60; n++) open += (target() - open) * 0.3; draw(0); },
  };
}
