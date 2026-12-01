// Pranshu's character, made of jelly and with a face that reacts. The picture is drawn on a finely divided
// three.js plane. Grab a spot and the vertices around it follow your pointer with a soft falloff; let go and
// each vertex springs back with a wobble. On top of that, a handful of "face shapes" (offset fields) are
// blended in and out: a scowl that grows with his anger, and short expressions for every interaction
// (surprise, wince, smile, blink), plus eyes that follow your cursor.
import * as THREE from 'three';

// Parts of the face, in the image's own coordinates (0..1, top-left origin), each with its own grab size and
// the face he pulls when you grab it.
const REGIONS = [
  { id: 'nose', u: 0.69, v: 0.53, r: 0.06, s: 0.07, face: 'wince' },
  { id: 'moustache', u: 0.67, v: 0.605, r: 0.07, s: 0.08, face: 'surprise' },
  { id: 'eye', u: 0.53, v: 0.43, r: 0.07, s: 0.07, face: 'squintL' },
  { id: 'eye', u: 0.79, v: 0.44, r: 0.06, s: 0.07, face: 'squintR' },
  { id: 'brow', u: 0.54, v: 0.36, r: 0.05, s: 0.07, face: 'surprise' },
  { id: 'brow', u: 0.81, v: 0.36, r: 0.05, s: 0.07, face: 'surprise' },
  { id: 'cheek', u: 0.5, v: 0.55, r: 0.08, s: 0.1, face: 'squintL' },
  { id: 'cheek', u: 0.85, v: 0.55, r: 0.06, s: 0.09, face: 'squintR' },
  { id: 'ear', u: 0.28, v: 0.47, r: 0.08, s: 0.09, face: 'wince' },
  { id: 'chin', u: 0.66, v: 0.7, r: 0.09, s: 0.1, face: 'surprise' },
  { id: 'hair', u: 0.55, v: 0.15, r: 0.3, s: 0.16, face: 'surprise' },
  { id: 'shirt', u: 0.5, v: 0.92, r: 0.5, s: 0.14, face: 'surprise' },
];
const region = (u, v) => REGIONS.find((p) => Math.hypot(u - p.u, (v - p.v) * 1.1) < p.r)
  || (v < 0.3 ? REGIONS[10] : v > 0.76 ? REGIONS[11] : { id: 'face', s: 0.11, face: 'wince' });

// Landmarks of this picture
const EYE_L = [0.53, 0.43], EYE_R = [0.79, 0.44];
const ASPECT = 990 / 773; // picture height / width

