// Matériaux PBR et textures procédurales (dessinées sur canvas au chargement, aucune image externe)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SERIF = '"Playfair Display", Georgia, "Times New Roman", serif';
export const SANS = 'Manrope, "Segoe UI", Arial, sans-serif';

// ---------- hasard reproductible et bruit tuilable ----------
export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export function hash(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

function makeNoise(seed) {
  const R = rng(seed), N = 256, v = new Float32Array(N * N);
  for (let i = 0; i < v.length; i++) v[i] = R();
  return (x, y, p) => {
    p = Math.max(1, Math.min(256, Math.round(p)));
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % p) + p) % p, x1 = (x0 + 1) % p, y0 = ((yi % p) + p) % p, y1 = (y0 + 1) % p;
    const a = v[y0 * N + x0], b = v[y0 * N + x1], c = v[y1 * N + x0], d = v[y1 * N + x1];
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
}
const NZ = makeNoise(7), NZ2 = makeNoise(91);
// fbm tuilable : (u, v) dans [0,1[, période de base p cellules
export function fbm(u, v, p = 4, oct = 4, n = NZ) {
  let s = 0, a = .5, f = 1, t = 0;
  for (let o = 0; o < oct; o++) { s += a * n(u * p * f, v * p * f, p * f); t += a; a *= .5; f *= 2; }
  return s / t;
}

