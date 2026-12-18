// Le décor : la rue, le casino, le salon VIP
import * as THREE from 'three';
import { T, tex, makeAvatar, ink } from './avatar.js';
import { RSEGS, FSEGS, drawWheel } from './wheels.js';
import { rnd } from './util.js';

export function buildWorld(scene) {
  const W = { solids: [], stations: [], cars: [], litter: [], pigeons: [], poops: [], npcs: [], spin: [] };
  const addSolid = (x, z, w, d, tag) => { const s = { x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2, tag }; W.solids.push(s); return s; };
  const box = (w, h, d, col, x, y, z, solid, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || T(col)); m.position.set(x, y, z); scene.add(m); if (solid) addSolid(x, z, w, d); return m; };
  const cyl = (rt, rb, h, col, x, y, z, seg, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 24), mat || T(col)); m.position.set(x, y, z); scene.add(m); return m; };
  const plane = (w, d, col, x, z, y, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat || T(col)); m.rotation.x = -Math.PI / 2; m.position.set(x, y || 0, z); scene.add(m); return m; };
  const label = (text, x, y, z, sx = 5) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(text, { fg: '#f2c14e', glow: '#ff9a2a', stroke: '#2a0710' }), transparent: true, depthWrite: false })); s.scale.set(sx, sx / 4, 1); s.position.set(x, y, z); scene.add(s); return s; };
  const station = (x, z, r, label, id, extra) => W.stations.push({ x, z, r, label, id, ...(extra || {}) });
  const npc = (x, z, name, rot = Math.PI, color = '#151515', hat = 'none') => { const a = makeAvatar(scene, { color, name, npc: true, hat }); a.position.set(x, 0, z); a.rotation.y = rot; W.npcs.push(a); return a; };
  const basic = c => new THREE.MeshBasicMaterial({ color: c });
  const chips = (x, z, col = 0xd8283c) => { for (let i = 0; i < 4; i++) cyl(.13, .13, .05, col, x, .95 + i * .055, z, 14); cyl(.135, .135, .02, 0xffffff, x, .95 + 3 * .055 + .03, z, 14); };

  // ---- ciel et lumières ----
  scene.background = new THREE.Color(0x0d1033); scene.fog = new THREE.Fog(0x0d1033, 40, 110);
  scene.add(new THREE.HemisphereLight(0xc4c2e8, 0x4a2028, 1.05));
  const moon = new THREE.DirectionalLight(0xdfe2ff, 1.0); moon.position.set(-20, 40, 30); scene.add(moon);
  { // étoiles et lune
    const n = 500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, e = .12 + Math.random() * 1.2, r = 150; pos.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r], i * 3); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xfff4d6, size: 1.1, sizeAttenuation: false, fog: false })));
    const mo = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff1c8, fog: false })); mo.position.set(-60, 70, 120); scene.add(mo);
  }
  for (const p of [[-8, 6.2, -9], [8, 6.2, -9], [0, 6.2, -21], [15, 5.5, -24]]) {
    const l = new THREE.PointLight(0xffd59a, 40, 28, 1.6); l.position.set(...p); scene.add(l);
    const ch = new THREE.Mesh(new THREE.SphereGeometry(.45, 16, 12), basic(0xffe6a8)); ch.position.set(p[0], 6.5, p[2]); scene.add(ch);
  }
  const doorL = new THREE.PointLight(0xff9a4a, 30, 20, 1.6); doorL.position.set(0, 5, 3); scene.add(doorL);

  // ---- sol, rue, trottoirs ----
  plane(180, 180, 0x23262f, 0, 0, -.02);
  plane(96, 9.5, 0x4a4e5a, 0, 4.25, 0);
  plane(96, 10, 0x1b1c22, 0, 14, .005);
  plane(96, 4, 0x4a4e5a, 0, 21, 0);
  for (let x = -44; x < 46; x += 5) box(2.4, .02, .18, 0xe8e2c8, x, .02, 14);
  box(96, .1, .25, 0x8a8c96, 0, .05, 9.05); box(96, .1, .25, 0x8a8c96, 0, .05, 18.95);
  for (let x = -46; x < 48; x += 2.5) { box(.04, .004, 9.4, 0x3e414c, x, .003, 4.3); box(.04, .004, 3.9, 0x3e414c, x, .003, 21); }
  for (let x = -3.2; x <= 3.2; x += 1.2) box(.5, .02, 9.6, 0xe8e2c8, x, .015, 14);
  // pelouses (avec des cacas)
  for (const [x, z] of [[-22, 3.5], [22, 3.5]]) { plane(10, 4, 0x3d8a3a, x, z, .01); }
  // immeubles en face
  const wcv = document.createElement('canvas'); wcv.width = 64; wcv.height = 128;
  { const x = wcv.getContext('2d'); x.fillStyle = '#2a2540'; x.fillRect(0, 0, 64, 128); for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) { x.fillStyle = Math.random() < .45 ? '#ffcf6e' : '#3b3658'; x.fillRect(4 + i * 15, 4 + j * 15, 9, 10); } }
  [[-36, 14, 18, 0x3a3555], [-18, 12, 24, 0x2d3a55], [0, 14, 14, 0x553a3a], [18, 12, 20, 0x3a5545], [36, 14, 26, 0x45355a]].forEach(([x, w, h]) => {
    const t = new THREE.CanvasTexture(wcv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 6, h / 10); t.colorSpace = THREE.SRGBColorSpace;
    box(w, h, 8, 0, x, h / 2, 28, false, new THREE.MeshBasicMaterial({ map: t }));
  });

  // ---- bâtiment du casino ----
  const wall = T(0x7a1d33), trim = T(0xd9a441);
  box(17, 7, .6, 0, -11.5, 3.5, 0, true, wall); box(17, 7, .6, 0, 11.5, 3.5, 0, true, wall); box(6, 2.2, .6, 0, 0, 5.9, 0, false, wall);
  box(.6, 7, 30, 0, -20, 3.5, -15, true, wall); box(.6, 7, 30, 0, 20, 3.5, -15, true, wall); box(40.6, 7, .6, 0, 0, 3.5, -30, true, wall);
  box(41, .5, .9, 0, 0, 7.1, 0, false, trim); box(.4, 4.8, .9, 0, -3.2, 2.4, 0, false, trim); box(.4, 4.8, .9, 0, 3.2, 2.4, 0, false, trim);
  box(40.6, .3, 30.6, 0x1a0710, 0, 7.3, -15);
  for (let x = -18; x <= 18; x += 6) if (Math.abs(x) > 4) box(.5, 7, .3, 0, x, 3.5, .35, false, trim);
  // lambris et appliques à l'intérieur
  const wains = T(0x4a0e1e), rail = T(0xd9a441);
  for (const [x, z, w, d] of [[-19.66, -15, .06, 29.3], [19.66, -15, .06, 29.3], [0, -29.66, 39.3, .06], [-11.5, -.34, 16.6, .06], [11.5, -.34, 16.6, .06]]) {
    box(w, 1, d, 0, x, .5, z, false, wains);
    box(w ? w + .04 : w, .08, d + .04, 0, x, 1.02, z, false, rail);
  }
  const sconce = (x, z, ry) => {
    const g = new THREE.Group(); g.position.set(x, 4.3, z); g.rotation.y = ry; scene.add(g);
    const pl = new THREE.Mesh(new THREE.BoxGeometry(.35, .6, .06), rail); g.add(pl);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 8), basic(0xffe2a0)); gl.position.set(0, .12, .2); g.add(gl);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.2, .08, .18, 12), rail); cup.position.set(0, -.04, .2); g.add(cup);
  };
  for (const z of [-8, -14, -20, -26]) { sconce(-19.68, z, Math.PI / 2); if (z > -16) sconce(19.68, z - 1, -Math.PI / 2); }
  for (const x of [-16, -8, 6]) sconce(x, -29.66, 0);
  // tapis
  const ccv = document.createElement('canvas'); ccv.width = ccv.height = 128;
  { const x = ccv.getContext('2d'); x.fillStyle = '#6e1222'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#b8863a'; x.lineWidth = 4; x.beginPath(); x.moveTo(64, 6); x.lineTo(122, 64); x.lineTo(64, 122); x.lineTo(6, 64); x.closePath(); x.stroke(); x.fillStyle = '#3a0a16'; x.beginPath(); x.arc(64, 64, 12, 0, 7); x.fill(); }
  const ct = new THREE.CanvasTexture(ccv); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(26, 20); ct.colorSpace = THREE.SRGBColorSpace;
  plane(39.4, 29.4, 0, 0, -15, .01, new THREE.MeshToonMaterial({ map: ct }));
  plane(4, 9, 0xc0182b, 0, 4.5, .012);
  // enseigne
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.4), new THREE.MeshBasicMaterial({ map: tex('Le Grand Flambeur', { w: 1024, h: 160, font: '110px Limelight, Georgia, serif', fg: '#ffe08a', glow: '#ff4a6a', bg: '#1a0610' }), transparent: true }));
  sign.position.set(0, 8.6, .4); scene.add(sign);
  W.bulbs = [];
  for (let i = 0; i < 14; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), basic(i % 2 ? 0xffe08a : 0xff6a5a)); b.position.set(-3.2 + i * (6.4 / 13), 4.95, .5); scene.add(b); W.bulbs.push(b); }
  for (const [x, z] of [[-4.5, -6], [4.5, -6], [-4.5, -19], [4.5, -19]]) { cyl(.45, .5, 7, 0, x, 3.5, z, 16, trim); addSolid(x, z, 1, 1); }
  // plantes
  for (const [x, z] of [[-18.8, -1.2], [18.8, -1.2]]) { cyl(.4, .3, .8, 0x6b3e1f, x, .4, z); const f = new THREE.Mesh(new THREE.SphereGeometry(.7, 10, 8), T(0x2f8a3a)); f.position.set(x, 1.3, z); scene.add(f); addSolid(x, z, .9, .9); }

  // ---- guichet ----
  box(6.4, 1.2, 1.2, 0x6b3e1f, -14, .6, -6, true); box(6.4, .1, 1.3, 0xd9a441, -14, 1.25, -6);
  box(6.4, 1.5, .06, 0, -14, 2.05, -5.7, false, new THREE.MeshBasicMaterial({ color: 0xaad4ff, transparent: true, opacity: .2 }));
  box(6.4, 3, .3, 0x3a0c16, -14, 1.5, -9.2, true);
  npc(-14, -7.4, 'Guichetier', Math.PI, '#2c3e66', 'top');
  label('Guichet', -14, 3.9, -6, 4.5);
  station(-14, -4.6, 2.4, 'échanger tes billets au guichet', 'guichet');

  // ---- garde-robe et classement (près de l'entrée) ----
  box(.4, 2.6, 2.4, 0x3a0c16, -19.5, 1.3, -2.6, true);
  const mir = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2), new THREE.MeshBasicMaterial({ color: 0xbcd8ff })); mir.position.set(-19.28, 1.4, -2.6); mir.rotation.y = Math.PI / 2; scene.add(mir);
  label('Garde-robe', -18.6, 3.2, -2.6, 3.6);
  station(-18.2, -2.6, 2, 'ouvrir la garde-robe (tenue, chapeau, progression)', 'wardrobe');
  W.boardCanvas = document.createElement('canvas'); W.boardCanvas.width = 512; W.boardCanvas.height = 640;
  W.boardTex = new THREE.CanvasTexture(W.boardCanvas); W.boardTex.colorSpace = THREE.SRGBColorSpace;
  const bm = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4), new THREE.MeshBasicMaterial({ map: W.boardTex })); bm.position.set(19.68, 3, -3); bm.rotation.y = -Math.PI / 2; scene.add(bm);
  box(.2, 4.3, 3.5, 0xd9a441, 19.8, 3, -3);

  // ---- tickets à gratter ----
  box(1.6, 1.2, 1, 0x2a6fd6, -19.1, .6, -11, true); box(1.6, .9, 1, 0xf2c14e, -19.1, 1.65, -11);
  label('Grattage', -17.8, 3, -11, 3.4);
  station(-17.6, -11, 1.8, 'acheter un ticket à gratter', 'scratch');

  // ---- roulette ----
  box(5.9, .85, 3.6, 0x5a3417, -9, .42, -14, true); box(5.5, .08, 3.2, 0x11613f, -9, .88, -14);
  const rcv = document.createElement('canvas'); rcv.width = rcv.height = 512; drawWheel(rcv, RSEGS, 0, .5);
  const rtx = new THREE.CanvasTexture(rcv); rtx.colorSpace = THREE.SRGBColorSpace;
  W.spin.push([cyl(1, 1, .25, 0, -10.9, 1, -14, 32, [T(0x5a3417), new THREE.MeshToonMaterial({ map: rtx }), T(0x5a3417)]), .8]);
  box(6, .1, .12, 0xd9a441, -9, .9, -12.2); box(6, .1, .12, 0xd9a441, -9, .9, -15.8); box(.12, .1, 3.7, 0xd9a441, -11.95, .9, -14); box(.12, .1, 3.7, 0xd9a441, -6.05, .9, -14);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) box(.42, .01, .5, 0, -9.2 + c * .5, .925, -14.6 + r * .55, false, new THREE.MeshBasicMaterial({ color: 0xe8e2c8, wireframe: true }));
  npc(-9, -16.6, 'Croupier'); label('Roulette', -9, 3.6, -14);
  station(-9, -14, 4, 'jouer à la roulette', 'roulette');

  // ---- blackjack ----
  cyl(2.3, 2.3, .85, 0x5a3417, -1, .42, -11.5, 32); cyl(2.1, 2.1, .08, 0x11613f, -1, .88, -11.5, 32); addSolid(-1, -11.5, 4.2, 4.2);
  { const rim = new THREE.Mesh(new THREE.TorusGeometry(2.2, .1, 8, 48), T(0x3a1f0c)); rim.rotation.x = Math.PI / 2; rim.position.set(-1, .9, -11.5); scene.add(rim);
    const ln = new THREE.Mesh(new THREE.TorusGeometry(1.45, .02, 4, 48, Math.PI), T(0xd9a441)); ln.rotation.x = Math.PI / 2; ln.position.set(-1, .93, -11.5); scene.add(ln); }
  chips(-1.4, -12.9); chips(-.6, -12.9, 0x2a6fd6);
  npc(-1, -14.2, 'Croupière', Math.PI, '#151515'); label('Blackjack', -1, 3.5, -11.5);
  station(-1, -11.5, 3.6, 'jouer au blackjack', 'blackjack');

  // ---- poker ----
  const pk = cyl(2.4, 2.4, .85, 0x5a3417, 8, .42, -12, 32); pk.scale.x = 1.4;
  const pf = cyl(2.2, 2.2, .08, 0x11613f, 8, .88, -12, 32); pf.scale.x = 1.4; addSolid(8, -12, 6.4, 4.4);
  { const rim = new THREE.Mesh(new THREE.TorusGeometry(2.3, .1, 8, 48), T(0x3a1f0c)); rim.rotation.x = Math.PI / 2; rim.scale.x = 1.4; rim.position.set(8, .9, -12); scene.add(rim); }
  for (let i = 0; i < 5; i++) { const cd = box(.32, .01, .44, 0xfdfaf3, 7 + i * .5, .93, -12); cd.rotation.y = (i - 2) * .03; }
  chips(8, -13.2, 0xd8283c); chips(8.4, -13.2, 0x151515);
  npc(8, -14.9, 'Croupier'); label('Poker', 8, 3.7, -12);
  station(8, -12, 4.4, 's\'asseoir au poker', 'poker');

  // ---- machines à sous ----
  const slotTex = () => { const c = document.createElement('canvas'); c.width = 256; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, 256, 160); ['7', '★', '7'].forEach((s, i) => { x.fillStyle = '#fdfaf3'; x.fillRect(12 + i * 80, 30, 72, 100); x.fillStyle = '#d8283c'; x.font = '700 56px Barlow, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 48 + i * 80, 82); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const st = slotTex();
  const slot = (x, z, rot, vip, i) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
    const m = (geo, mat, px, py, pz) => { const o = new THREE.Mesh(geo, mat); o.position.set(px, py, pz); g.add(o); };
    m(new THREE.BoxGeometry(1.4, 2.3, 1.3), T(vip ? 0x151515 : i % 2 ? 0xb3172a : 0x7a1fa0), 0, 1.15, 0);
    m(new THREE.BoxGeometry(1.4, .35, 1.3), basic(vip ? 0xf2c14e : i % 2 ? 0xffd24a : 0x4fd2ff), 0, 2.5, 0);
    m(new THREE.PlaneGeometry(.95, .6), new THREE.MeshBasicMaterial({ map: st }), 0, 1.65, -.66);
    addSolid(x, z, 1.4, 1.4);
  };
  [-4, -7, -10].forEach((z, i) => { slot(19.1, z, -Math.PI / 2, false, i); station(17.6, z, 1.6, 'jouer à la machine à sous', 'slots'); });
  label('Machines à sous', 17.5, 4.2, -7, 6);

  // ---- roue de la fortune ----
  const fcv = document.createElement('canvas'); fcv.width = fcv.height = 512; drawWheel(fcv, FSEGS, 0, .22);
  const ftx = new THREE.CanvasTexture(fcv); ftx.colorSpace = THREE.SRGBColorSpace;
  const fm = cyl(3, 3, .3, 0, -1, 3.9, -29.4, 48, [T(0xd9a441), new THREE.MeshToonMaterial({ map: ftx }), T(0xd9a441)]); fm.rotation.x = Math.PI / 2;
  W.spin.push([fm, .15]);
  box(.5, .7, .3, 0xffffff, -1, 7.1, -29.1); box(3, .6, 2, 0x3a0c16, -1, .3, -27.6, true);
  station(-1, -25.8, 2.6, 'lancer la roue de la fortune', 'fortune');

  // ---- dés ----
  box(3.8, .85, 2.6, 0x5a3417, -9, .42, -23, true); box(3.4, .08, 2.2, 0x1d3f7a, -9, .88, -23);
  for (let i = 0; i < 3; i++) { const d = box(.25, .25, .25, 0xfdfaf3, -9.4 + i * .4, 1.05, -23); d.rotation.y = i; }
  npc(-9, -25, 'Croupier'); label('Dés', -9, 3.4, -23, 3);
  station(-9, -23, 3, 'jouer aux dés', 'dice');

  // ---- plus ou moins ----
  cyl(1.2, 1.2, .85, 0x5a3417, 3.5, .42, -22, 24); cyl(1.05, 1.05, .08, 0x11613f, 3.5, .88, -22, 24); addSolid(3.5, -22, 2.2, 2.2);
  npc(3.5, -23.8, 'Croupière'); label('Plus ou moins', 3.5, 3.2, -22, 4.5);
  station(3.5, -22, 2.6, 'jouer au plus ou moins', 'hilo');

  // ---- bar ----
  box(7, 1.1, 1.2, 0x4a2a14, -15.5, .55, -27, true); box(7.2, .08, 1.4, 0xd9a441, -15.5, 1.14, -27); box(7, 3.5, .4, 0x2a0a12, -15.5, 1.75, -29.5);
  for (let i = 0; i < 12; i++) cyl(.08, .1, .45, 0, -18.6 + i * .55, 2.3 + (i % 2) * .8, -29.2, 8, basic([0x3fb06b, 0xd8a03a, 0x7a2a2a, 0x5aa0ff][i % 4]));
  npc(-15.5, -28.4, 'Barman', Math.PI, '#f0f0f0'); label('Bar', -15.5, 3.6, -27, 3);
  station(-15.5, -25.6, 2.4, 'commander au bar', 'bar');

  // ---- salon VIP (coin arrière droit) ----
  const rope = (x1, z1, x2, z2) => { const l = Math.hypot(x2 - x1, z2 - z1), m = new THREE.Mesh(new THREE.BoxGeometry(l, .08, .08), T(0xb3172a)); m.position.set((x1 + x2) / 2, .9, (z1 + z2) / 2); m.rotation.y = -Math.atan2(z2 - z1, x2 - x1); scene.add(m); };
  for (const [x, z] of [[12, -17], [16, -17], [19.7, -17], [12, -21], [12, -25.5], [12, -29.7]]) cyl(.08, .12, 1, 0xd9a441, x, .5, z, 8);
  rope(12, -17, 16, -17); rope(16, -17, 19.7, -17); rope(12, -21, 12, -25.5); rope(12, -25.5, 12, -29.7);
  addSolid(15.85, -17, 7.7, .3); addSolid(12, -23.3, .3, 4.6); addSolid(12, -27.6, .3, 4.2);
  W.vipGate = addSolid(12, -19, .3, 3.8, 'vip');
  { const vc = document.createElement('canvas'); vc.width = vc.height = 64; const x = vc.getContext('2d'); x.fillStyle = '#16100c'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#8a6a2a'; x.lineWidth = 2; x.strokeRect(6, 6, 52, 52); x.fillStyle = '#b8863a'; x.beginPath(); x.arc(32, 32, 4, 0, 7); x.fill();
    const vt = new THREE.CanvasTexture(vc); vt.wrapS = vt.wrapT = THREE.RepeatWrapping; vt.repeat.set(6, 10); vt.colorSpace = THREE.SRGBColorSpace;
    plane(7.6, 12.6, 0, 15.9, -23.4, .015, new THREE.MeshToonMaterial({ map: vt, gradientMap: T(0).gradientMap })); }
  { const ar = new THREE.Mesh(new THREE.TorusGeometry(1.9, .12, 8, 32, Math.PI), T(0xd9a441)); ar.position.set(12, 2.6, -19); ar.rotation.y = Math.PI / 2; scene.add(ar); }
  npc(11.2, -19, 'Videur', -Math.PI / 2, '#151515');
  label('Salon VIP', 12, 5.1, -19, 4);
  station(10.5, -19, 1.6, 'parler au videur du salon VIP', 'vipgate');
  slot(19.1, -21, -Math.PI / 2, true, 0); station(17.6, -21, 1.6, 'jouer à la machine VIP (mises x10)', 'slotsvip', { vip: 1 });
  slot(19.1, -24, -Math.PI / 2, true, 1); station(17.6, -24, 1.6, 'jouer à la machine VIP (mises x10)', 'slotsvip', { vip: 1 });
  box(2, 2.6, 2, 0x1c2140, 16, 1.3, -28.4, true); box(2.1, .12, 2.1, 0xd9a441, 16, 2.62, -28.4);
  { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshBasicMaterial({ map: tex('x2,47', { w: 256, h: 180, font: '90px Limelight, Georgia, serif', fg: '#ffd978', bg: '#0b0d26' }) })); s.position.set(16, 1.4, -27.38); scene.add(s); }
  { const rk = new THREE.Group(); rk.position.set(16, 2.7, -28.4); scene.add(rk);
    const bd = ink(new THREE.Mesh(new THREE.CylinderGeometry(.32, .38, 1.3, 16), T(0xeeeeee))); bd.position.y = .85; rk.add(bd);
    const nz = ink(new THREE.Mesh(new THREE.ConeGeometry(.32, .6, 16), T(0xd8283c))); nz.position.y = 1.8; rk.add(nz);
    const wd = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .05, 14), T(0x3fb0ff)); wd.rotation.x = Math.PI / 2; wd.position.set(0, 1.05, .33); rk.add(wd);
    for (let i = 0; i < 3; i++) { const f = ink(new THREE.Mesh(new THREE.BoxGeometry(.05, .45, .35), T(0xd8283c))); const a = i / 3 * Math.PI * 2; f.position.set(Math.sin(a) * .36, .32, Math.cos(a) * .36); f.rotation.y = a; rk.add(f); } }
  label('La Fusée', 16, 4.8, -28.4, 3.6);
  station(16, -26.6, 2, 'jouer à la Fusée', 'rocket', { vip: 1 });
  for (const [x, z] of [[13.6, -27.5], [13.6, -23]]) { box(1.2, .5, 2.4, 0x6a1028, x, .25, z, true); box(.3, .6, 2.4, 0x6a1028, x - .45, .7, z); box(1.2, .08, 2.5, 0xd9a441, x, .04, z); for (const dz of [-1.15, 1.15]) box(1.1, .35, .22, 0x6a1028, x + .05, .6, z + dz); }

  // ---- dehors : lampadaires ----
  for (const x of [-30, -14, 14, 30]) { cyl(.1, .12, 5, 0x2a2a2a, x, 2.5, 8.6, 8); const h = new THREE.Mesh(new THREE.SphereGeometry(.35, 12, 8), basic(0xffe6a8)); h.position.set(x, 5.1, 8.6); scene.add(h); addSolid(x, 8.6, .3, .3); }
  for (const x of [-14, 14]) { const l = new THREE.PointLight(0xffd59a, 30, 24, 1.6); l.position.set(x, 4.8, 8.6); scene.add(l); }

  // ---- panneau des petits boulots ----
  const jb = document.createElement('canvas'); jb.width = 512; jb.height = 384;
  { const x = jb.getContext('2d'); x.fillStyle = '#f6ead4'; x.fillRect(0, 0, 512, 384); x.strokeStyle = '#5a3417'; x.lineWidth = 10; x.strokeRect(5, 5, 502, 374); x.fillStyle = '#2a0710'; x.font = '44px Limelight, Georgia, serif'; x.textAlign = 'center'; x.fillText('Petits boulots', 256, 58); x.font = '600 25px Barlow, sans-serif'; x.textAlign = 'left';
    ['Ramasser les déchets : 3 $', 'Chasser un pigeon : 2 $', 'Faire la statue : 2 $ / s', 'Laver une voiture : 25 $ (niv. 2)', 'Ramasser un caca : 1 $ (niv. 3)', 'Tourner la pancarte : 1 $ / tour (niv. 4)', 'Tenir la porte : 8 $ / client (niv. 5)'].forEach((t, i) => x.fillText('·  ' + t, 34, 100 + i * 40)); }
  label('Tiens la porte', 4.3, 3.6, 1.6, 4);
  { const mk = new THREE.Mesh(new THREE.RingGeometry(.45, .6, 24), new THREE.MeshBasicMaterial({ color: 0xf2c14e })); mk.rotation.x = -Math.PI / 2; mk.position.set(4.3, .03, 1.3); scene.add(mk); }
  const jt = new THREE.CanvasTexture(jb); jt.colorSpace = THREE.SRGBColorSpace;
  box(.15, 2.6, .15, 0x5a3417, -9.4, 1.3, 6); box(.15, 2.6, .15, 0x5a3417, -6.6, 1.3, 6);
  const jbm = new THREE.Mesh(new THREE.PlaneGeometry(3, 2.25), new THREE.MeshBasicMaterial({ map: jt })); jbm.position.set(-8, 2.2, 6.05); scene.add(jbm); addSolid(-8, 6, 2.8, .3);

  // ---- voitures à laver ----
  [[-20, 11.6, 0xc0182b], [-6, 11.6, 0x2a6fd6], [20, 11.6, 0x1f9a5a], [8, 16.4, 0xe0a020]].forEach(([x, z, c]) => {
    const g = new THREE.Group(), mat = new THREE.MeshToonMaterial({ color: c, gradientMap: T(0).gradientMap });
    const b = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1, 1.9), mat); b.position.y = .75; g.add(b);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, .8, 1.7), mat); cab.position.set(-.2, 1.6, 0); g.add(cab);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(2.24, .55, 1.72), T(0x22303a)); gl.position.set(-.2, 1.62, 0); gl.scale.set(.98, .9, 1.01); g.add(gl);
    for (const s of [-1, 1]) { const bp = new THREE.Mesh(new THREE.BoxGeometry(.18, .22, 1.95), T(0x9aa0a8)); bp.position.set(s * 2.12, .42, 0); g.add(bp); }
    for (const wz of [-.6, .6]) { const hl = new THREE.Mesh(new THREE.BoxGeometry(.06, .2, .34), basic(0xfff1b8)); hl.position.set(2.11, .9, wz); g.add(hl); const tl = new THREE.Mesh(new THREE.BoxGeometry(.06, .18, .3), basic(0xd8283c)); tl.position.set(-2.11, .9, wz); g.add(tl); }
    ink(b, 1.03); ink(cab, 1.04);
    for (const [wx, wz] of [[-1.4, .95], [1.4, .95], [-1.4, -.95], [1.4, -.95]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .3, 14), T(0x111111)); w.rotation.x = Math.PI / 2; w.position.set(wx, .4, wz); g.add(w); const hc = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, .32, 10), T(0xb8bcc4)); hc.rotation.x = Math.PI / 2; hc.position.set(wx, .4, wz); g.add(hc); }
    g.position.set(x, 0, z); scene.add(g); addSolid(x, z, 4.2, 1.9);
    W.cars.push({ x, z, mat, base: new THREE.Color(c), dirt: 1, prog: 0, cleanUntil: 0 });
  });
  label('Lave les voitures', -13, 3.6, 11.6, 5);

  // ---- déchets ----
  const lm = [T(0xd8283c), T(0x3fb0ff), T(0xe8e2c8), T(0x46c26b)];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(i % 2 ? new THREE.CylinderGeometry(.12, .12, .35, 10) : new THREE.BoxGeometry(.4, .06, .3), lm[i % 4]);
    if (i % 2) m.rotation.z = Math.PI / 2; scene.add(m); W.litter.push({ m, back: 0 });
  }
  // ---- cacas (sur les pelouses) ----
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    [[.2, 0], [.15, .12], [.09, .22]].forEach(([r, y]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), T(0x6b4423)); s.position.y = y + .08; s.scale.y = .7; g.add(s); });
    scene.add(g); W.poops.push({ g, back: 0 });
  }
  // ---- pigeons ----
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8), T(0x8a8f9a)); b.scale.set(1, .8, 1.4); b.position.y = .22; g.add(b);
    const h = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), T(0x5a6070)); h.position.set(0, .42, -.25); g.add(h);
    const k = new THREE.Mesh(new THREE.ConeGeometry(.04, .12, 6), T(0xe0a020)); k.rotation.x = -Math.PI / 2; k.position.set(0, .42, -.4); g.add(k);
    scene.add(g); W.pigeons.push({ g, st: 'ground', vy: 0, vx: 0, vz: 0, back: 0, hop: rnd(0, 2) });
  }
  label('Chasse les pigeons', 30, 3, 4.5, 5);
  // ---- statue ----
  W.statue = { x: -30, z: 4 }; cyl(1.1, 1.2, .5, 0xd8d0c0, -30, .25, 4, 24); label('Fais la statue', -30, 3.2, 4, 4.5);
  // ---- pancarte à faire tourner ----
  W.sign = { x: 33, z: 15.8 };
  const sp = document.createElement('canvas'); sp.width = 256; sp.height = 128;
  { const x = sp.getContext('2d'); x.fillStyle = '#ffd84d'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#b3172a'; x.font = '700 40px Barlow, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SOLDES !', 128, 50); x.font = '600 22px Barlow, sans-serif'; x.fillText('Matelas -70 %', 128, 92); }
  const spt = new THREE.CanvasTexture(sp); spt.colorSpace = THREE.SRGBColorSpace;
  W.signMesh = new THREE.Group(); W.signMesh.position.set(33, 0, 15.8); scene.add(W.signMesh);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 2.4, 8), T(0x5a3417)); pole.position.y = 1.2; W.signMesh.add(pole);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.8, .9), new THREE.MeshBasicMaterial({ map: spt, side: THREE.DoubleSide })); board.position.y = 2.3; W.signMesh.add(board);
  label('Tourne la pancarte', 33, 3.8, 17.5, 4.5);

  return W;
}

export function drawBoard(W, rows) {
  const x = W.boardCanvas.getContext('2d');
  x.fillStyle = '#1a0610'; x.fillRect(0, 0, 512, 640);
  x.strokeStyle = '#d9a441'; x.lineWidth = 8; x.strokeRect(4, 4, 504, 632);
  x.fillStyle = '#f2c14e'; x.font = '46px Limelight, Georgia, serif'; x.textAlign = 'center'; x.fillText('Les plus riches', 256, 62);
  x.font = '600 26px Barlow, sans-serif';
  rows.slice(0, 12).forEach((r, i) => {
    const y = 112 + i * 43;
    x.textAlign = 'left'; x.fillStyle = i < 3 ? '#f2c14e' : '#f6ead4';
    x.fillText((i + 1) + '. ' + String(r.n || '?').slice(0, 14), 30, y);
    x.textAlign = 'right'; x.fillText(Math.floor(r.f || 0).toLocaleString('fr-FR'), 482, y);
  });
  if (!rows.length) { x.textAlign = 'center'; x.fillStyle = '#c9ad8c'; x.fillText('Personne pour l\'instant', 256, 140); }
  W.boardTex.needsUpdate = true;
}