// Face shapes. Each entry moves the vertices near (u, v): dx/dy are fractions of the picture's width
// (+dy is down); sy squashes (+) or stretches (-) the area vertically around v, which closes or opens an eye.
const SHAPES = {
  // anger: inner brows down hard and together, outer brows up, eyes narrowed, nostrils flared, deep frown
  scowl: [
    { u: 0.64, v: 0.365, s: 0.05, dx: 0.024, dy: 0.05 },
    { u: 0.755, v: 0.365, s: 0.045, dx: -0.02, dy: 0.046 },
    { u: 0.45, v: 0.355, s: 0.045, dy: -0.018 },
    { u: 0.88, v: 0.35, s: 0.04, dy: -0.015 },
    { u: EYE_L[0], v: EYE_L[1], s: 0.034, sy: 0.42 }, // narrowed, glaring eyes
    { u: EYE_R[0], v: EYE_R[1], s: 0.03, sy: 0.42 },
    { u: 0.635, v: 0.545, s: 0.025, dx: -0.01 },      // nostrils flare
    { u: 0.745, v: 0.545, s: 0.022, dx: 0.01 },
    { u: 0.57, v: 0.63, s: 0.035, dx: -0.004, dy: 0.034 }, // deep frown
    { u: 0.77, v: 0.63, s: 0.035, dx: 0.004, dy: 0.034 },
    { u: 0.665, v: 0.61, s: 0.03, dy: -0.008 },       // upper lip tightens
  ],
  // surprise: brows shoot up, eyes open wide, jaw drops a touch
  surprise: [
    { u: 0.54, v: 0.36, s: 0.06, dy: -0.042 },
    { u: 0.81, v: 0.36, s: 0.05, dy: -0.038 },
    { u: EYE_L[0], v: EYE_L[1], s: 0.035, sy: -0.45 },
    { u: EYE_R[0], v: EYE_R[1], s: 0.03, sy: -0.45 },
    { u: 0.665, v: 0.645, s: 0.03, dy: 0.012 },
    { u: 0.66, v: 0.71, s: 0.07, dy: 0.012 },
  ],
  // wince: both eyes screw shut, brows knit, mouth stretches into a grimace
  wince: [
    { u: EYE_L[0], v: EYE_L[1], s: 0.035, sy: 0.86 },
    { u: EYE_R[0], v: EYE_R[1], s: 0.03, sy: 0.86 },
    { u: 0.64, v: 0.365, s: 0.04, dx: 0.008, dy: 0.016 },
    { u: 0.755, v: 0.365, s: 0.035, dx: -0.007, dy: 0.015 },
    { u: 0.57, v: 0.625, s: 0.03, dx: -0.014, dy: -0.004 },
    { u: 0.77, v: 0.625, s: 0.03, dx: 0.012, dy: -0.004 },
  ],
  // one-eyed wince, for a cheek or an eye on that side
  squintL: [
    { u: EYE_L[0], v: EYE_L[1], s: 0.035, sy: 0.88 },
    { u: 0.54, v: 0.36, s: 0.05, dy: 0.014 },
    { u: 0.57, v: 0.625, s: 0.03, dx: -0.01, dy: -0.008 },
  ],
  squintR: [
    { u: EYE_R[0], v: EYE_R[1], s: 0.03, sy: 0.88 },
    { u: 0.81, v: 0.36, s: 0.045, dy: 0.013 },
    { u: 0.77, v: 0.625, s: 0.03, dx: 0.01, dy: -0.008 },
  ],
  // smile: mouth corners up and out, cheeks lift, eyes narrow a little
  smile: [
    { u: 0.57, v: 0.625, s: 0.03, dx: -0.01, dy: -0.022 },
    { u: 0.77, v: 0.625, s: 0.03, dx: 0.01, dy: -0.022 },
    { u: 0.52, v: 0.53, s: 0.05, dy: -0.008 },
    { u: 0.82, v: 0.53, s: 0.04, dy: -0.007 },
    { u: EYE_L[0], v: EYE_L[1] + 0.01, s: 0.035, sy: 0.22 },
    { u: EYE_R[0], v: EYE_R[1] + 0.01, s: 0.03, sy: 0.22 },
  ],
  blink: [
    { u: EYE_L[0], v: EYE_L[1], s: 0.034, sy: 0.92 },
    { u: EYE_R[0], v: EYE_R[1], s: 0.03, sy: 0.92 },
  ],
  // eyes shift as a unit; scaled by where the cursor is (x and y separately)
  lookX: [{ u: EYE_L[0], v: EYE_L[1], s: 0.024, dx: 0.009 }, { u: EYE_R[0], v: EYE_R[1], s: 0.021, dx: 0.008 }],
  lookY: [{ u: EYE_L[0], v: EYE_L[1], s: 0.024, dy: 0.006 }, { u: EYE_R[0], v: EYE_R[1], s: 0.021, dy: 0.005 }],
};

const SEG_X = 66, SEG_Y = 84; // dense enough that an eye (about 30px tall) has ~5 rows to squash
const PAD = 0.3;          // the canvas reaches this far past the picture, so stretched parts aren't clipped
const K = 260, DAMP = 11; // spring stiffness and damping (under-damped, so it wobbles)

