// Roulette en 3D : table, cylindre qui tourne, bille synchronisée sur le résultat de l'hôte, tapis de mise cliquable
import { THREE, RoundedBoxGeometry, TAU, mats, feltMat, ctex, fitUV, slab, flatShape, roundRect, ring, mesh, label, stackSlot, bar, pick, sitDown, standUp, seated, now, ease, easeOut, lerp, tween, FONT_T, FONT, chipValues } from './common.js';
import { norm, payout, rouletteTick, SPIN_MS, BET_MS } from '../games/roulette.js';
import { RED, WHEEL } from '../wheels.js';
import { Table } from '../table.js';
import { G, bet, wagered, refund, limit } from '../ui.js';
import { fmt } from '../util.js';

const CX = -9, CZ = -14, TOP = .9, P = 'tables/roulette/b';
const FX = 2.74, FZ = 1.54; // demi-dimensions du feutre
const WX = -1.92;           // position du cylindre (repère de la table)
const N = 37, SEG = TAU / N;
// Tapis : colonnes et rangées (repère de la table, z vers le joueur)
const LX0 = -.9, ZW = .3, CW = .245, NX0 = LX0 + ZW, NX1 = NX0 + CW * 12, LX1 = NX1 + .3;
const RZ0 = -.98, RH = .4, DZ0 = RZ0 + RH * 3, DZ1 = DZ0 + .34, OZ1 = DZ1 + .36;
const colorOf = n => (n === 0 ? 'vert' : RED.has(n) ? 'rouge' : 'noir');

function regions() {
  const R = [];
  R.push({ k: 'n0', x0: LX0, x1: NX0, z0: RZ0, z1: DZ0, label: 'Le 0 · x36' });
  for (let row = 0; row < 3; row++) for (let col = 0; col < 12; col++) {
    const n = col * 3 + (3 - row);
    R.push({ k: 'n' + n, x0: NX0 + col * CW, x1: NX0 + (col + 1) * CW, z0: RZ0 + row * RH, z1: RZ0 + (row + 1) * RH, n, label: 'Le ' + n + ' · x36' });
  }
  for (let row = 0; row < 3; row++) R.push({ k: 'c' + (3 - row), x0: NX1, x1: LX1, z0: RZ0 + row * RH, z1: RZ0 + (row + 1) * RH, label: (3 - row) + 'e colonne · x3' });
  ['1re douzaine (1 à 12)', '2e douzaine (13 à 24)', '3e douzaine (25 à 36)'].forEach((l, i) => R.push({ k: 'd' + (i + 1), x0: NX0 + i * CW * 4, x1: NX0 + (i + 1) * CW * 4, z0: DZ0, z1: DZ1, label: l + ' · x3' }));
  [['low', '1 à 18'], ['even', 'Pair'], ['red', 'Rouge'], ['black', 'Noir'], ['odd', 'Impair'], ['high', '19 à 36']].forEach(([k, l], i) => R.push({ k, x0: NX0 + i * CW * 2, x1: NX0 + (i + 1) * CW * 2, z0: DZ1, z1: OZ1, label: l + ' · x2' }));
  R.forEach(r => { r.cx = (r.x0 + r.x1) / 2; r.cz = (r.z0 + r.z1) / 2; });
  return R;
}

