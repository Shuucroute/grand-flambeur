// Personnages (joueurs, croupiers, clients) : style « réaliste stylisé », matériaux PBR, animation de marche articulée
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SANS, hash, rng, mergeByMaterial } from './materials.js';

// Matériau standard mis en cache par couleur (gardé pour compatibilité : T(couleur))
const cache = {};
export const T = c => cache[c] || (cache[c] = new THREE.MeshStandardMaterial({ color: c, roughness: .6, metalness: 0 }));
export function toonGradient() { return null; }
// Ancien contour noir : supprimé (laissé en fonction neutre pour compatibilité)
export function ink(mesh) { return mesh; }

// Texte sur une texture (utilisé pour quelques étiquettes)
export function tex(text, o = {}) {
  const w = o.w || 512, h = o.h || 128, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  if (o.bg) { x.fillStyle = o.bg; x.beginPath(); if (x.roundRect) x.roundRect(4, 4, w - 8, h - 8, Math.min(40, h / 3)); else x.rect(4, 4, w - 8, h - 8); x.fill(); }
  let font = o.font || `600 56px ${SANS}`, size = +font.match(/(\d+)px/)[1]; x.font = font;
  while (x.measureText(text).width > w - 30 && size > 10) { size -= 2; font = font.replace(/\d+px/, size + 'px'); x.font = font; }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  if (o.glow) { x.shadowColor = o.glow; x.shadowBlur = 18; }
  if (o.stroke) { x.lineWidth = 8; x.strokeStyle = o.stroke; x.strokeText(text, w / 2, h / 2 + 2); }
  x.fillStyle = o.fg || '#f1ebe0'; x.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- étiquettes et bulles (sobres et lisibles) ----------
function rr(x, X, Y, W, H, r) { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, W, H, r); else x.rect(X, Y, W, H); }
function nameTex(n, lvl, npc) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d');
  x.font = `${npc ? 600 : 700} 38px ${SANS}`;
  const name = String(n || ''), tw = Math.min(380, x.measureText(name).width), badge = lvl && !npc ? 58 : 0;
  const W = tw + 44 + badge, X = (512 - W) / 2;
  if (name) {
    rr(x, X, 14, W, 66, 33); x.fillStyle = npc ? 'rgba(20,16,14,.58)' : 'rgba(14,12,13,.72)'; x.fill();
    x.lineWidth = 2; x.strokeStyle = npc ? 'rgba(201,162,74,.35)' : 'rgba(201,162,74,.75)'; x.stroke();
    if (badge) {
      x.fillStyle = '#c9a24a'; x.beginPath(); x.arc(X + 36, 47, 23, 0, 7); x.fill();
      x.fillStyle = '#1a1210'; x.font = `800 26px ${SANS}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(lvl), X + 36, 48);
    }
    x.font = `${npc ? 600 : 700} 38px ${SANS}`; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillStyle = npc ? '#e0cfa6' : '#f6f1e7'; x.fillText(name, X + 22 + badge, 49, 380);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function bubbleTex(text) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 150; const x = c.getContext('2d');
  x.font = `600 40px ${SANS}`; const tw = Math.min(680, x.measureText(text).width), W = tw + 56, X = (768 - W) / 2;
  x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 10; x.shadowOffsetY = 3;
  rr(x, X, 10, W, 92, 22); x.fillStyle = '#f7f3ec'; x.fill();
  x.beginPath(); x.moveTo(384 - 16, 100); x.lineTo(384, 124); x.lineTo(384 + 16, 100); x.fill();
  x.shadowColor = 'transparent';
  x.fillStyle = '#1b1715'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 384, 57, 680);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- géométries partagées ----------
const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = f());
function torsoGeo(jacket) {
  return geo('torso' + (jacket ? 'J' : ''), () => {
    const pts = (jacket ? [[0, -.14], [.158, -.14], [.156, -.06], [.148, .05]] : [[0, -.02], [.138, -.02], [.142, .05]]).concat([ [.146, .14], [.158, .24], [.176, .34], [.186, .42], [.18, .48], [.152, .53], [.09, .57], [.04, .585], [0, .59]]).map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, 28); g.scale(1.24, 1, .74); return g;
  });
}
function vestGeo() {
  return geo('vest', () => {
    const pts = [[.146, .0], [.15, .1], [.162, .2], [.18, .3], [.19, .38], [.188, .44]].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, 28); g.scale(1.24, 1, .77); return g;
  });
}
const cap = (r, l, s = 12) => geo('cap' + r + '_' + l, () => new THREE.CapsuleGeometry(r, l, 4, s));
const sph = (r, ws = 16, hs = 12) => geo('sph' + r + ws, () => new THREE.SphereGeometry(r, ws, hs));
function vGeo() { // plastron de chemise en V (tourné vers -z, l'avant du personnage)
  return geo('v', () => { const s = new THREE.Shape(); s.moveTo(-.075, .12); s.lineTo(.075, .12); s.lineTo(0, -.1); s.closePath(); return new THREE.ShapeGeometry(s).rotateY(PI); });
}
// ---------- matériaux partagés ----------
const MS = {};
const ms = (k, f) => MS[k] || (MS[k] = f());
const SKINS = ['#f0c7a4', '#e3b08a', '#c98e66', '#a8704c', '#7d5038', '#f5d3b8'];
const HAIRS = ['#1c1410', '#3a2618', '#5a3a22', '#8a6038', '#b8925a', '#2a2a2e', '#6e6a66'];
const skinMat = c => ms('skin' + c, () => new THREE.MeshStandardMaterial({ color: c, roughness: .62 }));
const hairMat = c => ms('hair' + c, () => new THREE.MeshStandardMaterial({ color: c, roughness: .55 }));
const mTrousers = () => ms('trou', () => new THREE.MeshStandardMaterial({ color: 0x24252c, roughness: .78 }));
const mShoes = () => ms('shoe', () => new THREE.MeshStandardMaterial({ color: 0x0e0b0a, roughness: .25, metalness: .1 }));
const mShirt = () => ms('shirt', () => new THREE.MeshStandardMaterial({ color: 0xdcd6cc, roughness: .8 }));
const PI = Math.PI, PI2 = Math.PI * 2;
const mWhite = () => ms('white', () => new THREE.MeshStandardMaterial({ color: 0xeeeae2, roughness: .3 }));
const mTie = () => ms('tie', () => new THREE.MeshStandardMaterial({ color: 0x1c1a24, roughness: .45 }));
const mEye = () => ms('eye', () => new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: .15 }));
const mLip = () => ms('lip', () => new THREE.MeshStandardMaterial({ color: 0x8a4a40, roughness: .5 }));
const mBow = () => ms('bow', () => new THREE.MeshStandardMaterial({ color: 0x15090c, roughness: .4 }));
const mButton = () => ms('btn', () => new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 1, roughness: .3 }));
const mBelt = () => ms('belt', () => new THREE.MeshStandardMaterial({ color: 0x120c0a, roughness: .35 }));
const mPoo = () => ms('poo', () => new THREE.MeshStandardMaterial({ color: 0x5a3818, roughness: .3 }));

// ---------- fusion des pièces d'un même segment (moins d'appels de dessin) ----------
// Les pièces de couleur fixe sont fusionnées avec des couleurs par sommet ; celles de la couleur du joueur gardent le matériau « body ».
const mVC = () => ms('vc', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 }));
function consolidate(bone, body, skin, hair) {
  const vc = [], bd = [];
  for (const o of [...bone.children]) {
    if (!o.isMesh || o.userData.keep) continue;
    o.updateMatrix();
    const g = o.geometry.clone(); g.applyMatrix4(o.matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (o.material === body) bd.push(g);
    else {
      const n = g.attributes.position.count, col = new Float32Array(n * 3), role = new Float32Array(n), c = o.material.color, r = o.material === skin ? 1 : o.material === hair ? 2 : 0;
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; role[i] = r; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('role', new THREE.BufferAttribute(role, 1)); vc.push(g);
    }
    bone.remove(o);
  }
  for (const [list, mat] of [[vc, mVC()], [bd, body]]) {
    if (!list.length) continue;
    const m = new THREE.Mesh(list.length > 1 ? mergeGeometries(list, false) : list[0], mat); m.castShadow = true; bone.add(m);
  }
}
function recolor(av, skinC, hairC) {
  av.traverse(o => {
    const r = o.isMesh && o.geometry.attributes.role; if (!r) return;
    const c = o.geometry.attributes.color;
    for (let i = 0; i < r.count; i++) { const k = r.getX(i); if (k === 1) c.setXYZ(i, skinC.r, skinC.g, skinC.b); else if (k === 2) c.setXYZ(i, hairC.r, hairC.g, hairC.b); }
    c.needsUpdate = true;
  });
}

// ---------- chapeaux ----------
function hatMesh(kind) {
  const g = new THREE.Group();
  const add = (gm, m, y = 0) => { const o = new THREE.Mesh(gm, m); o.position.y = y; o.castShadow = true; g.add(o); return o; };
  const felt = c => ms('felt' + c, () => new THREE.MeshStandardMaterial({ color: c, roughness: .8 }));
  if (kind === 'top') {
    add(new THREE.CylinderGeometry(.112, .118, .2, 24), felt(0x111012), .11);
    add(new THREE.CylinderGeometry(.119, .119, .035, 24), ms('ribbon', () => new THREE.MeshStandardMaterial({ color: 0x5a0f1c, roughness: .4 })), .03);
    add(new THREE.LatheGeometry([[.1, 0], [.2, -.004], [.21, .015], [.2, .02], [.1, .015]].map(([a, b]) => new THREE.Vector2(a, b)), 28), felt(0x111012), .005);
  } else if (kind === 'cap') {
    add(new THREE.SphereGeometry(.13, 24, 12, 0, Math.PI * 2, 0, Math.PI * .5), felt(0x1f3a5c), -.03);
    const v = add(new THREE.CylinderGeometry(.11, .11, .012, 24, 1, false, Math.PI * .5, Math.PI), felt(0x1f3a5c), -.02); v.position.z = -.08; v.scale.set(1, 1, .9);
    add(new THREE.SphereGeometry(.016, 8, 6), felt(0x1f3a5c), .1);
  } else if (kind === 'cowboy') {
    add(new THREE.CylinderGeometry(.1, .125, .13, 20), felt(0x6a4426), .07);
    const brim = add(new THREE.LatheGeometry([[.11, 0], [.2, .005], [.27, .035], [.28, .045], [.27, .04], [.2, .015], [.11, .012]].map(([a, b]) => new THREE.Vector2(a, b)), 32), felt(0x6a4426), 0);
    brim.scale.set(1, 1, .82);
    add(new THREE.CylinderGeometry(.127, .127, .03, 20), mBelt(), .025);
  } else if (kind === 'crown') {
    const gold = ms('crownGold', () => new THREE.MeshStandardMaterial({ color: 0xd8b25a, metalness: 1, roughness: .2 }));
    const gem = ms('gem', () => new THREE.MeshStandardMaterial({ color: 0x9a0f22, roughness: .05, metalness: .2, emissive: 0x300008 }));
    const band = new THREE.CylinderGeometry(.13, .12, .07, 32, 1, true); add(band, gold, .035).material.side = THREE.DoubleSide;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, s = new THREE.Mesh(new THREE.ConeGeometry(.022, .07, 8), gold);
      s.position.set(Math.sin(a) * .125, .1, Math.cos(a) * .125); g.add(s);
      const b = new THREE.Mesh(new THREE.SphereGeometry(.011, 8, 6), gold); b.position.set(Math.sin(a) * .125, .14, Math.cos(a) * .125); g.add(b);
      if (i % 2 === 0) { const j = new THREE.Mesh(new THREE.SphereGeometry(.014, 8, 6), gem); j.position.set(Math.sin(a) * .132, .035, Math.cos(a) * .132); g.add(j); }
    }
  }
  return mergeByMaterial(g);
}

// ---------- fabrication d'un personnage ----------
let npcCount = 0;
export function makeAvatar(scene, { color = '#e94b3c', name = '', hat = 'none', level = 0, npc = false } = {}) {
  const g = new THREE.Group();
  const seed = hash(name) + (npc ? (npcCount++) * 7919 : 0), R = rng(seed);
  const skin = skinMat(SKINS[Math.floor(R() * SKINS.length)]), hair = hairMat(HAIRS[Math.floor(R() * HAIRS.length)]);
  const style = Math.floor(R() * 4);
  const body = new THREE.MeshStandardMaterial({ color, roughness: npc ? .55 : .68 });
  const sleeve = npc ? mShirt() : body, torsoMat = npc ? mShirt() : body;
  const M = (gm, m, p, parent) => { const o = new THREE.Mesh(gm, m); if (p) o.position.set(p[0], p[1], p[2]); o.castShadow = true; (parent || rig).add(o); return o; };

  const rig = new THREE.Group(); g.add(rig);
  // bassin et jambes (pivot à la hanche, genou articulé)
  M(cap(.15, .06, 16), mTrousers(), [0, .95, 0]).scale.set(1.04, 1, .7);
  if (npc) M(new THREE.CylinderGeometry(.176, .176, .045, 24), mBelt(), [0, 1.0, 0]).scale.set(1.1, 1, .78);
  const legs = [], knees = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * .1, .93, 0); rig.add(hip); legs.push(hip);
    M(cap(.085, .3), mTrousers(), [0, -.21, 0], hip);
    const knee = new THREE.Group(); knee.position.y = -.43; hip.add(knee); knees.push(knee);
    M(cap(.071, .32), mTrousers(), [0, -.2, 0], knee);
    const shoe = M(cap(.05, .14, 10), mShoes(), [0, -.45, -.05], knee); shoe.rotation.x = Math.PI / 2; shoe.scale.set(1.35, 1, .85);
  }
  // haut du corps (torse, bras, tête) : groupe à part pour la torsion pendant la marche
  const upper = new THREE.Group(); upper.position.y = .98; rig.add(upper);
  M(torsoGeo(!npc), torsoMat, [0, 0, 0], upper);
  if (npc) {
    M(vestGeo(), body, [0, 0, 0], upper);
    const v = M(vGeo(), mShirt(), [0, .36, -.146], upper); v.rotation.x = .1; v.scale.set(.9, 1, 1);
    for (const s of [-1, 1]) { const b = M(new THREE.ConeGeometry(.028, .07, 4), mBow(), [s * .03, .53, -.11], upper); b.rotation.z = s * Math.PI / 2; }
    M(sph(.014, 8, 6), mBow(), [0, .53, -.12], upper);
    for (const y of [.1, .19, .28]) M(sph(.011, 8, 6), mButton(), [0, y, -.128], upper);
  } else {
    const v = M(vGeo(), mShirt(), [0, .4, -.138], upper); v.rotation.x = .12;
    const tie = new THREE.Shape(); tie.moveTo(-.014, .12); tie.lineTo(.014, .12); tie.lineTo(.022, -.06); tie.lineTo(0, -.085); tie.lineTo(-.022, -.06); tie.closePath();
    const t = M(geo('tie', () => new THREE.ShapeGeometry(tie).rotateY(PI)), mTie(), [0, .41, -.1405], upper); t.rotation.x = .12;
    for (const y of [.06, .17]) M(sph(.011, 8, 6), mBelt(), [0, y, -.122], upper);
    M(new THREE.BoxGeometry(.05, .02, .01), mShirt(), [.085, .4, -.126], upper).rotation.y = -.35;
  }
  M(new THREE.CylinderGeometry(.05, .058, .11, 14), skin, [0, .62, -.005], upper);
  // bras (épaule et coude articulés)
  const arms = [], elbows = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * .218, .465, 0); sh.rotation.z = s * .06; upper.add(sh); arms.push(sh);
    M(cap(.058, .2), sleeve, [0, -.13, 0], sh).scale.set(1, 1, .95);
    const el = new THREE.Group(); el.position.y = -.29; sh.add(el); elbows.push(el);
    M(cap(.05, .2), sleeve, [0, -.12, 0], el);
    M(new THREE.CylinderGeometry(.052, .052, .03, 12), mShirt(), [0, -.245, 0], el);
    M(sph(.04, 12, 10), skin, [0, -.29, -.005], el).scale.set(.7, 1.2, .95);
  }
  // tête
  const head = new THREE.Group(); head.position.y = .72; upper.add(head);
  M(sph(.115, 28, 20), skin, [0, 0, 0], head).scale.set(.92, 1.13, 1.02);
  for (const s of [-1, 1]) {
    M(sph(.0155, 12, 8), mWhite(), [s * .039, .016, -.101], head).scale.set(1.2, .8, .6);
    M(sph(.0095, 10, 8), mEye(), [s * .039, .016, -.108], head).scale.set(1, 1.1, .6);
    const br = M(new THREE.BoxGeometry(.04, .008, .012), hair, [s * .04, .046, -.108], head); br.rotation.z = s * -.06;
    M(sph(.026, 10, 8), skin, [s * .104, .004, .006], head).scale.set(.42, 1, .72);
  }
  M(sph(.016, 10, 8), skin, [0, -.016, -.115], head).scale.set(.8, 1.25, .9);
  M(new THREE.BoxGeometry(.038, .006, .01), mLip(), [0, -.058, -.104], head);
  // cheveux : calotte + arrière (ouvert devant pour dégager le visage)
  const gap = style === 2 ? 2.0 : 1.7;
  M(geo('hairTop' + style, () => new THREE.SphereGeometry(.122, 24, 12, 0, PI2, 0, style === 3 ? PI * .36 : PI * .42)), hair, [0, .012, .006], head).scale.set(.9, 1.08, .98);
  if (style !== 3) M(geo('hairBack' + style, () => new THREE.SphereGeometry(.124, 24, 14, PI * 1.5 + gap / 2, PI2 - gap, PI * .3, style === 2 ? PI * .5 : PI * .3)), hair, [0, .006, .01], head).scale.set(.91, 1.1, .99);
  if (style === 2) { M(cap(.095, .12, 12), hair, [0, -.07, .06], head).scale.set(1.12, 1, .55); }
  if (style === 1) { const f = M(sph(.06, 12, 8), hair, [-.03, .088, -.07], head); f.scale.set(1.35, .42, .8); }
  if (style === 0 && R() < .4) { M(sph(.045, 12, 8), hair, [0, .075, .1], head); }
  const hatG = new THREE.Group(); hatG.position.y = .1; head.add(hatG);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTex(name, level, npc), transparent: true, depthWrite: false, fog: false }));
  tag.scale.set(npc ? 1.1 : 1.35, npc ? .206 : .253, 1); tag.position.y = 2.2; tag.renderOrder = 10; g.add(tag);
  const bub = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false })); bub.scale.set(2.6, .51, 1); bub.position.y = 2.62; bub.visible = false; bub.renderOrder = 11; g.add(bub);
  const held = new THREE.Group(); held.position.set(.3, .98, -.12); g.add(held);
  const splat = new THREE.Mesh(sph(.12, 12, 8), mPoo()); splat.position.set(0, .02, -.1); splat.scale.set(1.2, .7, .55); splat.visible = false; splat.userData.keep = true; head.add(splat);
  for (const b of [rig, ...legs, ...knees, upper, ...arms, ...elbows, head]) consolidate(b, body, skin, hair);

  g.userData = { body, legs, knees, arms, elbows, upper, head, rig, tag, bub, bubT: 0, hatG, hat: '', name, level, npc, held, splat, splatT: 0, w: 0, ph: R() * 6, skin, hair };
  setHat(g, hat);
  scene.add(g);
  return g;
}
export function setHat(av, kind) {
  const u = av.userData; if (u.hat === kind) return; u.hat = kind;
  u.hatG.clear(); if (kind && kind !== 'none') u.hatG.add(hatMesh(kind));
}
export function setName(av, name, level) {
  const u = av.userData; if (u.name === name && u.level === level) return;
  if (u.name !== name && !u.npc) { // teint et cheveux propres au pseudo
    const R = rng(hash(name)), sk = skinMat(SKINS[Math.floor(R() * SKINS.length)]), hr = hairMat(HAIRS[Math.floor(R() * HAIRS.length)]);
    recolor(av, sk.color, hr.color); u.skin = sk; u.hair = hr;
  }
  u.name = name; u.level = level; u.tag.material.map.dispose(); u.tag.material.map = nameTex(name, level, u.npc); u.tag.material.needsUpdate = true;
}
export function bubble(av, text) {
  const t = text.length > 44 ? text.slice(0, 42) + '…' : text, b = av.userData.bub;
  if (b.material.map) b.material.map.dispose();
  b.material.map = bubbleTex(t); b.material.needsUpdate = true;
  b.visible = true; av.userData.bubT = performance.now() + 6000;
}
// Marche : balancier des jambes avec flexion du genou, bras opposés, léger rebond et torsion du buste
export function animate(av, moving, now) {
  const u = av.userData;
  u.w += ((moving ? 1 : 0) - u.w) * .18;
  const w = u.w, ph = now / 105 + u.ph, s = Math.sin(ph), c = Math.cos(ph);
  for (let i = 0; i < 2; i++) {
    const k = i ? -1 : 1, si = s * k, ci = c * k;
    u.legs[i].rotation.x = si * .5 * w;
    u.knees[i].rotation.x = -(Math.max(0, ci) * .85 + .05) * w;
    u.arms[i].rotation.x = -si * .42 * w;
    u.elbows[i].rotation.x = .12 + (Math.max(0, si) * .35) * w;
  }
  const breathe = Math.sin(now / 900 + u.ph) * .004;
  u.rig.position.y = (Math.abs(c) * .035 - .02) * w;
  u.upper.rotation.y = s * .07 * w; u.upper.rotation.x = .03 * w; u.upper.position.y = .98 + breathe;
  u.head.rotation.y = -s * .05 * w;
  if (u.bub.visible && now > u.bubT) u.bub.visible = false;
  if (u.splat.visible && now > u.splatT) u.splat.visible = false;
}
export function splatOn(av) { av.userData.splat.visible = true; av.userData.splatT = performance.now() + 6000; }
