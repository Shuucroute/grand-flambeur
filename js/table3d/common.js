// Tables de jeu en 3D : outils communs (matériaux, cartes, jetons, barre d'actions, place assise, animations)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { G, betValues } from '../ui.js';
import { fmt, esc } from '../util.js';
import { rankOf, suitOf } from '../cards.js';

export { THREE, RoundedBoxGeometry };
export const TAU = Math.PI * 2;
export const now = () => (G.net && G.net.db ? G.net.db.now() : Date.now());
export const clamp01 = k => Math.max(0, Math.min(1, k));
export const ease = k => (k = clamp01(k), k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const easeOut = k => 1 - Math.pow(1 - clamp01(k), 3);
export const lerp = (a, b, k) => a + (b - a) * k;
// Points d'un contour : on dessine les formes "vues de dessus" (x, z) ; la géométrie est ensuite couchée à plat
export const V2 = (x, z) => new THREE.Vector2(x, -z);
const rng = seed => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ---------- feuille de style ----------
export function loadCss() {
  if (document.getElementById('tables-css')) return;
  const l = document.createElement('link'); l.id = 'tables-css'; l.rel = 'stylesheet';
  l.href = new URL('../../css/tables.css', import.meta.url).href; document.head.appendChild(l);
}

// ---------- textures dessinées ----------
const texCache = new Map();
let aniso = 4;
export function ctex(key, w, h, draw, o = {}) {
  if (key && texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); draw(x, w, h, c);
  const t = new THREE.CanvasTexture(c);
  if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (o.wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
  if (key) texCache.set(key, t);
  return t;
}
function noise(x, w, h, amt, seed, mono = true) {
  const r = rng(seed), id = x.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - .5) * amt; d[i] += n; d[i + 1] += mono ? n : (r() - .5) * amt; d[i + 2] += mono ? n : (r() - .5) * amt; }
  x.putImageData(id, 0, 0);
}
// Carte de relief à partir d'une carte de hauteur (canvas en niveaux de gris)
function normalFrom(key, w, h, drawHeight, strength = 2, repeat) {
  return ctex(key, w, h, (x, W, H) => {
    drawHeight(x, W, H);
    const src = x.getImageData(0, 0, W, H).data, out = x.createImageData(W, H), d = out.data;
    const hgt = (i, j) => src[(((j + H) % H) * W + ((i + W) % W)) * 4] / 255;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const dx = (hgt(i + 1, j) - hgt(i - 1, j)) * strength, dy = (hgt(i, j + 1) - hgt(i, j - 1)) * strength;
      const l = Math.hypot(dx, dy, 1), k = (j * W + i) * 4;
      d[k] = (-dx / l * .5 + .5) * 255; d[k + 1] = (dy / l * .5 + .5) * 255; d[k + 2] = (1 / l * .5 + .5) * 255; d[k + 3] = 255;
    }
    x.putImageData(out, 0, 0);
  }, { srgb: false, wrap: true, repeat });
}
function woodDraw(x, w, h, base, dark, seed, lines = 150) {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < 26; i++) { // larges veines
    const y0 = r() * h, a = 6 + r() * 18, f = (1 + (r() * 3 | 0)) * TAU / w, ph = r() * 6;
    x.strokeStyle = `rgba(${dark},${.06 + r() * .1})`; x.lineWidth = 6 + r() * 16;
    x.beginPath(); for (let X = 0; X <= w; X += 8) { const Y = y0 + Math.sin(X * f + ph) * a; X ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke();
  }
  for (let i = 0; i < lines; i++) { // fil du bois
    const y0 = r() * h, a = 1.5 + r() * 6, f = (1 + (r() * 4 | 0)) * TAU / w, ph = r() * 6;
    x.strokeStyle = `rgba(${dark},${.05 + r() * .22})`; x.lineWidth = .5 + r() * 1.8;
    x.beginPath(); for (let X = 0; X <= w; X += 6) { const Y = y0 + Math.sin(X * f + ph) * a + Math.sin(X * f * 2.7 + ph * 3) * a * .25; X ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke();
  }
  noise(x, w, h, 10, seed + 7);
}

let MAT = null;
export function mats() {
  if (MAT) return MAT;
  aniso = Math.min(8, G.R ? G.R.capabilities.getMaxAnisotropy() : 4);
  const wood = ctex('wood', 512, 512, (x, w, h) => woodDraw(x, w, h, '#5b2414', '30,8,4', 11), { wrap: true, repeat: [1.2, 1.2] });
  const woodN = normalFrom('woodN', 256, 256, (x, w, h) => woodDraw(x, w, h, '#888', '0,0,0', 11, 120), 1.2, [1.2, 1.2]);
  const woodD = ctex('woodD', 512, 512, (x, w, h) => woodDraw(x, w, h, '#2e130c', '8,2,0', 23), { wrap: true, repeat: [1.5, 1.5] });
  const leather = ctex('leather', 256, 256, (x, w, h) => { x.fillStyle = '#2a1410'; x.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '90,50,40'},${r() * .12})`; x.beginPath(); x.arc(r() * w, r() * h, 1 + r() * 5, 0, TAU); x.fill(); } noise(x, w, h, 12, 9); }, { wrap: true, repeat: [3, 3] });
  const leatherN = normalFrom('leatherN', 256, 256, (x, w, h) => { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); const r = rng(77); for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${r() * .25})`; x.beginPath(); x.arc(r() * w, r() * h, .8 + r() * 2.6, 0, TAU); x.fill(); } }, 3, [3, 3]);
  const feltN = normalFrom('feltN', 256, 256, (x, w, h) => { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); noise(x, w, h, 90, 3); }, 1.4, [8, 8]);
  const brushed = ctex('brushed', 256, 256, (x, w, h) => { x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, w, h); const r = rng(4); for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(255,255,255,${r() * .2})`; x.fillRect(0, r() * h, w, .6 + r()); } }, { srgb: false, wrap: true });
  MAT = {
    wood: new THREE.MeshPhysicalMaterial({ map: wood, normalMap: woodN, normalScale: new THREE.Vector2(.25, .25), roughness: .38, clearcoat: .85, clearcoatRoughness: .16 }),
    woodDark: new THREE.MeshPhysicalMaterial({ map: woodD, roughness: .42, clearcoat: .6, clearcoatRoughness: .25 }),
    leather: new THREE.MeshStandardMaterial({ map: leather, normalMap: leatherN, normalScale: new THREE.Vector2(.35, .35), roughness: .5, color: 0xffffff }),
    leatherRed: new THREE.MeshStandardMaterial({ map: leather, normalMap: leatherN, normalScale: new THREE.Vector2(.35, .35), roughness: .5, color: 0xe0484a }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 1, roughness: .28, roughnessMap: brushed }),
    brassDark: new THREE.MeshStandardMaterial({ color: 0x8a6a2a, metalness: 1, roughness: .42 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe6e6e6, metalness: 1, roughness: .14 }),
    black: new THREE.MeshPhysicalMaterial({ color: 0x0d0a0a, roughness: .3, clearcoat: 1, clearcoatRoughness: .1 }),
    ivory: new THREE.MeshStandardMaterial({ color: 0xf1e8d4, roughness: .35 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: .03, transparent: true, opacity: .14, depthWrite: false, clearcoat: 1 }),
    feltN,
  };
  return MAT;
}
const feltCache = {};
// Feutre : couleur + grain fin. Si une texture de tapis est fournie, le grain passe par la carte de relief.
export function feltMat(color = '#0e5a3a', map = null) {
  const key = color + (map ? map.uuid : '');
  if (feltCache[key]) return feltCache[key];
  const m = mats();
  const tex = map || ctex('felt' + color, 256, 256, (x, w, h) => { x.fillStyle = color; x.fillRect(0, 0, w, h); noise(x, w, h, 16, 2); }, { wrap: true, repeat: [6, 6] });
  return (feltCache[key] = new THREE.MeshStandardMaterial({ map: tex, normalMap: m.feltN, normalScale: new THREE.Vector2(.25, .25), roughness: .92 }));
}
// Remet les coordonnées de texture d'une forme plate entre 0 et 1 (pour un tapis imprimé)
export function fitUV(geo, x0, x1, z0, z1) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / (x1 - x0), 1 - (p.getZ(i) - z0) / (z1 - z0));
  uv.needsUpdate = true; return geo;
}
// Forme couchée à plat (dessus vers le haut), extrudée vers le haut
export function slab(shape, depth, bevel = 0, seg = 48, bevelSeg = 5) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, curveSegments: seg, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: bevelSeg });
  g.rotateX(-Math.PI / 2); return g;
}
export function flatShape(shape, seg = 64) { const g = new THREE.ShapeGeometry(shape, seg); g.rotateX(-Math.PI / 2); return g; }
export function roundRect(w, d, r, cx = 0, cz = 0) {
  const s = new THREE.Shape(), x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  s.moveTo(x0 + r, -z0); s.lineTo(x1 - r, -z0); s.quadraticCurveTo(x1, -z0, x1, -z0 - r);
  s.lineTo(x1, -z1 + r); s.quadraticCurveTo(x1, -z1, x1 - r, -z1); s.lineTo(x0 + r, -z1);
  s.quadraticCurveTo(x0, -z1, x0, -z1 + r); s.lineTo(x0, -z0 - r); s.quadraticCurveTo(x0, -z0, x0 + r, -z0);
  return s;
}
export const ellipseShape = (a, b, n = 96) => new THREE.Shape(Array.from({ length: n }, (_, i) => V2(Math.cos(i / n * TAU) * a, Math.sin(i / n * TAU) * b)));
export function ring(outer, inner) { outer.holes.push(new THREE.Path(inner.getPoints(96).reverse())); return outer; }
export function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true; if (parent) parent.add(m); return m;
}

// ---------- textes dans la scène ----------
export const FONT_T = "'Playfair Display', Georgia, serif";
export const FONT = "Manrope, 'Segoe UI', system-ui, sans-serif";
// Plaque de texte (canvas) : set(texte) redessine seulement si besoin
export function label(w, h, o = {}) {
  const px = o.px || 512, cw = px, ch = Math.round(px * h / w);
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, opacity: o.opacity ?? 1 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.renderOrder = 3;
  if (o.flat) m.rotation.x = -Math.PI / 2;
  let cur = null;
  m.userData.set = (text, st = {}) => {
    const key = JSON.stringify([text, st]); if (key === cur) return; cur = key;
    const x = c.getContext('2d'); x.clearRect(0, 0, cw, ch);
    m.visible = !!text; if (!text) return;
    const lines = String(text).split('\n'), size = st.size || o.size || ch * .62 / lines.length;
    if (st.bg || o.bg) { x.fillStyle = st.bg || o.bg; const r = Math.min(ch / 2, size * .6); x.beginPath(); x.roundRect(2, 2, cw - 4, ch - 4, r); x.fill(); if (o.border) { x.strokeStyle = o.border; x.lineWidth = 3; x.stroke(); } }
    x.textAlign = 'center'; x.textBaseline = 'middle';
    lines.forEach((l, i) => {
      x.font = `${st.weight || o.weight || 700} ${i ? size * .62 : size}px ${st.font || o.font || FONT}`;
      x.fillStyle = i ? (st.sub || o.sub || 'rgba(246,234,212,.75)') : (st.color || o.color || '#f6ead4');
      const y = lines.length === 1 ? ch / 2 : ch * (i ? .74 : .36);
      x.fillText(l, cw / 2, y, cw - 16);
    });
    t.needsUpdate = true;
  };
  return m;
}

// ---------- animations ----------
const tweens = [];
export function tween(dur, fn, delay = 0) {
  return new Promise(res => tweens.push({ t0: performance.now() + delay, dur: Math.max(1, dur), fn, res }));
}
export function runTweens(t) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const w = tweens[i]; if (t < w.t0) continue;
    const k = Math.min(1, (t - w.t0) / w.dur);
    try { w.fn(k); } catch (e) { console.error(e); }
    if (k >= 1) { tweens.splice(i, 1); w.res(); }
  }
}

// ---------- cartes ----------
export const CARD_W = .134, CARD_H = .188;
const FR = { J: 'V', Q: 'D', K: 'R' };
const SUITC = { '♥': '#b3172a', '♦': '#b3172a', '♠': '#141414', '♣': '#141414' };
let cardGeo;
function cardGeometry() {
  if (cardGeo) return cardGeo;
  const s = roundRect(CARD_W, CARD_H, .011);
  const g = new THREE.ShapeGeometry(s, 6); g.rotateX(-Math.PI / 2);
  fitUV(g, -CARD_W / 2, CARD_W / 2, -CARD_H / 2, CARD_H / 2);
  return (cardGeo = g);
}
function pip(x, s, cx, cy, size, flip) {
  x.save(); x.translate(cx, cy); if (flip) x.rotate(Math.PI);
  x.font = `${size}px 'DejaVu Sans', 'Segoe UI Symbol', serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 0, 0); x.restore();
}
const PIPS = { 2: [[.5, .2], [.5, .8]], 3: [[.5, .2], [.5, .5], [.5, .8]], 4: [[.3, .2], [.7, .2], [.3, .8], [.7, .8]], 5: [[.3, .2], [.7, .2], [.5, .5], [.3, .8], [.7, .8]], 6: [[.3, .2], [.7, .2], [.3, .5], [.7, .5], [.3, .8], [.7, .8]], 7: [[.3, .2], [.7, .2], [.5, .35], [.3, .5], [.7, .5], [.3, .8], [.7, .8]], 8: [[.3, .2], [.7, .2], [.5, .35], [.3, .5], [.7, .5], [.5, .65], [.3, .8], [.7, .8]], 9: [[.3, .2], [.7, .2], [.3, .4], [.7, .4], [.5, .5], [.3, .6], [.7, .6], [.3, .8], [.7, .8]], 10: [[.3, .2], [.7, .2], [.5, .3], [.3, .4], [.7, .4], [.3, .6], [.7, .6], [.5, .7], [.3, .8], [.7, .8]] };
function cardFace(code) {
  return ctex('card' + code, 256, 358, (x, w, h) => {
    const r = rankOf(code), s = suitOf(code), col = SUITC[s], txt = FR[r] || r;
    x.fillStyle = '#f8f4ea'; x.fillRect(0, 0, w, h);
    const g = x.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 260); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(120,100,70,.14)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = col;
    for (const f of [false, true]) {
      x.save(); if (f) { x.translate(w, h); x.rotate(Math.PI); }
      x.font = `700 ${txt === '10' ? 50 : 58}px ${FONT_T}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(txt, 36, 64);
      pip(x, s, 36, 96, 40); x.restore();
    }
    const n = +r;
    if (n >= 2 && n <= 10) { for (const [px, py] of PIPS[n]) pip(x, s, 64 + px * 128, 52 + py * 254, 56, py > .55); }
    else if (r === 'A') pip(x, s, w / 2, h / 2, 150);
    else { // figure : cadre doré, lettre et symbole
      x.strokeStyle = '#b58e3c'; x.lineWidth = 3; x.strokeRect(66, 56, 124, 246);
      x.fillStyle = col === '#141414' ? 'rgba(20,20,20,.06)' : 'rgba(179,23,42,.07)'; x.fillRect(68, 58, 120, 242);
      x.fillStyle = col; x.font = `700 96px ${FONT_T}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, h / 2 - 34);
      pip(x, s, w / 2, h / 2 + 52, 64);
      x.strokeStyle = '#b58e3c'; x.lineWidth = 2; x.beginPath(); x.moveTo(80, h / 2 + 8); x.lineTo(176, h / 2 + 8); x.stroke();
    }
  });
}
function cardBack() {
  return ctex('cardback', 256, 358, (x, w, h) => {
    x.fillStyle = '#f8f4ea'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#5c0f1f'; x.fillRect(14, 14, w - 28, h - 28);
    x.save(); x.beginPath(); x.rect(22, 22, w - 44, h - 44); x.clip();
    x.strokeStyle = 'rgba(201,162,74,.55)'; x.lineWidth = 1.6;
    for (let i = -h; i < w + h; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); x.beginPath(); x.moveTo(i, h); x.lineTo(i + h, 0); x.stroke(); }
    x.restore();
    x.strokeStyle = '#c9a24a'; x.lineWidth = 3; x.strokeRect(22, 22, w - 44, h - 44);
    x.fillStyle = '#5c0f1f'; x.beginPath(); x.ellipse(w / 2, h / 2, 54, 70, 0, 0, TAU); x.fill(); x.stroke();
    x.fillStyle = '#c9a24a'; x.font = `700 60px ${FONT_T}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GF', w / 2, h / 2 + 4);
  });
}
const cardMats = new Map();
const cardMat = code => {
  const k = code || 'back'; if (cardMats.has(k)) return cardMats.get(k);
  const m = new THREE.MeshStandardMaterial({ map: code ? cardFace(code) : cardBack(), roughness: .55, color: 0xe2ded6 });
  cardMats.set(k, m); return m;
};
// Carte : groupe dont l'enfant "flip" tourne pour retourner la carte. code vide = dos seulement.
export function makeCard(code) {
  const g = new THREE.Group(), flip = new THREE.Group(); g.add(flip);
  const front = new THREE.Mesh(cardGeometry(), cardMat(code)); front.position.y = .0008; front.castShadow = true;
  const back = new THREE.Mesh(cardGeometry(), cardMat('')); back.rotation.z = Math.PI; back.position.y = -.0008;
  flip.add(front, back);
  g.userData = { code, flip, front, setFace(c) { if (c && c !== g.userData.code) { g.userData.code = c; front.material = cardMat(c); } } };
  return g;
}
// Déplacer une carte en arc (position, rotation y, face visible ou non)
export function moveCard(card, to, { yaw = 0, up = true, dur = 420, delay = 0, lift = .09, tilt = 0 } = {}) {
  const from = card.position.clone(), y0 = card.rotation.y, f0 = card.userData.flip.rotation.z, f1 = up ? 0 : Math.PI;
  const t0 = card.rotation.x;
  return tween(dur, k => {
    const e = ease(k);
    card.position.lerpVectors(from, to, e); card.position.y += Math.sin(Math.PI * e) * lift;
    card.rotation.y = lerp(y0, yaw, e); card.rotation.x = lerp(t0, tilt, e);
    card.userData.flip.rotation.z = lerp(f0, f1, ease(clamp01(k * 1.3 - .3)));
  }, delay);
}

// ---------- jetons ----------
export const DENOMS = [5000, 1000, 500, 250, 100, 50, 25, 10, 5, 1];
export const CHIPC = {
  1: ['#ece6d8', '#2b4f8f'], 5: ['#a8192b', '#f3ecdc'], 10: ['#1f4f9a', '#f3ecdc'], 25: ['#1d6b40', '#f3ecdc'], 50: ['#c2621d', '#f3ecdc'],
  100: ['#151515', '#f3ecdc'], 250: ['#c45a86', '#f3ecdc'], 500: ['#4f2a7a', '#f3ecdc'], 1000: ['#c9a24a', '#2a1a08'], 5000: ['#6b2a1a', '#e9c77a'],
};
export const CHIP_R = .05, CHIP_H = .013;
let chipGeo;
const chipMats = {};
function chipMat(v) {
  if (chipMats[v]) return chipMats[v];
  const [c, s] = CHIPC[v];
  const side = ctex('chipS' + v, 256, 16, (x, w, h) => { x.fillStyle = c; x.fillRect(0, 0, w, h); x.fillStyle = s; for (let i = 0; i < 8; i++) x.fillRect(i * 32 + 8, 0, 14, h); });
  const top = ctex('chipT' + v, 256, 256, (x, w, h) => {
    const m = w / 2;
    x.fillStyle = c; x.fillRect(0, 0, w, h);
    x.fillStyle = s; for (let i = 0; i < 8; i++) { x.save(); x.translate(m, m); x.rotate(i / 8 * TAU); x.fillRect(-12, -m, 24, 34); x.restore(); }
    x.strokeStyle = s; x.globalAlpha = .7; x.setLineDash([6, 6]); x.lineWidth = 3; x.beginPath(); x.arc(m, m, 82, 0, TAU); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
    x.fillStyle = v === 1000 ? '#f6ead4' : '#f3ecdc'; x.beginPath(); x.arc(m, m, 66, 0, TAU); x.fill();
    x.strokeStyle = c; x.lineWidth = 4; x.beginPath(); x.arc(m, m, 60, 0, TAU); x.stroke();
    x.fillStyle = v === 1 ? '#2b4f8f' : v === 1000 ? '#8a6a2a' : c; x.font = `800 ${v >= 1000 ? 46 : 56}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(v >= 1000 ? v / 1000 + 'K' : String(v), m, m + 3);
  });
  const mt = new THREE.MeshStandardMaterial({ map: top, roughness: .38 }), ms = new THREE.MeshStandardMaterial({ map: side, roughness: .4 });
  return (chipMats[v] = [ms, mt, mt]);
}
export function makeChip(v) {
  chipGeo = chipGeo || new THREE.CylinderGeometry(CHIP_R, CHIP_R, CHIP_H, 28, 1);
  const m = new THREE.Mesh(chipGeo, chipMat(v)); m.castShadow = true; m.receiveShadow = true; return m;
}
// Décompose un montant en jetons (les plus gros d'abord)
export function split(amount, max = 40) {
  const out = []; let a = Math.floor(amount);
  for (const d of DENOMS) while (a >= d && out.length < max) { out.push(d); a -= d; }
  return out;
}
// Pile(s) de jetons pour un montant : une colonne par valeur, posées côte à côte
export function stackFor(amount, o = {}) {
  const g = new THREE.Group(); g.userData.amount = amount;
  const vals = split(amount), cols = [];
  for (const v of vals) { let c = cols.find(c => c.v === v && c.n < (o.per || 12)); if (!c) { c = { v, n: 0 }; cols.push(c); } c.n++; }
  const r = CHIP_R * 2.05, n = cols.length, rnd = rng(Math.floor(amount) + 3);
  cols.forEach((c, i) => {
    const a = i / Math.max(1, n) * TAU, rr = n === 1 ? 0 : n === 2 ? r / 2 : r * .62;
    const cx = Math.cos(a + .4) * rr, cz = Math.sin(a + .4) * rr;
    for (let k = 0; k < c.n; k++) { const m = makeChip(c.v); m.position.set(cx + (rnd() - .5) * .004, CHIP_H / 2 + k * CHIP_H, cz + (rnd() - .5) * .004); m.rotation.y = rnd() * TAU; g.add(m); }
  });
  return g;
}
// Pile qui se met à jour quand le montant change (avec petite animation d'apparition)
export function stackSlot(parent, x, y, z) {
  const holder = new THREE.Group(); holder.position.set(x, y, z); parent.add(holder);
  let cur = 0;
  holder.userData.set = (amount, anim = true) => {
    amount = Math.max(0, Math.floor(amount || 0)); if (amount === cur) return; const grew = amount > cur; cur = amount;
    holder.clear(); if (!amount) return;
    const s = stackFor(amount); holder.add(s);
    if (anim && grew) { s.position.y = .05; tween(180, k => { s.position.y = .05 * (1 - easeOut(k)); }); }
  };
  holder.userData.get = () => cur;
  return holder;
}