function drawFelt(x, W, H, R) {
  const px = v => (v + FX) / (2 * FX) * W, pz = v => (v + FZ) / (2 * FZ) * H, s = W / (2 * FX);
  x.fillStyle = '#0e5a3a'; x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(W * .55, H * .45, 50, W * .55, H * .45, W * .7); g.addColorStop(0, 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(0,0,0,.22)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const line = '#e9dcb8';
  x.strokeStyle = line; x.lineWidth = 6; x.lineJoin = 'round';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const r of R) {
    const X0 = px(r.x0), X1 = px(r.x1), Z0 = pz(r.z0), Z1 = pz(r.z1), cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
    if (r.k === 'n0') {
      x.beginPath(); x.moveTo(X1, Z0); x.lineTo(X0 + .11 * s, Z0); x.lineTo(X0, cz); x.lineTo(X0 + .11 * s, Z1); x.lineTo(X1, Z1); x.closePath(); x.stroke();
      x.save(); x.translate(cx + 8, cz); x.rotate(-Math.PI / 2); x.fillStyle = line; x.font = `700 ${.2 * s}px ${FONT_T}`; x.fillText('0', 0, 4); x.restore();
      continue;
    }
    x.strokeRect(X0, Z0, X1 - X0, Z1 - Z0);
    if (r.n) {
      const w = (X1 - X0) * .78, h = (Z1 - Z0) * .5;
      x.fillStyle = RED.has(r.n) ? '#a3172a' : '#141212';
      x.beginPath(); x.ellipse(cx, cz, w / 2, h / 2, 0, 0, TAU); x.fill();
      x.fillStyle = '#f3ead4'; x.font = `700 ${.12 * s}px ${FONT_T}`; x.fillText(String(r.n), cx, cz + 3);
    } else if (r.k === 'red' || r.k === 'black') {
      x.fillStyle = r.k === 'red' ? '#a3172a' : '#141212';
      const w = (X1 - X0) * .28, h = (Z1 - Z0) * .3;
      x.beginPath(); x.moveTo(cx - w, cz); x.lineTo(cx, cz - h); x.lineTo(cx + w, cz); x.lineTo(cx, cz + h); x.closePath(); x.fill(); x.stroke();
    } else {
      const t = { c1: '2 à 1', c2: '2 à 1', c3: '2 à 1', d1: '1re douzaine', d2: '2e douzaine', d3: '3e douzaine', low: '1 – 18', high: '19 – 36', even: 'PAIR', odd: 'IMPAIR' }[r.k];
      x.fillStyle = line; x.font = `600 ${(r.k[0] === 'c' ? .062 : .078) * s}px ${FONT_T}`;
      if (r.k[0] === 'c') { x.save(); x.translate(cx, cz); x.rotate(-Math.PI / 2); x.fillText(t, 0, 2); x.restore(); } else x.fillText(t, cx, cz + 2);
    }
  }
  // nom de la maison, discret
  x.fillStyle = 'rgba(201,162,74,.5)'; x.font = `italic 600 ${.11 * s}px ${FONT_T}`; x.fillText('Le Grand Flambeur', px(.86), pz(1.2));
  x.strokeStyle = 'rgba(201,162,74,.38)'; x.lineWidth = 2; x.beginPath(); x.moveTo(px(.86) - .62 * s, pz(1.3)); x.lineTo(px(.86) + .62 * s, pz(1.3)); x.stroke();
}