export function createPuller({ box, img, canvas, hit, onPull, onRelease, onPoke, onAnger }) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); }
  catch { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  const geo = new THREE.PlaneGeometry(1, 1, SEG_X, SEG_Y);
  const pos = geo.attributes.position;
  const n = pos.count;
  const uv0 = new Float32Array(n * 2); // each vertex's place in the picture
  for (let i = 0; i < n; i++) { uv0[i * 2] = pos.getX(i) + 0.5; uv0[i * 2 + 1] = 0.5 - pos.getY(i); }
  const d = new Float32Array(n * 2), vel = new Float32Array(n * 2), w = new Float32Array(n);

  // bake every face shape into a per-vertex offset field (fractions of the width)
  const field = {};
  for (const [name, parts] of Object.entries(SHAPES)) {
    const f = field[name] = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) for (const p of parts) {
      const du = uv0[i * 2] - p.u, dvRaw = uv0[i * 2 + 1] - p.v, dv = dvRaw * ASPECT;
      const k = Math.exp(-(du * du + dv * dv) / (2 * p.s * p.s));
      f[i * 2] += (p.dx || 0) * k;
      f[i * 2 + 1] += ((p.dy || 0) - (p.sy || 0) * dvRaw * ASPECT) * k;
    }
  }
  const NAMES = Object.keys(SHAPES);
  const cur = Object.fromEntries(NAMES.map((k) => [k, 0]));    // shown weight of each shape
  const goal = Object.fromEntries(NAMES.map((k) => [k, 0]));   // where it's heading
  const until = Object.fromEntries(NAMES.map((k) => [k, 0]));  // when a short expression lets go
  let angerBase = 0, stretch = 0;

  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);

  // alpha mask: only the painted part of the picture can be grabbed
  let mask = null;
  const tex = new THREE.TextureLoader().load(img.currentSrc || img.src, (t) => {
    const c = document.createElement('canvas'); c.width = 87; c.height = 99;
    const g = c.getContext('2d'); g.drawImage(t.image, 0, 0, 87, 99);
    mask = g.getImageData(0, 0, 87, 99).data;
    img.style.visibility = 'hidden';
    resize(); kick();
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  mat.map = tex;

  let bw = 1, bh = 1;
  function resize() {
    bw = box.clientWidth; bh = box.clientHeight;
    const cw = bw * (1 + PAD * 2), ch = bh * (1 + PAD * 2);
    renderer.setSize(cw, ch, false);
    Object.assign(camera, { left: -cw / 2, right: cw / 2, top: ch / 2, bottom: -ch / 2 });
    camera.updateProjectionMatrix();
    kick();
  }
  const ro = new ResizeObserver(resize); ro.observe(box);

  /** play an expression: ease to `amount`, hold for `ms`, ease back */
  function express(name, amount = 1, ms = 900) {
    if (!(name in goal)) return;
    goal[name] = amount; until[name] = performance.now() + ms; kick();
  }

  // grabbing
  let grab = null; // { x0, y0, px, py, part, moved } in px relative to the picture's centre
  const local = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  const solid = (u, v) => !mask || mask[(Math.min(98, Math.max(0, Math.floor(v * 99))) * 87 + Math.min(86, Math.max(0, Math.floor(u * 87)))) * 4 + 3] >= 40;
  function down(e) {
    const [x, y] = local(e), u = x / bw + 0.5, v = y / bh + 0.5;
    if (!solid(u, v)) return; // empty space around him
    e.preventDefault();
    try { hit.setPointerCapture(e.pointerId); } catch { /* synthetic or already-released pointer */ }
    const part = region(u, v), sig = part.s * bw;
    for (let i = 0; i < n; i++) {
      const dx = (uv0[i * 2] - u) * bw, dy = (uv0[i * 2 + 1] - v) * bh;
      w[i] = Math.exp(-(dx * dx + dy * dy) / (2 * sig * sig));
    }
    grab = { x0: x, y0: y, px: 0, py: 0, part, moved: false };
    hit.classList.add('is-grabbing');
    express(part.face, 1, 60 * 60 * 1000); // held for as long as you hold on
    kick();
  }
  function move(e) {
    if (!grab) return;
    const [x, y] = local(e);
    let px = x - grab.x0, py = y - grab.y0;
    if (!grab.moved && Math.hypot(px, py) > 6) { grab.moved = true; onPull?.(grab.part.id); }
    // rubbery limit: easy at first, harder the further you pull
    const len = Math.hypot(px, py), max = bw * 0.3;
    if (len > 0) { const k = (max * (1 - Math.exp(-len / max))) / len; px *= k; py *= k; }
    grab.px = px; grab.py = py;
    stretch = Math.min(1, Math.hypot(px, py) / max);
    kick();
  }
  function up() {
    if (!grab) return;
    const { part, moved } = grab;
    grab = null; stretch = 0;
    hit.classList.remove('is-grabbing');
    until[part.face] = 0; // let the held expression go
    if (moved) { onRelease?.(part.id); }
    else { express('wince', 0.9, 260); onPoke?.(part.id); } // a tap without a drag is a poke
    kick();
  }
  hit.addEventListener('pointerdown', down);
  hit.addEventListener('pointermove', move);
  hit.addEventListener('pointerup', up);
  hit.addEventListener('pointercancel', up);
  hit.addEventListener('lostpointercapture', up);

  // eyes follow the cursor anywhere on the page; he blinks now and then
  let lookX = 0, lookY = 0;
  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = box.getBoundingClientRect();
    const ex = r.left + r.width * 0.66, ey = r.top + r.height * 0.44;
    lookX = Math.max(-1, Math.min(1, (e.clientX - ex) / (innerWidth * 0.35)));
    lookY = Math.max(-1, Math.min(1, (e.clientY - ey) / (innerHeight * 0.4)));
    if (visible) kick();
  };
  addEventListener('pointermove', onMove, { passive: true });
  let nextBlink = performance.now() + 2500;

  // only animate while he's on screen
  let visible = false;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(box);

  // springs, then draw
  let raf = 0, last = 0;
  function step(dt) {
    let energy = 0;
    for (let i = 0; i < n; i++) {
      const tx = grab ? grab.px * w[i] : 0, ty = grab ? grab.py * w[i] : 0;
      for (let a = 0; a < 2; a++) {
        const j = i * 2 + a, t = a ? ty : tx;
        vel[j] += (K * (t - d[j]) - DAMP * vel[j]) * dt;
        d[j] += vel[j] * dt;
        energy += Math.abs(vel[j]) + Math.abs(t - d[j]);
      }
    }
    return energy;
  }
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016); last = now;
    let e = 0;
    for (let s = 0; s < 2; s++) e = step(dt / 2);

    // what the face is heading toward
    goal.scowl = Math.min(1, angerBase + stretch * 0.8 * (0.5 + angerBase));
    goal.lookX = lookX; goal.lookY = lookY;
    if (now > nextBlink && !grab) { express('blink', 1, 90); nextBlink = now + 2200 + Math.random() * 3200; }
    let moving = false;
    for (const k of NAMES) {
      if (until[k] && now > until[k]) { goal[k] = 0; until[k] = 0; }
      const speed = k === 'blink' ? 28 : k.startsWith('look') ? 8 : goal[k] > cur[k] ? 12 : 5;
      cur[k] += (goal[k] - cur[k]) * Math.min(1, dt * speed);
      if (Math.abs(goal[k] - cur[k]) > 0.003) moving = true;
    }
    const anger = cur.scowl;
    // flush: skin goes red (dark hair and shirt barely change under a multiply)
    mat.color.setRGB(1, 1 - 0.55 * anger, 1 - 0.6 * anger);
    // shake when he's had enough
    const sh = grab && anger > 0.65 ? (anger - 0.65) / 0.35 * bw * 0.009 : 0;
    mesh.position.set((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, 0);

    for (let i = 0; i < n; i++) {
      let ox = 0, oy = 0;
      for (const k of NAMES) {
        const c = cur[k];
        if (c > -0.001 && c < 0.001) continue;
        ox += field[k][i * 2] * c; oy += field[k][i * 2 + 1] * c;
      }
      pos.setXY(i, (uv0[i * 2] - 0.5) * bw + d[i * 2] + ox * bw, (0.5 - uv0[i * 2 + 1]) * bh - d[i * 2 + 1] - oy * bw);
    }
    pos.needsUpdate = true;
    renderer.render(scene, camera);
    onAnger?.(anger);
    // keep going while anything moves; while visible, keep a slow pulse going for the blinks
    if (grab || moving || sh > 0 || e > 0.02 * n) raf = requestAnimationFrame(frame);
    else {
      d.fill(0); vel.fill(0); raf = 0;
      if (visible) idle = setTimeout(kick, Math.max(0, nextBlink - performance.now()));
    }
  }
  let idle = 0;
  function kick() { clearTimeout(idle); if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; img.style.visibility = ''; canvas.hidden = true; });

  return {
    /** how cross he is before you pull, 0..1 (from his patience) */
    setAnger(a) { angerBase = Math.max(0, Math.min(1, a)); kick(); },
    /** play a face: 'surprise' | 'wince' | 'squintL' | 'squintR' | 'smile' | 'blink' */
    express,
    destroy() {
      cancelAnimationFrame(raf); clearTimeout(idle); ro.disconnect(); io.disconnect();
      removeEventListener('pointermove', onMove);
      hit.removeEventListener('pointerdown', down); hit.removeEventListener('pointermove', move);
      hit.removeEventListener('pointerup', up); hit.removeEventListener('pointercancel', up); hit.removeEventListener('lostpointercapture', up);
      geo.dispose(); mat.dispose(); tex.dispose(); renderer.dispose();
      img.style.visibility = '';
    },
  };
}
