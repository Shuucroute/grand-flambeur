// Personnages (joueurs et croupiers) au style cartoon
import * as THREE from 'three';

let grad;
export function toonGradient() {
  if (grad) return grad;
  const d = new Uint8Array([110, 175, 235, 255]);
  grad = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
  return grad;
}
const cache = {};
export const T = c => cache[c] || (cache[c] = new THREE.MeshToonMaterial({ color: c, gradientMap: toonGradient() }));

// Contour noir façon dessin animé (coque inversée)
let inkMat;
export function ink(mesh, k = 1.07) {
  inkMat = inkMat || new THREE.MeshBasicMaterial({ color: 0x14070b, side: THREE.BackSide });
  const o = new THREE.Mesh(mesh.geometry, inkMat); o.scale.setScalar(k); o.raycast = () => {}; mesh.add(o); return mesh;
}

export function tex(text, o = {}) {
  const w = o.w || 512, h = o.h || 128, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  if (o.bg) { x.fillStyle = o.bg; x.beginPath(); if (x.roundRect) x.roundRect(4, 4, w - 8, h - 8, Math.min(40, h / 3)); else x.rect(4, 4, w - 8, h - 8); x.fill(); }
  let font = o.font || '64px Limelight, Georgia, serif', size = +font.match(/(\d+)px/)[1]; x.font = font;
  while (x.measureText(text).width > w - 30 && size > 10) { size -= 2; font = font.replace(/\d+px/, size + 'px'); x.font = font; }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  if (o.glow) { x.shadowColor = o.glow; x.shadowBlur = 18; }
  if (o.stroke) { x.lineWidth = 8; x.strokeStyle = o.stroke; x.strokeText(text, w / 2, h / 2 + 2); }
  x.fillStyle = o.fg || '#f2c14e'; x.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const nameTex = (n, lvl) => tex(n + (lvl ? '  ·  ' + lvl : ''), { w: 320, h: 64, font: '700 34px Barlow, sans-serif', fg: '#fff', bg: 'rgba(10,3,6,.7)' });

function hatMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'top') {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .34, 16), T(0x151515)); a.position.y = .17; g.add(a);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, .04, 16), T(0x151515)); g.add(b);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.225, .225, .06, 16), T(0xb3172a)); c.position.y = .05; g.add(c);
  } else if (kind === 'cap') {
    const a = new THREE.Mesh(new THREE.SphereGeometry(.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), T(0x2a6fd6)); g.add(a);
    const v = new THREE.Mesh(new THREE.BoxGeometry(.34, .03, .26), T(0x2a6fd6)); v.position.set(0, .01, -.3); g.add(v);
  } else if (kind === 'cowboy') {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(.2, .26, .26, 16), T(0x8a5a2a)); a.position.y = .13; g.add(a);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .04, 20), T(0x8a5a2a)); g.add(b);
  } else if (kind === 'crown') {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(.25, .22, .2, 10, 1, true), T(0xf2c14e)); a.material.side = THREE.DoubleSide; a.position.y = .1; g.add(a);
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(.05, .14, 6), T(0xf2c14e)); const t = i / 5 * Math.PI * 2; s.position.set(Math.sin(t) * .24, .26, Math.cos(t) * .24); g.add(s); }
  }
  g.children.forEach(m => { if (m.isMesh && kind !== 'crown') ink(m, 1.06); });
  return g;
}

