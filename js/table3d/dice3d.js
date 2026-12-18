// Dés en 3D : table à rebord haut, paris posés sur le tapis, trois dés lancés contre le mur à picots
import { THREE, RoundedBoxGeometry, TAU, mats, feltMat, ctex, fitUV, slab, flatShape, roundRect, ring, mesh, stackSlot, bar, pick, sitDown, seated, ease, easeOut, lerp, tween, FONT_T, FONT, chipValues, clamp01 } from './common.js';
import { diceWin } from '../games/solo.js';
import { G, bet, win, refund, wagered, limit } from '../ui.js';
import { fmt, ri } from '../util.js';

const CX = -9, CZ = -23, TOP = .9, W2 = 1.82, D2 = 1.22, FX = 1.62, FZ = 1.02;
// zones de pari (repère de la table)
const AREAS = [
  { k: 'small', x0: -1.45, x1: -.05, z0: .42, z1: .9, t: 'PETIT', s: '4 à 10 · paie 1 pour 1' },
  { k: 'big', x0: .05, x1: 1.45, z0: .42, z1: .9, t: 'GRAND', s: '11 à 17 · paie 1 pour 1' },
  { k: 't7', x0: -1.45, x1: -.5, z0: -.12, z1: .36, t: 'TOTAL 7', s: 'paie 12 pour 1' },
  { k: 'triple', x0: -.44, x1: .44, z0: -.12, z1: .36, t: 'TRIPLE', s: 'paie 30 pour 1' },
  { k: 't14', x0: .5, x1: 1.45, z0: -.12, z1: .36, t: 'TOTAL 14', s: 'paie 12 pour 1' },
];
AREAS.forEach(a => { a.cx = (a.x0 + a.x1) / 2; a.cz = (a.z0 + a.z1) / 2; });
const PIPS = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.27, .27], [.5, .5], [.73, .73]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.27, .27], [.73, .27], [.5, .5], [.27, .73], [.73, .73]], 6: [[.27, .25], [.73, .25], [.27, .5], [.73, .5], [.27, .75], [.73, .75]] };
const FACE = [2, 5, 1, 6, 3, 4]; // faces de BoxGeometry : +x, -x, +y, -y, +z, -z
const UPQ = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [0, 0, Math.PI / 2], 5: [0, 0, -Math.PI / 2], 3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0] };

function drawFelt(x, W, H) {
  const s = W / (2 * FX), px = v => (v + FX) * s, pz = v => (v + FZ) * s;
  x.fillStyle = '#4a111b'; x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(W / 2, H * .45, 30, W / 2, H * .45, W * .6); g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,.3)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const a of AREAS) {
    const X0 = px(a.x0), Z0 = pz(a.z0), w = (a.x1 - a.x0) * s, h = (a.z1 - a.z0) * s;
    x.strokeStyle = '#e2c98f'; x.lineWidth = 3; x.beginPath(); x.roundRect(X0, Z0, w, h, 14); x.stroke();
    x.fillStyle = '#efe3c6'; x.font = `700 ${.11 * s}px ${FONT_T}`; x.fillText(a.t, X0 + w / 2, Z0 + h * .42);
    x.fillStyle = 'rgba(226,201,143,.85)'; x.font = `600 ${.045 * s}px ${FONT}`; x.fillText(a.s.toUpperCase(), X0 + w / 2, Z0 + h * .76);
  }
  // zone de réception des dés
  x.strokeStyle = 'rgba(226,201,143,.35)'; x.lineWidth = 2; x.setLineDash([10, 8]); x.beginPath(); x.roundRect(px(-1.45), pz(-.92), 2.9 * s, .68 * s, 18); x.stroke(); x.setLineDash([]);
  x.fillStyle = 'rgba(201,162,74,.5)'; x.font = `italic 600 ${.09 * s}px ${FONT_T}`; x.fillText('Le Grand Flambeur', px(0), pz(-.58));
}
function dieMats() {
  return FACE.map(n => new THREE.MeshPhysicalMaterial({
    roughness: .18, clearcoat: .8,
    map: ctex('die' + n, 128, 128, (x, w) => {
      x.fillStyle = '#f6f1e6'; x.fillRect(0, 0, w, w);
      for (const [a, b] of PIPS[n]) { x.fillStyle = n === 1 ? '#a3172a' : '#1a1414'; x.beginPath(); x.arc(a * w, b * w, w * (n === 1 ? .13 : .085), 0, TAU); x.fill(); }
    }),
  }));
}

