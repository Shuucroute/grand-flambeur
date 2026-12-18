// Grande roue de la fortune murale en 3D : vraie rotation, picots et ardillon, pupitre de mise en feutre
import { THREE, RoundedBoxGeometry, TAU, mats, feltMat, ctex, fitUV, slab, flatShape, roundRect, mesh, stackSlot, bar, pick, sitDown, seated, ease, lerp, tween, FONT_T, FONT, chipValues, label } from './common.js';
import { FVALS } from '../wheels.js';
import { G, bet, win, refund, wagered, limit } from '../ui.js';
import { fmt, ri } from '../util.js';

const WX = -1, WY = 3.9, WZ = -29.25, RW = 2.15, N = FVALS.length, SEG = TAU / N;
const DX = -1, DZ = -27.6, DTOP = .95; // pupitre de mise
const COL = { 0: ['#101010', '#c9a24a'], 1: ['#6e1624', '#f3ead4'], 2: ['#1d3a66', '#f3ead4'], 5: ['#1b5a3a', '#f3ead4'], 10: ['#8f4a22', '#f3ead4'], 20: ['#c9a24a', '#1d1206'] };
const OPTS = [1, 2, 5, 10, 20];
const BOX = OPTS.map((v, i) => ({ v, x0: -1.25 + i * .5, x1: -1.25 + i * .5 + .46, z0: -.34, z1: .3 }));
BOX.forEach(b => { b.cx = (b.x0 + b.x1) / 2; b.cz = (b.z0 + b.z1) / 2; });

function wheelFace() {
  return ctex('fwheel', 2048, 2048, (x, W) => {
    const c = W / 2, r = c;
    FVALS.forEach((v, i) => {
      const a = -Math.PI / 2 + i * SEG, [bg, fg] = COL[v];
      x.beginPath(); x.moveTo(c, c); x.arc(c, c, r, a - SEG / 2, a + SEG / 2); x.closePath();
      const g = x.createRadialGradient(c, c, r * .3, c, c, r); g.addColorStop(0, bg); g.addColorStop(1, shade(bg, -.25)); x.fillStyle = g; x.fill();
      x.save(); x.translate(c, c); x.rotate(a + Math.PI / 2);
      x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
      if (v) { x.font = `700 150px ${FONT_T}`; x.fillText(String(v), 0, -r * .8); x.font = `600 70px ${FONT_T}`; x.fillText('×', 0, -r * .64); }
      else { x.font = `800 58px ${FONT}`; ['B', 'A', 'N', 'Q', 'U', 'E'].forEach((ch, k) => x.fillText(ch, 0, -r * .9 + k * 66)); }
      x.restore();
    });
    x.strokeStyle = '#c9a24a'; x.lineWidth = 7;
    for (let i = 0; i < N; i++) { const a = -Math.PI / 2 + i * SEG + SEG / 2; x.beginPath(); x.moveTo(c + Math.cos(a) * r * .3, c + Math.sin(a) * r * .3); x.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); x.stroke(); }
    x.lineWidth = 10; x.beginPath(); x.arc(c, c, r * .3, 0, TAU); x.stroke();
    // médaillon central
    const g = x.createRadialGradient(c, c - 60, 20, c, c, r * .3); g.addColorStop(0, '#3a0d16'); g.addColorStop(1, '#14060a'); x.fillStyle = g; x.beginPath(); x.arc(c, c, r * .3 - 5, 0, TAU); x.fill();
    x.fillStyle = '#e2c27a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `italic 600 92px ${FONT_T}`; x.fillText('Le Grand', c, c - 60); x.fillText('Flambeur', c, c + 50);
    x.strokeStyle = 'rgba(226,194,122,.6)'; x.lineWidth = 3; x.beginPath(); x.arc(c, c, r * .27, 0, TAU); x.stroke();
  });
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * (1 + k)))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function deskFelt() {
  return ctex('fdesk', 1024, 512, (x, w, h) => {
    const s = w / 2.9, px = v => (v + 1.45) * s, pz = v => (v + .725) * s;
    x.fillStyle = '#4a111b'; x.fillRect(0, 0, w, h);
    const g = x.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * .6); g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const b of BOX) {
      const [bg, fg] = COL[b.v], X = px(b.x0), Z = pz(b.z0), W = (b.x1 - b.x0) * s, H = (b.z1 - b.z0) * s;
      x.fillStyle = bg; x.globalAlpha = .9; x.beginPath(); x.roundRect(X, Z, W, H, 14); x.fill(); x.globalAlpha = 1;
      x.strokeStyle = '#e2c98f'; x.lineWidth = 3; x.stroke();
      x.fillStyle = fg; x.font = `700 ${.16 * s}px ${FONT_T}`; x.fillText('x' + b.v, X + W / 2, Z + H * .32);
      x.font = `700 ${.04 * s}px ${FONT}`; x.globalAlpha = .8; x.fillText('PAIE ' + b.v + ' POUR 1', X + W / 2, Z + H * .88); x.globalAlpha = 1;
    }
    x.fillStyle = 'rgba(226,201,143,.7)'; x.font = `600 ${.045 * s}px ${FONT}`; x.fillText('BANQUE : TOUTES LES MISES SONT PERDUES', px(0), pz(.5));
  });
}