export function makeAvatar(scene, { color = '#e94b3c', name = '', hat = 'none', level = 0, npc = false } = {}) {
  const g = new THREE.Group();
  const body = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
  // jambes (pivot à la hanche) avec chaussures
  const legs = []; for (const s of [-1, 1]) {
    const l = new THREE.Group(); l.position.set(s * .14, .74, 0); g.add(l); legs.push(l);
    const m = ink(new THREE.Mesh(new THREE.CapsuleGeometry(.12, .42, 4, 10), T(0x22232b))); m.position.y = -.33; l.add(m);
    const sh = ink(new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 8), T(0x120c0c))); sh.scale.set(1, .6, 1.5); sh.position.set(0, -.68, -.06); l.add(sh);
  }
  const torso = ink(new THREE.Mesh(new THREE.CapsuleGeometry(.3, .45, 6, 14), body), 1.05); torso.position.y = 1.15; torso.scale.z = .75; g.add(torso);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(.305, .305, .07, 20), T(0x1a1214)); belt.position.y = .86; belt.scale.z = .76; g.add(belt);
  // bras (pivot à l'épaule) avec mains
  const arms = []; for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * .42, 1.42, 0); g.add(a); arms.push(a);
    const m = ink(new THREE.Mesh(new THREE.CapsuleGeometry(.09, .42, 4, 10), body)); m.position.y = -.27; a.add(m);
    const h = ink(new THREE.Mesh(new THREE.SphereGeometry(.1, 10, 8), T(0xf1c7a0))); h.position.y = -.58; a.add(h);
  }
  const head = ink(new THREE.Mesh(new THREE.SphereGeometry(.3, 24, 16), T(0xf1c7a0)), 1.05); head.position.y = 1.86; g.add(head);
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), T(0xffffff)); w.scale.set(1, 1.15, .5); w.position.set(s * .11, 1.93, -.26); g.add(w);
    const e = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), T(0x111111)); e.position.set(s * .11, 1.925, -.295); g.add(e);
    const br = new THREE.Mesh(new THREE.BoxGeometry(.11, .025, .03), T(0x3a2418)); br.position.set(s * .11, 2.03, -.27); br.rotation.z = s * -.18; g.add(br);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), T(0xe9b994)); ear.scale.set(.5, 1, .8); ear.position.set(s * .3, 1.87, 0); g.add(ear);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), T(0xe0a888)); nose.position.set(0, 1.85, -.31); g.add(nose);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(.07, .014, 6, 12, Math.PI), T(0x5a1a1a)); mouth.position.set(0, 1.76, -.285); mouth.rotation.set(-.25, 0, Math.PI); g.add(mouth);
  if (npc) {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(.22, .34, .04), T(0xf6f2ea)); sh.position.set(0, 1.3, -.23); g.add(sh);
    const bow = new THREE.Mesh(new THREE.BoxGeometry(.22, .08, .05), T(0xb3172a)); bow.position.set(0, 1.5, -.26); g.add(bow);
    const kn = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), T(0x8a0f1e)); kn.position.set(0, 1.5, -.29); g.add(kn);
  }
  const hatG = new THREE.Group(); hatG.position.y = 2.1; g.add(hatG);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTex(name, level), transparent: true, depthWrite: false }));
  tag.scale.set(1.6, .32, 1); tag.position.y = 2.68; g.add(tag);
  const bub = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); bub.scale.set(3.4, .62, 1); bub.position.y = 3.35; bub.visible = false; g.add(bub);
  const held = new THREE.Group(); held.position.set(.45, .95, -.2); g.add(held);
  const splat = new THREE.Mesh(new THREE.SphereGeometry(.18, 8, 6), T(0x5a3a1a)); splat.position.set(0, 1.95, -.22); splat.scale.set(1.4, .8, .6); splat.visible = false; g.add(splat);
  g.userData = { body, legs, arms, tag, bub, bubT: 0, hatG, hat: '', name, level, held, splat, splatT: 0 };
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
  u.name = name; u.level = level; u.tag.material.map.dispose(); u.tag.material.map = nameTex(name, level); u.tag.material.needsUpdate = true;
}
export function bubble(av, text) {
  const t = text.length > 44 ? text.slice(0, 42) + '…' : text, b = av.userData.bub;
  if (b.material.map) b.material.map.dispose();
  b.material.map = tex(t, { w: 640, h: 110, font: '600 40px Barlow, sans-serif', fg: '#111', bg: '#fff' }); b.material.needsUpdate = true;
  b.visible = true; av.userData.bubT = performance.now() + 6000;
}
export function animate(av, moving, now) {
  const u = av.userData, s = moving ? Math.sin(now / 110) : 0;
  u.legs[0].rotation.x = s * .6; u.legs[1].rotation.x = -s * .6;
  u.arms[0].rotation.x = -s * .5; u.arms[1].rotation.x = s * .5;
  if (u.bub.visible && now > u.bubT) u.bub.visible = false;
  if (u.splat.visible && now > u.splatT) u.splat.visible = false;
}
export function splatOn(av) { av.userData.splat.visible = true; av.userData.splatT = performance.now() + 6000; }