export function buildDice(scene) {
  const M = mats(), root = new THREE.Group(); root.position.set(CX, 0, CZ); scene.add(root);
  mesh(slab(roundRect(3.5, 2.3, .3), .58, .03), M.woodDark, 0, .1, 0, root);
  mesh(slab(roundRect(3.7, 2.5, .35), .1, .01), M.black, 0, 0, 0, root);
  mesh(slab(roundRect(3.66, 2.46, .4), .12, .02), M.wood, 0, TOP - .2, 0, root);
  // rebord : bas côté joueur, haut côté mur
  mesh(slab(ring(roundRect(3.64, 2.44, .4), roundRect(2 * FX + .02, 2 * FZ + .02, .26)), .04, .04, 48, 6), M.leather, 0, TOP - .05, 0, root);
  const back = mesh(new RoundedBoxGeometry(3.4, .26, .1, 3, .03), M.wood, 0, TOP + .1, -FZ - .03, root);
  // mur à picots (caoutchouc) contre lequel rebondissent les dés
  const pyrTex = ctex('pyramids', 512, 64, (x, w, h) => { x.fillStyle = '#1a1414'; x.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { const cx = i * 16 + 8, cy = j * 16 + 8; const g = x.createLinearGradient(cx - 7, cy - 7, cx + 7, cy + 7); g.addColorStop(0, '#4a4040'); g.addColorStop(1, '#0a0808'); x.fillStyle = g; x.beginPath(); x.moveTo(cx, cy - 7); x.lineTo(cx + 7, cy); x.lineTo(cx, cy + 7); x.lineTo(cx - 7, cy); x.fill(); } });
  mesh(new THREE.PlaneGeometry(3.2, .2), new THREE.MeshStandardMaterial({ map: pyrTex, roughness: .8 }), 0, TOP + .07, -FZ + .025, root).castShadow = false;
  mesh(new THREE.BoxGeometry(3.42, .02, .12), M.brass, 0, TOP + .235, -FZ - .03, root);
  back.castShadow = true;
  const feltTex = ctex('dicefelt', 2048, Math.round(2048 * FZ / FX), drawFelt);
  const felt = mesh(fitUV(flatShape(roundRect(2 * FX + .04, 2 * FZ + .04, .26)), -FX, FX, -FZ, FZ), feltMat('#4a111b', feltTex), 0, TOP - .02, 0, root);
  felt.castShadow = false;
  // gobelet du croupier
  mesh(new THREE.CylinderGeometry(.09, .07, .16, 24, 1, true), M.leather, 1.15, TOP + .06, -.55, root);

  const dg = new RoundedBoxGeometry(.11, .11, .11, 4, .018), dm = dieMats();
  const dice = [0, 1, 2].map(i => { const d = mesh(dg, dm, -.25 + i * .25, TOP - .02 + .055, -.55, root); d.rotation.set(0, i, 0); return d; });
  const slots = Object.fromEntries(AREAS.map(a => [a.k, stackSlot(root, a.cx + .28, TOP - .015, a.cz - .02)]));
  const pays = Object.fromEntries(AREAS.map(a => [a.k, stackSlot(root, a.cx + .42, TOP - .015, a.cz + .06)]));
  const glow = Object.fromEntries(AREAS.map(a => { const m = new THREE.Mesh(new THREE.PlaneGeometry(a.x1 - a.x0 - .03, a.z1 - a.z0 - .03).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2d68a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); m.position.set(a.cx, TOP - .012, a.cz); m.renderOrder = 2; root.add(m); return [a.k, m]; }));
  const hl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2d68a, transparent: true, opacity: .14, depthWrite: false, toneMapped: false }));
  hl.visible = false; hl.renderOrder = 2; root.add(hl);

  let bets = {}, last = null, chip = 0, busy = false;
  const total = () => Object.values(bets).reduce((a, c) => a + c, 0);
  const paint = () => AREAS.forEach(a => slots[a.k].userData.set(bets[a.k] || 0));
  function ui(msg, cls) {
    if (seated()?.id !== 'dice') return;
    if (msg !== undefined) bar.msg(msg, cls);
    bar.info(`Mises <b>${fmt(total())}</b><span class="sep">|</span>Maximum ${fmt(limit() * 5)}`);
    chip = bar.chips(chipValues(), chip || undefined, v => { chip = v; });
    bar.buttons([
      { k: 'rebet', label: 'Remiser', sub: last ? fmt(Object.values(last).reduce((a, c) => a + c, 0)) : '', dis: busy || total() > 0 || !last },
      { k: 'clear', label: 'Reprendre', dis: busy || !total() },
      { k: 'roll', label: 'Lancer les dés', sub: 'Espace', cls: 'main', dis: busy || !total() },
    ]);
  }
  function place(k, v) {
    if (busy) return;
    pays[k].userData.set(0); Object.values(glow).forEach(g => { g.material.opacity = 0; });
    if (total() + v > limit() * 5) return ui('Limite de mise atteinte pour ce lancer (' + fmt(limit() * 5) + ').', 'bad');
    if (!bet(v, false)) return ui('Pas assez de jetons. Passe au guichet.', 'bad');
    bets[k] = (bets[k] || 0) + v; paint(); ui('Mise posée. Lance les dés quand tu veux.');
  }
  function takeBack() { const t = total(); bets = {}; refund(t); paint(); }
  // trajectoire d'un dé : lancer, rebond au sol, rebond contre le mur, arrêt
  function throwDie(d, i, val) {
    const p0 = new THREE.Vector3(-.35 + i * .2, TOP + .45, 1.0), end = new THREE.Vector3(-.75 + i * .6 + (Math.random() - .5) * .3, TOP - .02 + .055, -.72 + Math.random() * .3);
    const hit1 = new THREE.Vector3(lerp(p0.x, end.x, .5), TOP + .035, -.35), wall = new THREE.Vector3(lerp(p0.x, end.x, .8), TOP + .12, -FZ + .1);
    const qf = new THREE.Quaternion().setFromEuler(new THREE.Euler(...UPQ[val])).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * TAU));
    const axis = new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(), spin = 16 + Math.random() * 8, q = new THREE.Quaternion();
    const seg = (a, b, k, h) => new THREE.Vector3(lerp(a.x, b.x, k), lerp(a.y, b.y, k) + Math.sin(Math.PI * k) * h, lerp(a.z, b.z, k));
    return tween(1500 + i * 120, k => {
      let p;
      if (k < .42) p = seg(p0, hit1, k / .42, .12);
      else if (k < .62) p = seg(hit1, wall, (k - .42) / .2, .06);
      else p = seg(wall, end, easeOut((k - .62) / .38), .07 * (1 - (k - .62) / .38));
      d.position.copy(p);
      const left = Math.pow(1 - k, 2.2) * spin; q.setFromAxisAngle(axis, left); d.quaternion.copy(qf).multiply(q);
    }, i * 60);
  }
  async function roll() {
    if (busy || !total()) return;
    busy = true; ui('Les dés roulent…');
    const placed = bets; last = { ...bets }; bets = {};
    wagered(Object.values(placed).reduce((a, c) => a + c, 0));
    const r = [1 + ri(6), 1 + ri(6), 1 + ri(6)], t = r[0] + r[1] + r[2], tri = r[0] === r[1] && r[1] === r[2];
    await Promise.all(dice.map((d, i) => throwDie(d, i, r[i])));
    let w = 0;
    for (const [k, v] of Object.entries(placed)) {
      const g = diceWin(k, r, v); w += g;
      if (g) { pays[k].userData.set(g - v); tween(1400, x => { glow[k].material.opacity = .25 * Math.sin(Math.PI * Math.min(1, x * 1.2)) + .1; }); }
      else { const s = slots[k], from = s.position.clone(); tween(550, x => { s.position.set(lerp(from.x, 1.15, ease(x)), from.y, lerp(from.z, -.55, ease(x))); }, 500).then(() => { s.userData.set(0, false); s.position.copy(from); }); }
    }
    win(w, 'aux dés');
    const txt = `${r.join(' · ')} = ${t}${tri ? ' · triple !' : ''}`;
    bar.banner(w ? txt + ' · +' + fmt(w) : txt, w ? 'win' : 'lose', 2800);
    ui(w ? 'Gagné ! +' + fmt(w) + ' jetons' : 'Perdu. ' + txt, w ? 'good' : '');
    await new Promise(res => setTimeout(res, 1600));
    AREAS.forEach(a => { if (!bets[a.k]) slots[a.k].userData.set(0); pays[a.k].userData.set(0); });
    busy = false; ui();
  }
  const areaAt = e => { const h = pick(e, [felt]); if (!h) return null; const p = root.worldToLocal(h.point.clone()); return AREAS.find(a => p.x >= a.x0 && p.x < a.x1 && p.z >= a.z0 && p.z < a.z1) || null; };
  function open() {
    sitDown({
      id: 'dice', activity: 'aux dés', pos: [CX, 1.52, CZ + 1.78], look: [CX, TOP - .3, CZ - .15], at: [CX, CZ + 1.75, 0],
      onClick: e => { const a = areaAt(e); if (a) place(a.k, chip || chipValues()[0]); },
      onMove: e => { const a = areaAt(e); if (!a || busy) { hl.visible = false; bar.hint(''); return; } hl.visible = true; hl.scale.set(a.x1 - a.x0, 1, a.z1 - a.z0); hl.position.set(a.cx, TOP - .011, a.cz); bar.hint(a.t + ' · ' + a.s, e); },
      onKey: e => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); roll(); } },
      onExit: () => { hl.visible = false; bar.hint(''); if (!busy) takeBack(); },
    });
    bar.open('Trois dés', 'Dés');
    bar.buttons([], k => {
      if (k === 'roll') roll();
      if (k === 'clear' && !busy) { takeBack(); ui('Mises reprises.'); }
      if (k === 'rebet' && last && !busy) { for (const [a, v] of Object.entries(last)) place(a, v); }
    });
    ui('Pose tes jetons sur le tapis.');
  }
  return { open, frame() {}, root };
}