// ---------- barre d'actions (DOM) ----------
export const bar = (() => {
  let el, parts, onBtn = null, onChip = null, chipVals = [], chipSel = 0, lastBtns = '', lastChips = '', bannerT = 0;
  function ensure() {
    if (el) return;
    loadCss();
    el = document.createElement('div'); el.id = 'tbar'; el.hidden = true;
    el.innerHTML = `<div class="tb-head"><p class="tb-kind"></p><h3 class="tb-title"></h3></div>
      <div class="tb-mid"><div class="tb-msg"></div><div class="tb-info"></div></div>
      <div class="tb-timer" hidden><svg viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="15.5"/><circle class="fg" cx="18" cy="18" r="15.5"/></svg><b></b></div>
      <div class="tb-chips"></div><div class="tb-btns"></div>
      <button class="tb-up" type="button"><span>Se lever</span><kbd>Échap</kbd></button>`;
    document.body.appendChild(el);
    const ban = document.createElement('div'); ban.id = 'tbanner'; ban.hidden = true; document.body.appendChild(ban);
    const hint = document.createElement('div'); hint.id = 'thint'; hint.hidden = true; document.body.appendChild(hint);
    parts = { kind: el.querySelector('.tb-kind'), title: el.querySelector('.tb-title'), msg: el.querySelector('.tb-msg'), info: el.querySelector('.tb-info'), timer: el.querySelector('.tb-timer'), chips: el.querySelector('.tb-chips'), btns: el.querySelector('.tb-btns'), up: el.querySelector('.tb-up'), ban, hint };
    parts.up.onclick = () => { if (G.focusExit) G.focusExit(); };
    parts.btns.onclick = e => { const b = e.target.closest('button[data-k]'); if (b && !b.disabled && onBtn) onBtn(b.dataset.k, b); };
    parts.chips.onclick = e => { const b = e.target.closest('button[data-v]'); if (!b) return; chipSel = +b.dataset.v; paintChips(); if (onChip) onChip(chipSel); };
    el.addEventListener('mousedown', e => e.stopPropagation());
  }
  function paintChips() {
    const key = chipVals.join() + '|' + chipSel; if (key === lastChips) return; lastChips = key;
    parts.chips.hidden = !chipVals.length;
    parts.chips.innerHTML = chipVals.map(v => { const [c, s] = CHIPC[v] || CHIPC[1]; return `<button type="button" class="tchip${v === chipSel ? ' sel' : ''}" data-v="${v}" style="--c:${c};--s:${s}" title="Jeton de ${fmt(v)}"><span>${v >= 1000 ? v / 1000 + 'K' : v}</span></button>`; }).join('');
  }
  return {
    open(kind, title) { ensure(); parts.kind.textContent = kind; parts.title.textContent = title; el.hidden = false; lastBtns = ''; lastChips = ''; this.msg(''); this.info(''); this.timer(0); this.buttons([]); this.chips([]); document.body.classList.add('at-table'); },
    close() { if (!el) return; el.hidden = true; parts.ban.hidden = true; parts.hint.hidden = true; onBtn = onChip = null; document.body.classList.remove('at-table'); },
    msg(t, cls) { if (parts.msg.textContent !== t) parts.msg.textContent = t; parts.msg.className = 'tb-msg' + (cls ? ' ' + cls : ''); },
    info(html) { if (parts.info.innerHTML !== html) parts.info.innerHTML = html; },
    // Minuteur circulaire : secondes restantes sur un total
    timer(left, total) {
      const on = left > 0; parts.timer.hidden = !on; if (!on) return;
      parts.timer.querySelector('b').textContent = Math.ceil(left);
      const k = total ? clamp01(left / total) : 1; parts.timer.querySelector('.fg').style.strokeDashoffset = String(97.4 * (1 - k));
      parts.timer.classList.toggle('low', left <= 5);
    },
    chips(vals, sel, cb) { chipVals = vals || []; if (sel !== undefined) chipSel = sel; if (cb) onChip = cb; if (!chipVals.includes(chipSel)) chipSel = chipVals[Math.min(1, chipVals.length - 1)] || 0; paintChips(); return chipSel; },
    get chip() { return chipSel; },
    // boutons : [{ k, label, cls, dis, sub }]
    buttons(list, cb) {
      if (cb) onBtn = cb;
      const html = list.map(b => `<button type="button" data-k="${b.k}" class="${b.cls || ''}" ${b.dis ? 'disabled' : ''}>${esc(b.label)}${b.sub ? `<small>${esc(b.sub)}</small>` : ''}</button>`).join('');
      if (html !== lastBtns) { lastBtns = html; parts.btns.innerHTML = html; }
    },
    banner(text, kind = '', ms = 2600) {
      ensure(); const b = parts.ban; b.textContent = text; b.className = kind; b.hidden = false;
      void b.offsetWidth; b.classList.add('in'); clearTimeout(bannerT); bannerT = setTimeout(() => { b.classList.remove('in'); setTimeout(() => { b.hidden = true; }, 300); }, ms);
    },
    hint(text, e) { ensure(); const h = parts.hint; if (!text) { h.hidden = true; return; } h.textContent = text; h.hidden = false; h.style.left = e.clientX + 16 + 'px'; h.style.top = e.clientY + 12 + 'px'; },
  };
})();
export const chipValues = () => betValues();

