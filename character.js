// Pranshu's character, made of jelly: the picture is drawn on a finely divided three.js plane. Grab a spot and the
// vertices around it follow your pointer with a soft falloff; let go and each vertex springs back with a wobble.
import * as THREE from 'three';

// Parts of the face, in the image's own coordinates (0..1, top-left origin), each with its own grab size.
const REGIONS = [
  { id: 'nose', u: 0.6, v: 0.53, r: 0.06, s: 0.07 },
  { id: 'moustache', u: 0.6, v: 0.615, r: 0.07, s: 0.08 },
  { id: 'eye', u: 0.47, v: 0.44, r: 0.06, s: 0.07 },
  { id: 'eye', u: 0.69, v: 0.445, r: 0.06, s: 0.07 },
  { id: 'cheek', u: 0.41, v: 0.56, r: 0.08, s: 0.1 },
  { id: 'cheek', u: 0.76, v: 0.56, r: 0.07, s: 0.1 },
  { id: 'ear', u: 0.25, v: 0.48, r: 0.08, s: 0.09 },
  { id: 'chin', u: 0.58, v: 0.7, r: 0.09, s: 0.1 },
  { id: 'hand', u: 0.86, v: 0.72, r: 0.16, s: 0.12 },
  { id: 'hair', u: 0.5, v: 0.17, r: 0.3, s: 0.16 },
  { id: 'shirt', u: 0.5, v: 0.92, r: 0.5, s: 0.14 },
];
const region = (u, v) => REGIONS.find((p) => Math.hypot(u - p.u, (v - p.v) * 1.1) < p.r)
  || (v < 0.33 ? REGIONS[9] : v > 0.78 ? REGIONS[10] : { id: 'face', s: 0.11 });

const SEG_X = 44, SEG_Y = 50;
const PAD = 0.3;          // the canvas reaches this far past the picture, so stretched parts aren't clipped
const K = 260, DAMP = 11; // spring stiffness and damping (under-damped, so it wobbles)

export function createPuller({ box, img, canvas, hit, onPull, onRelease }) {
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
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  scene.add(new THREE.Mesh(geo, mat));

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

  // grabbing
  let grab = null; // { x0, y0, px, py } in px relative to the picture's centre
  const local = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  function down(e) {
    const [x, y] = local(e), u = x / bw + 0.5, v = y / bh + 0.5;
    if (mask) {
      const a = mask[(Math.min(98, Math.max(0, Math.floor(v * 99))) * 87 + Math.min(86, Math.max(0, Math.floor(u * 87)))) * 4 + 3];
      if (a < 40) return; // empty space around him
    }
    e.preventDefault();
    try { hit.setPointerCapture(e.pointerId); } catch { /* synthetic or already-released pointer */ }
    const part = region(u, v), sig = part.s * bw;
    for (let i = 0; i < n; i++) {
      const dx = (uv0[i * 2] - u) * bw, dy = (uv0[i * 2 + 1] - v) * bh;
      w[i] = Math.exp(-(dx * dx + dy * dy) / (2 * sig * sig));
    }
    grab = { x0: x, y0: y, px: 0, py: 0 };
    hit.classList.add('is-grabbing');
    onPull?.(part.id);
    kick();
  }
  function move(e) {
    if (!grab) return;
    const [x, y] = local(e);
    let px = x - grab.x0, py = y - grab.y0;
    // rubbery limit: easy at first, harder the further you pull
    const len = Math.hypot(px, py), max = bw * 0.3;
    if (len > 0) { const k = (max * (1 - Math.exp(-len / max))) / len; px *= k; py *= k; }
    grab.px = px; grab.py = py;
    kick();
  }
  function up() {
    if (!grab) return;
    grab = null;
    hit.classList.remove('is-grabbing');
    onRelease?.();
    kick();
  }
  hit.addEventListener('pointerdown', down);
  hit.addEventListener('pointermove', move);
  hit.addEventListener('pointerup', up);
  hit.addEventListener('pointercancel', up);
  hit.addEventListener('lostpointercapture', up);

  // springs, then draw; the loop only runs while something is moving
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
    for (let i = 0; i < n; i++) pos.setXY(i, (uv0[i * 2] - 0.5) * bw + d[i * 2], (0.5 - uv0[i * 2 + 1]) * bh - d[i * 2 + 1]);
    pos.needsUpdate = true;
    renderer.render(scene, camera);
    if (grab || e > 0.02 * n) raf = requestAnimationFrame(frame);
    else { d.fill(0); vel.fill(0); raf = 0; for (let i = 0; i < n; i++) pos.setXY(i, (uv0[i * 2] - 0.5) * bw, (0.5 - uv0[i * 2 + 1]) * bh); pos.needsUpdate = true; renderer.render(scene, camera); }
  }
  function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; img.style.visibility = ''; canvas.hidden = true; });

  return {
    destroy() {
      cancelAnimationFrame(raf); ro.disconnect();
      hit.removeEventListener('pointerdown', down); hit.removeEventListener('pointermove', move);
      hit.removeEventListener('pointerup', up); hit.removeEventListener('pointercancel', up); hit.removeEventListener('lostpointercapture', up);
      geo.dispose(); mat.dispose(); tex.dispose(); renderer.dispose();
      img.style.visibility = '';
    },
  };
}