export function buildFortune(scene) {
  const M = mats(), root = new THREE.Group(); scene.add(root);
  // ----- roue -----
  const wheel = new THREE.Group(); wheel.position.set(WX, WY, WZ); root.add(wheel);
  mesh(new THREE.CylinderGeometry(RW + .32, RW + .32, .1, 96).rotateX(Math.PI / 2), M.woodDark, 0, 0, -.12, wheel); // fond fixe
  mesh(new THREE.TorusGeometry(RW + .3, .05, 12, 128), M.brass, 0, 0, -.06, wheel);
  const disk = new THREE.Group(); wheel.add(disk);
  const face = mesh(new THREE.CircleGeometry(RW, 128), new THREE.MeshStandardMaterial({ map: wheelFace(), roughness: .38, metalness: .05 }), 0, 0, .04, disk); face.castShadow = false;
  mesh(new THREE.CylinderGeometry(RW, RW, .1, 128, 1, true).rotateX(Math.PI / 2), M.wood, 0, 0, -.01, disk);
  mesh(new THREE.TorusGeometry(RW, .055, 14, 160), M.brass, 0, 0, .04, disk);
  // picots entre les cases
  const pegs = new THREE.InstancedMesh(new THREE.CylinderGeometry(.022, .022, .16, 12).rotateX(Math.PI / 2), M.chrome, N);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < N; i++) { const a = Math.PI / 2 - (i * SEG + SEG / 2); m4.makeTranslation(Math.cos(a) * (RW - .08), Math.sin(a) * (RW - .08), .1); pegs.setMatrixAt(i, m4); }
  disk.add(pegs);
  // moyeu
  mesh(new THREE.CylinderGeometry(.22, .26, .12, 48).rotateX(Math.PI / 2), M.brass, 0, 0, .1, wheel);
  mesh(new THREE.SphereGeometry(.12, 24, 16), M.brass, 0, 0, .16, wheel);
  // ardillon (languette en cuir sur pivot laiton)
  const flap = new THREE.Group(); flap.position.set(0, RW + .32, .16); wheel.add(flap);
  mesh(new THREE.CylinderGeometry(.06, .06, .12, 24).rotateX(Math.PI / 2), M.brass, 0, 0, 0, flap);
  const tongue = new THREE.Group(); flap.add(tongue);
  const tg = new THREE.Shape(); tg.moveTo(-.07, 0); tg.lineTo(.07, 0); tg.lineTo(.012, -.42); tg.lineTo(-.012, -.42); tg.closePath();
  mesh(new THREE.ExtrudeGeometry(tg, { depth: .025, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 2 }), M.leatherRed, 0, 0, -.01, tongue);
  // ampoules autour
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.04, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd890, toneMapped: false }), 48);
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; m4.makeTranslation(Math.cos(a) * (RW + .3), Math.sin(a) * (RW + .3), .02); bulbs.setMatrixAt(i, m4); bulbs.setColorAt(i, new THREE.Color(1, 1, 1)); }
  wheel.add(bulbs);

  // ----- pupitre de mise -----
  const desk = new THREE.Group(); desk.position.set(DX, 0, DZ); root.add(desk);
  mesh(new RoundedBoxGeometry(2.9, .82, 1.6, 4, .05), M.woodDark, 0, .41, 0, desk);
  mesh(slab(roundRect(3.04, 1.74, .12), .06, .02), M.wood, 0, DTOP - .1, 0, desk);
  mesh(new RoundedBoxGeometry(3.06, .05, .08, 3, .02), M.leather, 0, DTOP - .015, .84, desk);
  const felt = mesh(fitUV(flatShape(roundRect(2.9, 1.45, .08)), -1.45, 1.45, -.725, .725), feltMat('#4a111b', deskFelt()), 0, DTOP - .02, -.06, desk);
  felt.castShadow = false;
  mesh(new THREE.BoxGeometry(2.92, .03, 1.5), M.brass, 0, .84, -.06, desk).castShadow = false;
  const slots = Object.fromEntries(BOX.map(b => [b.v, stackSlot(desk, b.cx, DTOP - .015, b.cz - .06 + .02)]));
  const hl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2d68a, transparent: true, opacity: .16, depthWrite: false, toneMapped: false }));
  hl.visible = false; hl.renderOrder = 2; desk.add(hl);

  let rot = 0, spinning = false, bets = {}, chip = 0, flashUntil = 0, winIdx = -1;
  const total = () => Object.values(bets).reduce((a, c) => a + c, 0);
  const paint = () => OPTS.forEach(v => slots[v].userData.set(bets[v] || 0));
  function ui(msg, cls) {
    if (seated()?.id !== 'fortune') return;
    if (msg !== undefined) bar.msg(msg, cls);
    bar.info(`Mises <b>${fmt(total())}</b><span class="sep">|</span>Maximum ${fmt(limit() * 5)} par tour`);
    chip = bar.chips(chipValues(), chip || undefined, v => { chip = v; });
    bar.buttons([{ k: 'clear', label: 'Reprendre', dis: spinning || !total() }, { k: 'spin', label: 'Faire tourner', sub: 'Espace', cls: 'main', dis: spinning || !total() }]);
  }
  function place(v, amt) {
    if (spinning) return;
    if (total() + amt > limit() * 5) return ui('Limite de mise atteinte pour ce tour (' + fmt(limit() * 5) + ').', 'bad');
    if (!bet(amt, false)) return ui('Pas assez de jetons.', 'bad');
    bets[v] = (bets[v] || 0) + amt; paint(); ui('Mise posée sur x' + v + '.');
  }
  function back() { const t = total(); bets = {}; refund(t); paint(); }
  async function spin() {
    if (spinning || !total()) return;
    spinning = true; winIdx = -1; ui('Ça tourne…');
    wagered(total()); const idx = ri(N), val = FVALS[idx], placed = bets; bets = {};
    // angle final : la case idx sous l'ardillon (en haut)
    const cur = ((rot % TAU) + TAU) % TAU, want = idx * SEG, extra = ((want - cur) % TAU + TAU) % TAU;
    const a0 = rot, a1 = rot + extra + TAU * (3 + Math.floor(Math.random() * 2)) + (Math.random() - .5) * SEG * .6;
    await tween(5200, k => { rot = lerp(a0, a1, 1 - Math.pow(1 - k, 3.4)); });
    const w = val && placed[val] ? placed[val] * (val + 1) : 0;
    win(w, 'à la roue');
    OPTS.forEach(v => { if (!(placed[v] && v === val)) { const s = slots[v]; if (s.userData.get()) { const from = s.position.clone(); tween(600, k => { s.position.set(from.x, from.y, lerp(from.z, -.75, ease(k))); }).then(() => { s.userData.set(0, false); s.position.copy(from); }); } } });
    if (w) { flashUntil = performance.now() + 2500; winIdx = idx; }
    bar.banner(val ? 'x' + val + (w ? ' · +' + fmt(w) : ' · pas sur ta case') : 'Banque · la maison rafle tout', w ? 'win' : 'lose', 3000);
    ui(val ? `x${val} ! ` + (w ? `Tu gagnes ${fmt(w)} jetons.` : 'Pas sur ta case.') : 'BANQUE. La maison rafle tout.', w ? 'good' : '');
    setTimeout(() => { if (!spinning) OPTS.forEach(v => { if (!bets[v]) slots[v].userData.set(0); }); }, 2200);
    spinning = false; ui();
  }
  const boxAt = e => { const h = pick(e, [felt]); if (!h) return null; const p = desk.worldToLocal(h.point.clone()); p.z += .06; return BOX.find(b => p.x >= b.x0 && p.x < b.x1 && p.z >= b.z0 && p.z < b.z1) || null; };
  function open() {
    sitDown({
      id: 'fortune', activity: 'à la roue de la fortune', pos: [WX, 2.5, -21.5], look: [WX, 2.35, WZ], at: [WX, -25.7, 0],
      onClick: e => { const b = boxAt(e); if (b) place(b.v, chip || chipValues()[0]); },
      onMove: e => { const b = boxAt(e); if (!b || spinning) { hl.visible = false; bar.hint(''); return; } hl.visible = true; hl.scale.set(b.x1 - b.x0, 1, b.z1 - b.z0); hl.position.set(b.cx, DTOP - .01, b.cz - .06); bar.hint('x' + b.v + ' · paie ' + b.v + ' pour 1', e); },
      onKey: e => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); spin(); } },
      onExit: () => { hl.visible = false; bar.hint(''); if (!spinning) back(); },
    });
    bar.open('Grande roue', 'Roue de la fortune');
    bar.buttons([], k => { if (k === 'spin') spin(); if (k === 'clear' && !spinning) { back(); ui('Mises reprises.'); } });
    ui('Pose tes jetons sur le pupitre.');
  }
  const col = new THREE.Color();
  let idleT = 0;
  function frame(dt, t) {
    if (!G.me || Math.hypot(G.me.x - WX, G.me.z - WZ) > 26) return;
    if (!spinning && seated()?.id !== 'fortune') { idleT += dt; rot += dt * .06; } // la roue tourne doucement au repos
    disk.rotation.z = rot;
    // ardillon : soulevé par chaque picot qui passe
    const ph = (((rot - SEG / 2) % SEG) + SEG) % SEG / SEG; // 0 → 1 entre deux picots
    const lift = ph > .82 ? (ph - .82) / .18 : ph < .12 ? 1 - ph / .12 : 0;
    tongue.rotation.z = -lift * .32;
    const fl = t < flashUntil;
    for (let i = 0; i < 48; i++) { const on = fl ? ((t / 100 | 0) + i) % 2 : ((t / 320 | 0) + i) % 6 !== 0; col.setScalar(on ? 1 : .2); bulbs.setColorAt(i, col); }
    bulbs.instanceColor.needsUpdate = true;
  }
  return { open, frame, root };
}