// ---------- raycast ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
export function pick(e, objs) {
  const r = G.R.domElement.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, G.cam);
  return ray.intersectObjects(objs, true)[0] || null;
}

// ---------- place assise (caméra, avatar, souris) ----------
let seat = null, act = null;
export const seated = () => seat;
// game : { id, activity, pos:[x,y,z], look:[x,y,z], at:[x,z,yaw], onClick, onMove, onKey, onExit }
export function sitDown(game) {
  if (seat) standUp();
  const me = G.me;
  seat = { ...game, back: [me.x, me.z, me.yaw, me.pitch] };
  if (document.pointerLockElement) document.exitPointerLock();
  G.keys && G.keys.clear();
  if (game.at) { me.x = game.at[0]; me.z = game.at[1]; me.yaw = game.at[2]; }
  me.moving = false; me.pitch = .3;
  G.focus = { pos: game.pos, look: game.look };
  G.focusClick = e => { if (seat && seat.onClick) seat.onClick(e); };
  G.focusExit = () => standUp();
  G.focusKey = e => { if (seat && seat.onKey) seat.onKey(e); };
  act = game.activity || 'à une table';
  if (G.myAv) G.myAv.visible = false;
}
export function standUp() {
  if (!seat) return;
  const s = seat; seat = null; act = null;
  try { if (s.onExit) s.onExit(); } catch (e) { console.error(e); }
  const me = G.me; [me.x, me.z, me.yaw, me.pitch] = s.back;
  G.focus = null; G.focusClick = G.focusExit = G.focusKey = null;
  if (G.myAv) G.myAv.visible = true;
  bar.close();
}
export function seatedActivity() { return act; }
// Pendant qu'on est assis, l'activité affichée aux autres est celle de la table
export function hookActivity() {
  let v = G.activity;
  try {
    Object.defineProperty(G, 'activity', { configurable: true, enumerable: true, get: () => act || v, set: x => { v = x; } });
  } catch { /* rien */ }
}
export function onMouseMove(e) { if (seat && seat.onMove && G.focus) seat.onMove(e); }