// ---------- outils canvas -> texture ----------
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
// Remplit un canvas pixel par pixel : fn(u, v, x, y) -> [r, g, b] (0..255) ou nombre (gris)
export function paint(w, h, fn) {
  const c = canvas(w, h), x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const r = fn(i / w, j / h, i, j), k = (j * w + i) * 4;
    if (typeof r === 'number') { d[k] = d[k + 1] = d[k + 2] = r; } else { d[k] = r[0]; d[k + 1] = r[1]; d[k + 2] = r[2]; }
    d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0); return c;
}
export function toTex(c, { srgb = true, rep = [1, 1], aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// Carte de normales à partir d'une carte de hauteur (canvas gris), bords bouclés
export function normalFrom(c, strength = 2) {
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data;
  const H = (i, j) => src[((((j + h) % h) * w) + ((i + w) % w)) * 4] / 255;
  const o = canvas(w, h), x = o.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (H(i + 1, j) - H(i - 1, j)) * strength, dy = (H(i, j + 1) - H(i, j - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), k = (j * w + i) * 4;
    d[k] = (-dx / l * .5 + .5) * 255; d[k + 1] = (dy / l * .5 + .5) * 255; d[k + 2] = (1 / l * .5 + .5) * 255; d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0); return toTex(o, { srgb: false });
}
const mix = (a, b, t) => a + (b - a) * t;
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;

// Les textes dessinés sur canvas sont redessinés quand les polices sont chargées
const redraws = [];
export function textTex(w, h, draw, opt) {
  const c = canvas(w, h), t = toTex(c, opt); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const run = () => { const x = c.getContext('2d'); x.clearRect(0, 0, w, h); draw(x, w, h); t.needsUpdate = true; };
  run(); redraws.push(run); return t;
}
if (typeof document !== 'undefined' && document.fonts) {
  Promise.all([document.fonts.load(`700 40px ${SERIF}`), document.fonts.load(`600 40px ${SANS}`), document.fonts.load(`italic 600 40px ${SERIF}`)])
    .then(() => redraws.forEach(f => f())).catch(() => {});
  document.fonts.addEventListener?.('loadingdone', () => redraws.forEach(f => f()));
}

// ---------- textures (créées une seule fois) ----------
const C = {};
const once = (k, f) => C[k] || (C[k] = f());

export const TX = {
  // Bois verni (noyer) : veinage le long de u
  wood: () => once('wood', () => {
    const hc = canvas(512, 512);
    const col = paint(512, 512, (u, v) => {
      const n = fbm(u, v * 1, 2, 3), g = fbm(u * 1, v, 16, 3, NZ2);
      const ring = Math.sin((v * 34 + n * 9 + fbm(u, v, 4, 2) * 3) * Math.PI) * .5 + .5;
      const t = sat(ring * .55 + g * .5 - .1);
      return mixc([38, 18, 9], [104, 56, 28], t * t);
    });
    const hx = hc.getContext('2d'); hx.drawImage(col, 0, 0);
    return { map: toTex(col), normal: normalFrom(hc, 1.2) };
  }),
  // Marbre (crème veiné ou vert sombre veiné de blanc)
  marble: (kind = 'cream') => once('marble' + kind, () => {
    const dark = kind === 'dark', base = dark ? [16, 30, 26] : [232, 224, 210], vein = dark ? [196, 204, 196] : [128, 116, 104];
    const c = paint(512, 512, (u, v) => {
      const t = fbm(u, v, 3, 5), w = Math.abs(Math.sin((u * 2 + v * 3 + t * 5.5) * Math.PI));
      const fine = Math.abs(Math.sin((u * 7 - v * 5 + fbm(u, v, 6, 4, NZ2) * 7) * Math.PI));
      const k = Math.pow(1 - w, 22) * .85 + Math.pow(1 - fine, 40) * .35, cloud = fbm(u, v, 5, 4, NZ2);
      return mixc(mixc(base, dark ? [8, 18, 15] : [214, 204, 188], cloud * .9), vein, sat(k));
    });
    return { map: toTex(c) };
  }),
  // Pierre de taille (façade) : blocs avec joints creux
  stone: () => once('stone', () => {
    const W = 512, H = 512, hc = canvas(W, H), hx = hc.getContext('2d');
    const col = paint(W, H, (u, v) => { const n = fbm(u, v, 8, 5); return mixc([178, 164, 140], [212, 198, 172], n); });
    const cx = col.getContext('2d'); hx.fillStyle = '#fff'; hx.fillRect(0, 0, W, H);
    const R = rng(3);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) {
      const x0 = (k * 256 + (r % 2) * 128) % W, y0 = r * 128;
      cx.fillStyle = `rgba(${R() < .5 ? '120,100,80' : '255,250,240'},${R() * .08})`; cx.fillRect(x0, y0, 256, 128); cx.fillRect(x0 - W, y0, 256, 128);
    }
    cx.strokeStyle = 'rgba(70,60,50,.32)'; hx.strokeStyle = '#333'; cx.lineWidth = hx.lineWidth = 5;
    for (let r = 0; r <= 4; r++) for (const x of [cx, hx]) { x.beginPath(); x.moveTo(0, r * 128); x.lineTo(W, r * 128); x.stroke(); }
    for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) { const xx = (k * 256 + (r % 2) * 128) % W; for (const x of [cx, hx]) { x.beginPath(); x.moveTo(xx, r * 128); x.lineTo(xx, r * 128 + 128); x.stroke(); } }
    hx.filter = 'blur(2px)'; hx.drawImage(hc, 0, 0); hx.filter = 'none';
    return { map: toTex(col), normal: normalFrom(hc, 3) };
  }),
  // Granit sombre (soubassements)
  granite: () => once('granite', () => ({ map: toTex(paint(256, 256, (u, v) => { const n = fbm(u, v, 32, 2), s = NZ2(u * 200, v * 200, 200); return mixc([26, 24, 26], [70, 66, 70], sat(n * .7 + (s > .82 ? .6 : 0))); })) })),
  // Moquette de casino : grand motif ornemental bordeaux / laiton / bleu canard
  carpet: () => once('carpet', () => {
    const S = 512, c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#360912'; x.fillRect(0, 0, S, S);
    // treillis diagonal
    x.strokeStyle = '#4e101a'; x.lineWidth = 10;
    for (let k = -S; k <= 2 * S; k += S / 2) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + S, S); x.stroke(); x.beginPath(); x.moveTo(k, S); x.lineTo(k + S, 0); x.stroke(); }
    x.strokeStyle = '#7a6032'; x.lineWidth = 3;
    for (let k = -S; k <= 2 * S; k += S / 2) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + S, S); x.stroke(); x.beginPath(); x.moveTo(k, S); x.lineTo(k + S, 0); x.stroke(); }
    const medallion = (cx, cy, R) => {
      x.save(); x.translate(cx, cy);
      x.fillStyle = '#0b2326'; x.beginPath(); x.arc(0, 0, R, 0, 7); x.fill();
      x.strokeStyle = '#8a6a30'; x.lineWidth = 4; x.stroke();
      for (let i = 0; i < 8; i++) {
        x.rotate(Math.PI / 4); x.fillStyle = i % 2 ? '#8a6a30' : '#5a1422';
        x.beginPath(); x.moveTo(0, R * .2); x.bezierCurveTo(R * .32, R * .45, R * .2, R * .8, 0, R * .92); x.bezierCurveTo(-R * .2, R * .8, -R * .32, R * .45, 0, R * .2); x.fill();
      }
      x.fillStyle = '#2a0710'; x.beginPath(); x.arc(0, 0, R * .26, 0, 7); x.fill();
      x.fillStyle = '#8a6a30'; x.beginPath(); x.arc(0, 0, R * .12, 0, 7); x.fill();
      x.restore();
    };
    const rosette = (cx, cy, R) => {
      x.save(); x.translate(cx, cy); x.fillStyle = '#7a6032';
      for (let i = 0; i < 4; i++) { x.rotate(Math.PI / 2); x.beginPath(); x.ellipse(0, R * .55, R * .22, R * .5, 0, 0, 7); x.fill(); }
      x.fillStyle = '#0b2326'; x.beginPath(); x.arc(0, 0, R * .3, 0, 7); x.fill(); x.restore();
    };
    for (const [cx, cy] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]]) medallion(cx, cy, 92);
    for (const [cx, cy] of [[S / 2, 0], [0, S / 2], [S, S / 2], [S / 2, S]]) rosette(cx, cy, 40);
    // petites volutes dans les losanges
    x.strokeStyle = '#6a5028'; x.lineWidth = 3;
    for (const [cx, cy] of [[S / 4, S / 4], [3 * S / 4, S / 4], [S / 4, 3 * S / 4], [3 * S / 4, 3 * S / 4]]) {
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; x.beginPath(); x.arc(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26, 14, a + Math.PI * .3, a + Math.PI * 1.7); x.stroke(); }
      x.fillStyle = '#6e1a2a'; x.beginPath(); x.arc(cx, cy, 9, 0, 7); x.fill();
    }
    // grain des fibres
    const img = x.getImageData(0, 0, S, S), d = img.data;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = (j * S + i) * 4, n = (NZ2(i * .5, j * .5, 256) - .5) * 26 + (fbm(i / S, j / S, 8, 2) - .5) * 20; d[k] += n; d[k + 1] += n * .8; d[k + 2] += n * .8; }
    x.putImageData(img, 0, 0);
    return { map: toTex(c) };
  }),
  // Tapis noir et or du salon VIP
  vipRug: () => once('vipRug', () => {
    const S = 256, c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#121014'; x.fillRect(0, 0, S, S);
    x.strokeStyle = '#a8843a'; x.lineWidth = 2;
    for (let k = 0; k < 4; k++) { const r = 20 + k * 26; x.beginPath(); x.moveTo(S / 2, S / 2 - r); x.lineTo(S / 2 + r, S / 2); x.lineTo(S / 2, S / 2 + r); x.lineTo(S / 2 - r, S / 2); x.closePath(); x.stroke(); }
    x.fillStyle = '#a8843a'; x.beginPath(); x.arc(S / 2, S / 2, 6, 0, 7); x.fill();
    for (const [a, b] of [[0, 0], [S, 0], [0, S], [S, S]]) { x.beginPath(); x.arc(a, b, 18, 0, 7); x.stroke(); }
    const img = x.getImageData(0, 0, S, S), d = img.data;
    for (let k = 0; k < d.length; k += 4) { const n = (Math.random() - .5) * 14; d[k] += n; d[k + 1] += n; d[k + 2] += n; }
    x.putImageData(img, 0, 0);
    return { map: toTex(c) };
  }),
  // Papier peint damassé (bordeaux ton sur ton)
  damask: () => once('damask', () => {
    const W = 256, H = 384, c = canvas(W, H), x = c.getContext('2d');
    x.fillStyle = '#4c1019'; x.fillRect(0, 0, W, H);
    const motif = (cx, cy, s) => {
      x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = '#5e1822';
      for (const m of [1, -1]) {
        x.save(); x.scale(m, 1); x.beginPath();
        x.moveTo(0, -90); x.bezierCurveTo(30, -70, 50, -40, 22, -10); x.bezierCurveTo(60, -20, 70, 20, 40, 30); x.bezierCurveTo(60, 50, 40, 80, 0, 90);
        x.lineTo(0, 60); x.bezierCurveTo(18, 50, 25, 35, 12, 25); x.bezierCurveTo(25, 10, 20, -15, 0, -20); x.closePath(); x.fill();
        x.beginPath(); x.ellipse(34, -48, 7, 16, .6, 0, 7); x.fill(); x.restore();
      }
      x.beginPath(); x.ellipse(0, 0, 9, 14, 0, 0, 7); x.fill(); x.restore();
    };
    motif(W / 2, H / 4, 1); motif(0, H * 3 / 4, 1); motif(W, H * 3 / 4, 1);
    x.strokeStyle = 'rgba(201,162,74,.16)'; x.lineWidth = 1; for (const xx of [W / 4, W * 3 / 4]) { x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx, H); x.stroke(); }
    return { map: toTex(c) };
  }),
  // Lambris : panneaux moulurés (carte de hauteur -> normales)
  panel: () => once('panel', () => {
    const S = 256, hc = canvas(S, S), x = hc.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
    const g = x.createLinearGradient(0, 0, 0, S);
    x.fillStyle = '#5a5a5a'; x.fillRect(18, 18, S - 36, S - 36);
    x.fillStyle = '#9a9a9a'; x.fillRect(30, 30, S - 60, S - 60);
    x.fillStyle = '#8a8a8a'; x.fillRect(38, 38, S - 76, S - 76);
    x.filter = 'blur(3px)'; x.drawImage(hc, 0, 0); x.filter = 'none'; void g;
    return { normal: normalFrom(hc, 4) };
  }),
  // Asphalte : granulat + carte de rugosité avec flaques
  asphalt: () => once('asphalt', () => {
    const map = paint(512, 512, (u, v, i, j) => {
      const n = fbm(u, v, 6, 4), g = NZ2(i * .5, j * .5, 256);
      const s = g > .9 ? 40 : g < .1 ? -14 : 0, b = 30 + n * 22 + s;
      return [b, b + 1, b + 4];
    });
    const rough = paint(256, 256, (u, v) => { const p = fbm(u, v, 3, 4, NZ2); return 255 * (p > .56 ? .12 : p > .5 ? .12 + (.56 - p) * 10 : .78 - fbm(u, v, 12, 2) * .2); });
    const hc = paint(256, 256, (u, v, i, j) => 128 + (NZ(i, j, 256) - .5) * 90);
    return { map: toTex(map), rough: toTex(rough, { srgb: false }), normal: normalFrom(hc, 1.5) };
  }),
  // Dalles de trottoir
  paving: () => once('paving', () => {
    const S = 512, n = 4, cs = S / n, R = rng(11), tone = [];
    for (let k = 0; k < n * n; k++) tone.push(R());
    const col = paint(S, S, (u, v, i, j) => {
      const ci = Math.floor(i / cs), cj = Math.floor(j / cs), t = tone[cj * n + ci], f = fbm(u, v, 16, 3);
      const b = 88 + t * 26 + (f - .5) * 30; return [b, b - 2, b - 5];
    });
    const hc = canvas(S, S), hx = hc.getContext('2d'); hx.fillStyle = '#fff'; hx.fillRect(0, 0, S, S);
    hx.strokeStyle = '#000'; hx.lineWidth = 6; for (let k = 0; k <= n; k++) { hx.beginPath(); hx.moveTo(k * cs, 0); hx.lineTo(k * cs, S); hx.moveTo(0, k * cs); hx.lineTo(S, k * cs); hx.stroke(); }
    hx.filter = 'blur(2px)'; hx.drawImage(hc, 0, 0); hx.filter = 'none';
    const cx = col.getContext('2d'); cx.globalCompositeOperation = 'multiply'; cx.globalAlpha = .55; cx.drawImage(hc, 0, 0);
    const rough = paint(128, 128, (u, v) => 255 * (.62 + fbm(u, v, 4, 3, NZ2) * .3 - (fbm(u, v, 2, 3) > .6 ? .35 : 0)));
    return { map: toTex(col), normal: normalFrom(hc, 3), rough: toTex(rough, { srgb: false }) };
  }),
  // Plafond à caissons
  coffer: () => once('coffer', () => {
    const S = 256, c = canvas(S, S), x = c.getContext('2d'), hc = canvas(S, S), h = hc.getContext('2d');
    x.fillStyle = '#24140e'; x.fillRect(0, 0, S, S); h.fillStyle = '#fff'; h.fillRect(0, 0, S, S);
    const tones = ['#3a2416', '#5a3c24', '#6e4e30', '#7e5c3a', '#8a6844'];
    for (let k = 0; k < 5; k++) { const m = 14 + k * 9; x.fillStyle = tones[k]; x.fillRect(m, m, S - 2 * m, S - 2 * m); h.fillStyle = `rgb(${200 - k * 38},${200 - k * 38},${200 - k * 38})`; h.fillRect(m, m, S - 2 * m, S - 2 * m); }
    x.strokeStyle = '#b8944a'; x.lineWidth = 3; x.strokeRect(14, 14, S - 28, S - 28); x.lineWidth = 2; x.strokeRect(50, 50, S - 100, S - 100);
    x.fillStyle = '#b8944a'; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.beginPath(); x.ellipse(S / 2 + Math.cos(a) * 18, S / 2 + Math.sin(a) * 18, 10, 4, a, 0, 7); x.fill(); }
    x.beginPath(); x.arc(S / 2, S / 2, 8, 0, 7); x.fill();
    h.filter = 'blur(2px)'; h.drawImage(hc, 0, 0);
    return { map: toTex(c), normal: normalFrom(hc, 3) };
  }),
  // Brique (immeubles de la rue)
  brick: () => once('brick', () => {
    const W = 256, H = 256, bh = 16, bw = 64, R = rng(5);
    const tones = []; for (let k = 0; k < 64; k++) tones.push(R());
    const col = paint(W, H, (u, v, i, j) => {
      const row = Math.floor(j / bh), off = row % 2 ? bw / 2 : 0, ci = Math.floor((i + off) / bw) % 4, t = tones[(row * 4 + ci) % 64];
      const mx = (i + off) % bw, my = j % bh, mortar = mx < 3 || my < 3;
      const f = fbm(u, v, 16, 3);
      return mortar ? [120 + f * 30, 112 + f * 30, 100 + f * 30] : mixc([96, 42, 32], [150, 74, 52], t * .7 + f * .4);
    });
    const hc = paint(W, H, (u, v, i, j) => { const row = Math.floor(j / bh), off = row % 2 ? bw / 2 : 0, mx = (i + off) % bw, my = j % bh; return (mx < 3 || my < 3) ? 40 : 200 + fbm(u, v, 16, 2) * 40; });
    return { map: toTex(col), normal: normalFrom(hc, 3) };
  }),
  // Velours (léger chatoiement)
  velvet: () => once('velvet', () => ({ map: toTex(paint(128, 128, (u, v) => { const n = fbm(u, v, 8, 3); const b = 170 + n * 85; return [b, b, b]; })) })),
  // Cuir capitonné
  leather: () => once('leather', () => {
    const hc = paint(256, 256, (u, v, i, j) => 128 + (NZ(i * .5, j * .5, 128) - .5) * 60 + (fbm(u, v, 8, 3) - .5) * 60);
    return { normal: normalFrom(hc, 1.5) };
  }),
};