// Texture polaire du cylindre (cases numérotées et alvéoles)
function wheelTex(kind) {
  return ctex('rwheel' + kind, 1024, 1024, (x, W) => {
    const c = W / 2; x.clearRect(0, 0, W, W);
    WHEEL.forEach((n, i) => {
      const a = -(i * SEG), col = n === 0 ? '#11683f' : RED.has(n) ? '#a3172a' : '#151313';
      x.beginPath(); x.moveTo(c, c); x.arc(c, c, c, a - SEG / 2, a + SEG / 2); x.closePath(); x.fillStyle = col; x.fill();
      if (kind === 'num') {
        x.save(); x.translate(c, c); x.rotate(a); x.translate(c * .9, 0); x.rotate(Math.PI / 2);
        x.fillStyle = '#f3ead4'; x.font = `700 40px ${FONT_T}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 0, 0); x.restore();
      }
    });
    if (kind === 'pocket') { const g = x.createRadialGradient(c, c, c * .6, c, c, c); g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, W); }
    x.strokeStyle = 'rgba(201,162,74,.9)'; x.lineWidth = 3;
    for (let i = 0; i < N; i++) { const a = -(i * SEG) + SEG / 2; x.beginPath(); x.moveTo(c + Math.cos(a) * c * .3, c + Math.sin(a) * c * .3); x.lineTo(c + Math.cos(a) * c, c + Math.sin(a) * c); x.stroke(); }
  });
}

// Hauteur de la surface du cylindre selon le rayon (pour poser la bille)
const PROF = [[.415, .058], [.47, .072], [.56, .09], [.6, .098], [.66, .112], [.8, .158]];
function surfY(r) {
  if (r <= PROF[0][0]) return PROF[0][1];
  for (let i = 1; i < PROF.length; i++) if (r <= PROF[i][0]) { const [r0, y0] = PROF[i - 1], [r1, y1] = PROF[i]; return lerp(y0, y1, (r - r0) / (r1 - r0)); }
  return PROF.at(-1)[1];
}

export function buildRoulette(scene) {
  const M = mats(), root = new THREE.Group(); root.position.set(CX, 0, CZ); scene.add(root);
  const R = regions();
  // ----- meuble -----
  const outer = () => roundRect(5.8, 3.4, .42);
  mesh(slab(roundRect(5.6, 3.2, .4), .1, .02), M.wood, 0, TOP - .16, 0, root);                 // ceinture en bois verni
  mesh(slab(roundRect(4.6, 2.3, .3), .62, .03), M.woodDark, 0, .08, 0, root);                   // caisson
  mesh(slab(roundRect(4.8, 2.5, .3), .08, .01), M.black, 0, 0, 0, root);                         // socle
  const brassBand = mesh(slab(ring(roundRect(4.66, 2.36, .3), roundRect(4.6, 2.3, .3)), .03), M.brass, 0, .62, 0, root); brassBand.castShadow = false;
  // rebord en cuir rembourré
  mesh(slab(ring(outer(), roundRect(5.48, 3.08, .3)), .035, .04, 48, 6), M.leather, 0, TOP - .04, 0, root);
  // feutre imprimé
  const feltTex = ctex('rfelt', 4096, 2300, (x, W, H) => drawFelt(x, W, H, R));
  const felt = mesh(fitUV(flatShape(roundRect(5.48, 3.08, .3)), -FX, FX, -FZ, FZ), feltMat('#0e5a3a', feltTex), 0, TOP - .02, 0, root);
  felt.castShadow = false;

  // ----- cylindre -----
  const wheel = new THREE.Group(); wheel.position.set(WX, TOP - .02, 0); root.add(wheel);
  const bowlPts = [[.94, 0], [.95, .1], [.92, .16], [.86, .175], [.8, .158], [.66, .112], [.6, .098], [.6, .04]].map(([r, y]) => new THREE.Vector2(r, y));
  const bowlMat = M.wood.clone(); bowlMat.side = THREE.DoubleSide;
  mesh(new THREE.LatheGeometry(bowlPts, 96), bowlMat, 0, 0, 0, wheel);
  mesh(new THREE.TorusGeometry(.92, .012, 8, 96).rotateX(Math.PI / 2), M.brass, 0, .16, 0, wheel);
  // losanges déflecteurs
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU, d = mesh(new THREE.OctahedronGeometry(.028, 0), M.brass, Math.cos(a) * .71, surfY(.71) + .012, -Math.sin(a) * .71, wheel);
    d.scale.set(i % 2 ? 1.6 : .7, .45, i % 2 ? .7 : 1.6); d.rotation.y = a;
  }
  const rotor = new THREE.Group(); wheel.add(rotor);
  const numRing = new THREE.RingGeometry(.47, .6, N * 3, 1).rotateX(-Math.PI / 2);
  mesh(numRing, new THREE.MeshStandardMaterial({ map: wheelTex('num'), roughness: .35 }), 0, .082, 0, rotor).castShadow = false;
  const pocketRing = new THREE.RingGeometry(.4, .47, N * 3, 1).rotateX(-Math.PI / 2);
  mesh(pocketRing, new THREE.MeshStandardMaterial({ map: wheelTex('pocket'), roughness: .5 }), 0, .056, 0, rotor).castShadow = false;
  const fretGeo = new THREE.BoxGeometry(.075, .028, .006);
  for (let i = 0; i < N; i++) { const a = i * SEG + SEG / 2, f = mesh(fretGeo, M.brass, Math.cos(a) * .435, .07, -Math.sin(a) * .435, rotor); f.rotation.y = a; f.castShadow = false; }
  mesh(new THREE.TorusGeometry(.47, .008, 6, 96).rotateX(Math.PI / 2), M.brass, 0, .084, 0, rotor);
  const cone = mesh(new THREE.LatheGeometry([[.41, .05], [.4, .07], [.3, .1], [.18, .15], [.09, .2], [.06, .22], [0, .23]].map(([r, y]) => new THREE.Vector2(r, y)), 64), M.woodDark, 0, 0, 0, rotor);
  cone.castShadow = false;
  // croisillon en laiton
  const turret = new THREE.Group(); turret.position.y = .22; rotor.add(turret);
  mesh(new THREE.CylinderGeometry(.03, .05, .12, 20), M.brass, 0, .06, 0, turret);
  mesh(new THREE.SphereGeometry(.035, 20, 14), M.brass, 0, .14, 0, turret);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group(); arm.rotation.y = i * Math.PI / 2; turret.add(arm);
    const bar_ = mesh(new THREE.CylinderGeometry(.009, .012, .26, 10), M.brass, .13, .09, 0, arm); bar_.rotation.z = Math.PI / 2 - .12;
    mesh(new THREE.SphereGeometry(.022, 14, 10), M.brass, .26, .105, 0, arm);
  }
  // bille
  const ball = mesh(new THREE.SphereGeometry(.019, 20, 14), new THREE.MeshPhysicalMaterial({ color: 0xf7f4ee, roughness: .12, clearcoat: 1 }), 0, 0, 0, wheel);

  // ----- tableau des derniers numéros -----
  const board = new THREE.Group(); board.position.set(-2.55, 0, -1.25); board.rotation.y = .5; root.add(board);
  mesh(new THREE.CylinderGeometry(.025, .03, 1.5, 14), M.brass, 0, TOP + .75, 0, board);
  mesh(new RoundedBoxGeometry(.42, .62, .05, 3, .015), M.black, 0, TOP + 1.72, 0, board);
  const scr = label(.38, .58, { px: 256 }); scr.position.set(0, TOP + 1.72, .027); board.add(scr);
  const paintBoard = hist => {
    const c = scr.material.map.image, x = c.getContext('2d'), W = c.width, H = c.height;
    x.fillStyle = '#07060a'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#c9a24a'; x.font = `700 22px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('DERNIERS', W / 2, 24);
    hist.slice(0, 9).forEach((n, i) => {
      const y = 62 + i * 38, col = n === 0 ? '#2fb36b' : RED.has(n) ? '#e0384a' : '#e8e2d4';
      const xx = n === 0 ? W / 2 : RED.has(n) ? W * .3 : W * .7;
      x.fillStyle = col; x.font = `${i ? 600 : 800} ${i ? 28 : 34}px ${FONT}`; x.fillText(String(n), xx, y);
    });
    scr.material.map.needsUpdate = true; scr.visible = true;
  };
  paintBoard([]);

  // ----- marqueur du numéro gagnant (dolly) et surbrillance -----
  const dolly = new THREE.Group(); root.add(dolly); dolly.visible = false;
  mesh(new THREE.CylinderGeometry(.03, .045, .07, 24), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .05, transmission: 0, transparent: true, opacity: .55 }), 0, .035, 0, dolly);
  mesh(new THREE.SphereGeometry(.035, 18, 12), M.brass, 0, .09, 0, dolly);
  const hl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2d68a, transparent: true, opacity: .18, depthWrite: false, toneMapped: false }));
  hl.visible = false; hl.renderOrder = 2; root.add(hl);

  // ----- état partagé -----
  let S = norm(null), bets = {}, unsubs = null, T = null, chip = 0, spun = -1, lastRound = null, snap = null, shown = -1, lastBets = null;
  const myId = () => G.net && G.net.id;
  const slots = new Map(); // id|clé -> pile
  const watch = on => {
    if (on && !unsubs) {
      const db = G.net.db;
      unsubs = [db.on('tables/roulette/s', v => { S = norm(v); onState(); }), db.on(P, v => { bets = v || {}; paintBets(); })];
    } else if (!on && unsubs) { unsubs.forEach(u => u && u()); unsubs = null; }
  };
  const roundBets = () => Object.entries(bets).filter(([, x]) => x && x.r === S.round && x.k);
  const myBets = () => { const x = bets[myId()]; return x && x.r === S.round ? x.k || {} : {}; };
  const sum = k => Object.values(k || {}).reduce((a, c) => a + (+c || 0), 0);

  function paintBets() {
    // pendant le lancer et l'annonce, on garde la photo des mises du tour
    const list = S.ph === 'bet' ? roundBets() : snap || [];
    const keep = new Set(), players = list.map(([id]) => id).sort((a, b) => (a === myId() ? -1 : b === myId() ? 1 : a < b ? -1 : 1));
    for (const [id, x] of list) {
      const pi = players.indexOf(id), off = pi ? [[.05, -.06], [-.05, -.06], [.05, .06], [-.05, .06]][(pi - 1) % 4] : [0, 0];
      for (const [k, v] of Object.entries(x.k || {})) {
        const r = R.find(r => r.k === k); if (!r) continue;
        const key = id + '|' + k; keep.add(key);
        let s = slots.get(key); if (!s) { s = stackSlot(root, r.cx + off[0], TOP - .015, r.cz + off[1]); slots.set(key, s); }
        s.userData.set(v);
      }
    }
    for (const [key, s] of slots) if (!keep.has(key)) { root.remove(s); slots.delete(key); }
  }
  function sweep() { // fin du tour : les mises perdantes partent vers le croupier
    for (const [key, s] of slots) {
      const k = key.split('|')[1], v = s.userData.get();
      if (payout(k, v, S.res)) continue;
      const from = s.position.clone();
      tween(650, t => { s.position.set(lerp(from.x, -.4, ease(t)), from.y + Math.sin(Math.PI * t) * .05, lerp(from.z, -1.9, ease(t))); }, 900).then(() => { root.remove(s); slots.delete(key); });
    }
  }
  function onState() {
    paintBoard(S.hist);
    if (S.ph === 'spin' && !snap) snap = roundBets().map(([id, x]) => [id, { ...x, k: { ...x.k } }]);
    if (S.ph === 'bet') { snap = null; dolly.visible = false; }
    if (S.ph === 'spin' && spun !== S.round) {
      spun = S.round;
      const mine = snap && snap.find(([id]) => id === myId());
      if (mine && seated() && seated().id === 'roulette') { wagered(sum(mine[1].k)); lastBets = { ...mine[1].k }; }
    }
    if (S.ph === 'res' && shown !== S.round) {
      shown = S.round;
      const r = R.find(r => r.k === 'n' + S.res); dolly.position.set(r.cx, TOP - .02, r.cz); dolly.visible = true;
      dolly.scale.setScalar(.01); tween(400, k => dolly.scale.setScalar(Math.max(.01, easeOut(k))), 200);
      if (seated() && seated().id === 'roulette') {
        const mine = snap && snap.find(([id]) => id === myId());
        const w = mine ? Object.entries(mine[1].k).reduce((a, [k, v]) => a + payout(k, +v || 0, S.res), 0) : 0;
        bar.banner(`${S.res} ${colorOf(S.res)}` + (mine ? (w ? ` · +${fmt(w)} jetons` : ' · perdu') : ''), w ? 'win' : mine ? 'lose' : '', 3200);
      }
      sweep();
    }
    paintBets(); ui();
  }

  // ----- bille et cylindre (même mouvement chez tout le monde) -----
  const OMEGA = .85, tmp = new THREE.Vector3(); let lastPhi = 0;
  function animate() {
    const t = now(), rot = (t / 1000 * OMEGA) % TAU; rotor.rotation.y = rot;
    const idx = Math.max(0, WHEEL.indexOf(S.res)), aRes = idx * SEG;
    let phi = aRes, r = .425, y = surfY(.425) + .019, world = false;
    if (S.ph === 'spin') {
      const tL = (S.until - 900) / 1000, ts = t / 1000, u = Math.max(0, tL - ts);
      if (u > 0) {
        const c = 1.6, d = 1.1; phi = aRes + c * u * u + d * u;
        if (u > 2) r = .74;
        else { const k = 1 - u / 2; r = lerp(.74, .425, ease(k)); }
        y = surfY(r) + .019;
        if (u < 1.1) { const b = Math.abs(Math.sin(u * Math.PI * 3.2)) * .035 * (u / 1.1); y += b; r += Math.sin(u * 23) * .012 * (u / 1.1); }
        if (u > 1.4 && u < 1.6) y += Math.sin((u - 1.4) / .2 * Math.PI) * .03; // un losange fait sauter la bille
      }
    } else if (S.ph === 'bet' && !S.hist.length) world = true;
    if (world) { ball.visible = false; return; }
    ball.visible = true; lastPhi = phi;
    const a = phi + rot; tmp.set(Math.cos(a) * r, y, -Math.sin(a) * r); ball.position.copy(tmp);
  }

  // ----- jeu du joueur -----
  const spot = () => { // place debout libre côté joueurs
    const xs = [.2, 1.15, -.7, 2.05], occ = [...(G.peers || new Map()).values()].map(p => p.av.position);
    for (const x of xs) { const wx = CX + x, wz = CZ + 2.3; if (!occ.some(p => Math.hypot(p.x - wx, p.z - wz) < .55)) return x; }
    return xs[0];
  };
  function ui() {
    const st = seated(); if (!st || st.id !== 'roulette') return;
    const s = S, left = Math.max(0, (s.until - now()) / 1000), mine = myBets(), tot = sum(mine);
    if (s.ph === 'bet') { bar.msg(s.until ? 'Faites vos jeux…' : 'Faites vos jeux. Clique sur le tapis pour miser.'); bar.timer(s.until ? left : 0, BET_MS / 1000); }
    else if (s.ph === 'spin') { bar.msg('Rien ne va plus !'); bar.timer(0); }
    else { bar.msg(`Le ${s.res}, ${colorOf(s.res)}.`, ''); bar.timer(0); }
    const others = roundBets().filter(([id]) => id !== myId()).length;
    bar.info(`Tes mises <b>${fmt(tot)}</b><span class="sep">|</span>Maximum ${fmt(limit() * 5)} par lancer${others ? `<span class="sep">|</span>${others} autre${others > 1 ? 's' : ''} joueur${others > 1 ? 's' : ''}` : ''}`);
    chip = bar.chips(chipValues(), chip || undefined, v => { chip = v; });
    const canRe = s.ph === 'bet' && !tot && lastBets && sum(lastBets) <= limit() * 5;
    bar.buttons([
      { k: 'rebet', label: 'Remiser', sub: lastBets ? fmt(sum(lastBets)) : '', dis: !canRe },
      { k: 'clear', label: 'Reprendre', sub: 'mes mises', dis: s.ph !== 'bet' || !tot },
    ]);
  }
  async function place(key, amount) {
    const s = S, db = G.net.db;
    if (s.ph !== 'bet') { bar.msg('Attends le prochain tour pour miser.', 'bad'); return; }
    if (sum(myBets()) + amount > limit() * 5) { bar.msg('Limite de mise atteinte pour ce lancer.', 'bad'); return; }
    if (!bet(amount, false)) { bar.msg('Pas assez de jetons. Passe au guichet.', 'bad'); return; }
    await db.tx(P + '/' + myId(), cur => {
      const base = cur && cur.r === s.round ? { ...(cur.k || {}) } : {};
      base[key] = (base[key] || 0) + amount;
      return { r: s.round, k: base, t: db.now() };
    });
  }
  async function placeMany(map) {
    const s = S, db = G.net.db, total = sum(map);
    if (s.ph !== 'bet' || !total) return;
    if (!bet(total, false)) { bar.msg('Pas assez de jetons pour remiser.', 'bad'); return; }
    await db.tx(P + '/' + myId(), cur => {
      const base = cur && cur.r === s.round ? { ...(cur.k || {}) } : {};
      for (const [k, v] of Object.entries(map)) base[k] = (base[k] || 0) + v;
      return { r: s.round, k: base, t: db.now() };
    });
  }
  async function takeBack() {
    const s = norm(T ? T.s : S); if (s.ph !== 'bet') return;
    let got = null;
    const r = await G.net.db.tx(P + '/' + myId(), cur => { got = cur; return !cur || cur.r === s.round ? null : undefined; });
    if (r.committed && got) refund(sum(got.k));
  }
  const regionAt = e => {
    const h = pick(e, [felt]); if (!h) return null;
    const p = root.worldToLocal(h.point.clone());
    return R.find(r => p.x >= r.x0 && p.x < r.x1 && p.z >= r.z0 && p.z < r.z1) || null;
  };
  function open() {
    const x = spot();
    watch(true);
    T = new Table(G.net, 'roulette', rouletteTick(G.net.db, P, () => bets));
    sitDown({
      id: 'roulette', activity: 'à la roulette',
      pos: [CX + x * .35 - .15, 1.9, CZ + 2.55], look: [CX + x * .15 - .2, .62, CZ - .25], at: [CX + x, CZ + 2.3, 0],
      onClick: e => { const r = regionAt(e); if (r) place(r.k, chip || chipValues()[0]); },
      onMove: e => {
        const r = regionAt(e);
        if (!r) { hl.visible = false; bar.hint(''); return; }
        hl.visible = true; hl.scale.set(r.x1 - r.x0, 1, r.z1 - r.z0); hl.position.set(r.cx, TOP - .012, r.cz);
        bar.hint(r.label, e);
      },
      onExit: () => {
        hl.visible = false; bar.hint('');
        const t = T; T = null;
        takeBack().catch(e => console.error(e)).finally(() => t && t.close());
      },
    });
    bar.open('Roulette européenne', 'Roulette');
    bar.buttons([], k => {
      if (k === 'clear') { if (S.ph === 'bet') takeBack(); else bar.msg('Trop tard, la bille est lancée.', 'bad'); }
      if (k === 'rebet' && lastBets) placeMany(lastBets);
    });
    ui();
  }
  let acc = 0;
  function frame(dt) {
    const me = G.me, near = seated()?.id === 'roulette' || (me && Math.hypot(me.x - CX, me.z - CZ) < 18);
    if (G.data && G.net) watch(near);
    if (!near && !unsubs) return;
    animate();
    acc += dt; if (acc > .25) { acc = 0; ui(); }
  }
  // pour les tests : numéro sous la bille, état, nombre de piles affichées
  const debug = () => ({ ph: S.ph, res: S.res, round: S.round, pocket: WHEEL[((Math.round(lastPhi / SEG) % N) + N) % N], ball: ball.visible, stacks: slots.size, seated: seated()?.id === 'roulette' });
  return { open, frame, root, debug };
}