// ---------- joueurs assis (avatars placés et assis sur leur chaise) ----------
const poses = new Map(); // id -> { x, z, yaw, y, sit }
export function setPose(id, p) { if (p) poses.set(id, p); else poses.delete(id); }
export function clearPoses(prefix) { for (const [k, p] of poses) if (p.tag === prefix) poses.delete(k); }
const restLegs = new Set();
export function applyPoses() {
  if (!G.peers) return;
  for (const [id, o] of G.peers) {
    const p = poses.get(id), av = o.av, legs = av && av.userData && av.userData.legs;
    if (!p) { if (restLegs.has(id)) { restLegs.delete(id); } continue; }
    av.position.set(p.x, p.y || 0, p.z); av.rotation.y = p.yaw;
    if (p.sit && legs) { legs.forEach(l => { l.rotation.x = 1.45; }); restLegs.add(id); }
  }
}

// Étiquette toujours tournée vers la caméra (totaux, résultats)
export function tag(w = .34, h = .1, o = {}) {
  const px = 256, ph = Math.round(px * h / w), c = document.createElement('canvas'); c.width = px; c.height = ph;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: o.depthTest ?? true, toneMapped: false }));
  s.scale.set(w, h, 1); s.renderOrder = 5; s.visible = false;
  let cur = '';
  s.userData.set = (text, kind = '') => {
    const key = text + '|' + kind; if (key === cur) return; cur = key; s.visible = !!text; if (!text) return;
    const x = c.getContext('2d'); x.clearRect(0, 0, px, ph);
    const bg = { win: 'rgba(28,70,40,.92)', lose: 'rgba(70,16,20,.9)', gold: 'rgba(201,162,74,.95)', turn: 'rgba(201,162,74,.95)' }[kind] || 'rgba(12,7,9,.84)';
    x.fillStyle = bg; x.beginPath(); x.roundRect(3, 3, px - 6, ph - 6, ph / 2 - 3); x.fill();
    x.strokeStyle = kind === 'gold' || kind === 'turn' ? '#f2dc9c' : 'rgba(201,162,74,.6)'; x.lineWidth = 3; x.stroke();
    x.fillStyle = kind === 'gold' || kind === 'turn' ? '#1d1206' : '#f6ead4'; x.font = `800 ${ph * .5}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, px / 2, ph / 2 + 2, px - 24); t.needsUpdate = true;
  };
  return s;
}
// Texte en arc sur un tapis (canvas) : centre (cx, cy), rayon, angle du milieu (radians, sens canvas)
export function arcText(x, text, cx, cy, radius, mid, font, color, spacing = 1) {
  x.save(); x.font = font; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  const widths = [...text].map(ch => x.measureText(ch).width * spacing), total = widths.reduce((a, b) => a + b, 0);
  let a = mid + total / radius / 2;
  [...text].forEach((ch, i) => {
    const da = widths[i] / radius; a -= da / 2;
    x.save(); x.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius); x.rotate(a - Math.PI / 2); x.fillText(ch, 0, 0); x.restore();
    a -= da / 2;
  });
  x.restore();
}
// Chaise de casino (tabouret haut à dossier, cuir bordeaux, pied laiton)
let chairParts = null;
export function makeChair(seatH = .62) {
  const M = mats();
  if (!chairParts) {
    const cushion = new RoundedBoxGeometry(.5, .09, .48, 3, .04);
    const back = new RoundedBoxGeometry(.5, .36, .08, 3, .035);
    const col = new THREE.CylinderGeometry(.035, .045, 1, 16);
    const base = new THREE.CylinderGeometry(.2, .24, .035, 32);
    const foot = new THREE.TorusGeometry(.2, .013, 8, 40).rotateX(Math.PI / 2);
    const frame = new THREE.CylinderGeometry(.012, .012, .3, 8);
    chairParts = { cushion, back, col, base, foot, frame, red: new THREE.MeshStandardMaterial({ map: M.leather.map, normalMap: M.leather.normalMap, normalScale: new THREE.Vector2(.4, .4), color: 0xb0303a, roughness: .5 }) };
  }
  const P = chairParts, g = new THREE.Group();
  mesh(P.base, M.brassDark, 0, .018, 0, g);
  const c = mesh(P.col, M.brass, 0, seatH / 2, 0, g); c.scale.y = seatH;
  mesh(P.foot, M.brass, 0, .3, 0, g);
  mesh(P.cushion, P.red, 0, seatH + .04, 0, g);
  for (const s of [-1, 1]) { const f = mesh(P.frame, M.brass, s * .2, seatH + .2, .2, g); f.rotation.x = -.15; }
  const b = mesh(P.back, P.red, 0, seatH + .38, .23, g); b.rotation.x = -.15;
  return g;
}