// ---------- matériaux partagés ----------
const M = {};
const std = (k, o) => M[k] || (M[k] = new THREE.MeshStandardMaterial(o));
// wuv : taille de la tuile de texture en mètres (UV calculés en coordonnées monde lors de la fusion des décors)
const wuv = (m, s) => { m.userData.wuv = 1 / s; return m; };

export const MAT = {
  brass: () => std('brass', { color: 0xc9a24a, metalness: 1, roughness: .32 }),
  brassDark: () => std('brassDark', { color: 0x8c6e2c, metalness: 1, roughness: .45 }),
  gold: () => std('gold', { color: 0xd8b25a, metalness: 1, roughness: .2 }),
  chrome: () => std('chrome', { color: 0xd8dde2, metalness: 1, roughness: .12 }),
  iron: () => std('iron', { color: 0x15161a, metalness: .7, roughness: .5 }),
  black: () => std('black', { color: 0x0c0b0d, metalness: 0, roughness: .5 }),
  lacquer: () => std('lacquer', { color: 0x0b0a0c, metalness: 0, roughness: .18 }),
  wood: () => M.wood || (M.wood = wuv(new THREE.MeshStandardMaterial({ map: TX.wood().map, normalMap: TX.wood().normal, normalScale: new THREE.Vector2(.4, .4), roughness: .38, color: 0xffffff }), 1.6)),
  woodDark: () => M.woodDark || (M.woodDark = wuv(new THREE.MeshStandardMaterial({ map: TX.wood().map, color: 0x7a6a62, roughness: .35 }), 1.6)),
  panel: () => M.panel || (M.panel = wuv(new THREE.MeshStandardMaterial({ map: TX.wood().map, color: 0x9a8070, normalMap: TX.panel().normal, normalScale: new THREE.Vector2(.8, .8), roughness: .4 }), 1.1)),
  marble: () => M.marble || (M.marble = wuv(new THREE.MeshStandardMaterial({ map: TX.marble('cream').map, roughness: .12 }), 2.2)),
  marbleDark: () => M.marbleDark || (M.marbleDark = wuv(new THREE.MeshStandardMaterial({ map: TX.marble('dark').map, roughness: .1 }), 1.8)),
  stone: () => M.stone || (M.stone = wuv(new THREE.MeshStandardMaterial({ map: TX.stone().map, normalMap: TX.stone().normal, roughness: .85 }), 3.2)),
  stonePlain: () => M.stonePlain || (M.stonePlain = wuv(new THREE.MeshStandardMaterial({ map: TX.granite().map, color: 0xe6dcc6, roughness: .8 }), 6)),
  granite: () => M.granite || (M.granite = wuv(new THREE.MeshStandardMaterial({ map: TX.granite().map, roughness: .3 }), 1.5)),
  damask: () => M.damask || (M.damask = wuv(new THREE.MeshStandardMaterial({ map: TX.damask().map, roughness: .85 }), 1.2)),
  brick: () => M.brick || (M.brick = wuv(new THREE.MeshStandardMaterial({ map: TX.brick().map, normalMap: TX.brick().normal, roughness: .9 }), 2)),
  plaster: () => std('plaster', { color: 0x2a0f14, roughness: .9 }),
  velvet: (c = 0x5a0f22) => M['vel' + c] || (M['vel' + c] = new THREE.MeshPhysicalMaterial({ color: c, map: TX.velvet().map, roughness: .85, sheen: 1, sheenRoughness: .4, sheenColor: new THREE.Color(c).lerp(new THREE.Color(0xffb0a0), .25) })),
  leather: (c = 0x2a1410) => M['lea' + c] || (M['lea' + c] = new THREE.MeshStandardMaterial({ color: c, normalMap: TX.leather().normal, roughness: .5 })),
  glass: () => M.glass || (M.glass = new THREE.MeshPhysicalMaterial({ color: 0x9fb4c0, metalness: 0, roughness: .05, transparent: true, opacity: .22, envMapIntensity: 1.5, depthWrite: false })),
  mirror: () => std('mirror', { color: 0xb8c0c8, metalness: 1, roughness: .04 }),
  // Lumière « cuite » : couleur HDR (> 1 = halo du bloom)
  glow: (c, k = 2) => { const key = 'glow' + c + '_' + k; if (!M[key]) { M[key] = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }); } return M[key]; },
};
export { wuv };

// ---------- fusion de maillages (moins d'appels de dessin) ----------
function prep(o, root) {
  o.updateWorldMatrix(true, false);
  const m = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(o.matrixWorld);
  let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.clearGroups(); g.applyMatrix4(m); return g;
}
// Fusionne les maillages d'un groupe qui partagent le même matériau (sauf ceux marqués userData.keep)
export function mergeByMaterial(root) {
  const b = new Map(), drop = [];
  root.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.userData.keep || Array.isArray(o.material)) return; const k = o.material.uuid; if (!b.has(k)) b.set(k, { m: o.material, cast: false, list: [] }); const e = b.get(k); e.list.push(prep(o, root)); e.cast = e.cast || o.castShadow; drop.push(o); });
  drop.forEach(o => o.parent.remove(o));
  for (const e of b.values()) { const m = new THREE.Mesh(e.list.length > 1 ? mergeGeometries(e.list) : e.list[0], e.m); m.castShadow = e.cast; m.receiveShadow = true; root.add(m); }
  return root;
}
// Fusionne tout un groupe en un seul maillage à couleurs par sommet (petits objets multicolores : pigeons…)
export function mergeVC(root, opt = {}) {
  const list = [], drop = [];
  root.traverse(o => {
    if (!o.isMesh || o.userData.keep) return; const g = prep(o, root), n = g.attributes.position.count, c = o.material.color || new THREE.Color(1, 1, 1), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); list.push(g); drop.push(o);
  });
  drop.forEach(o => o.parent.remove(o));
  const m = new THREE.Mesh(mergeGeometries(list), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: opt.roughness ?? .6, metalness: opt.metalness ?? 0 }));
  m.castShadow = true; m.receiveShadow = true; root.add(m); return m;
}
