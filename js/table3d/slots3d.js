// Machines à sous en 3D : vrais rouleaux cylindriques, levier animé, fronton lumineux (normales et VIP)
import { THREE, RoundedBoxGeometry, TAU, mats, ctex, mesh, bar, pick, sitDown, seated, ease, easeOut, lerp, tween, FONT_T, FONT, chipValues, label } from './common.js';
import { SYM, pickSym, slotWin } from '../games/solo.js';
import { G, bet, win } from '../ui.js';
import { fmt } from '../util.js';

const MACHINES = [[19.1, -4, false], [19.1, -7, false], [19.1, -10, false], [19.1, -21, true], [19.1, -24, true]];
const STRIP = [0, 5, 1, 3, 2, 4, 5, 1, 3, 2, 4, 5]; // index dans SYM, 12 arrêts par rouleau
const NS = STRIP.length, STEP = TAU / NS, RR = .2, RW = .2;
const SCOL = { '7': '#a3172a', BAR: '#141212', '★': '#b8892e', '♦': '#1f4f9a', '♠': '#141212', '♥': '#a3172a' };

function reelTex() {
  return ctex('reelstrip', 1536, 256, (x, w, h) => {
    const cw = w / NS;
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#d9d2c2'); g.addColorStop(.5, '#fbf8f1'); g.addColorStop(1, '#d9d2c2'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    STRIP.forEach((si, k) => {
      const s = SYM[si], cx = (k + .5) * cw;
      x.save(); x.translate(cx, h / 2); x.rotate(Math.PI / 2);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      if (s[0] === 'BAR') {
        x.fillStyle = '#141212'; x.beginPath(); x.roundRect(-74, -34, 148, 68, 10); x.fill();
        x.strokeStyle = '#c9a24a'; x.lineWidth = 4; x.stroke(); x.fillStyle = '#f3ead4'; x.font = `800 46px ${FONT}`; x.fillText('BAR', 0, 3);
      } else if (s[0] === '7') {
        x.font = `900 ${cw * .9}px ${FONT_T}`; x.lineWidth = 8; x.strokeStyle = '#c9a24a'; x.strokeText('7', 0, 6); x.fillStyle = SCOL['7']; x.fillText('7', 0, 6);
      } else {
        x.font = `${cw * .8}px 'DejaVu Sans', 'Segoe UI Symbol', serif`; x.fillStyle = SCOL[s[0]]; x.fillText(s[0], 0, 6);
      }
      x.restore();
      x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(k * cw, 0, 2, h);
    });
  });
}
function payTex(vip) {
  return ctex('slotpay' + vip, 512, 256, (x, w, h) => {
    x.fillStyle = vip ? '#0b0a0a' : '#2a070d'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#c9a24a'; x.lineWidth = 3; x.strokeRect(8, 8, w - 16, h - 16);
    x.fillStyle = '#e2c27a'; x.font = `700 26px ${FONT_T}`; x.textAlign = 'center'; x.fillText(vip ? 'Salon VIP · gains' : 'Table des gains', w / 2, 40);
    x.font = `700 21px ${FONT}`; x.textAlign = 'left';
    SYM.forEach((s, i) => { const cx = 40 + (i % 2) * 236, cy = 82 + Math.floor(i / 2) * 44; x.fillStyle = '#f3ead4'; x.fillText(`${s[0]} ${s[0]} ${s[0]}`, cx, cy); x.fillStyle = '#e2c27a'; x.fillText('x' + s[2], cx + 140, cy); });
    x.fillStyle = 'rgba(243,234,212,.7)'; x.font = `600 17px ${FONT}`; x.textAlign = 'center'; x.fillText('Deux premiers identiques : x2', w / 2, h - 22);
  });
}

function buildMachine(root, vip, k) {
  const M = mats();
  const body = vip ? M.black : new THREE.MeshPhysicalMaterial({ color: 0x5c0f1f, roughness: .32, clearcoat: 1, clearcoatRoughness: .15 });
  const trim = M.brass, g = new THREE.Group(); root.add(g);
  // meuble
  mesh(new RoundedBoxGeometry(1.08, .92, .86, 4, .05), body, 0, .46, -.02, g);
  mesh(new RoundedBoxGeometry(1.12, .06, .9, 3, .02), trim, 0, .93, -.02, g);
  const deck = mesh(new RoundedBoxGeometry(1.02, .08, .34, 3, .03), M.black, 0, .99, .26, g); deck.rotation.x = .28;
  mesh(new RoundedBoxGeometry(1.06, 1.22, .2, 4, .05), body, 0, 1.6, -.32, g);
  const panel = new THREE.Shape(); panel.moveTo(-.53, -.61); panel.lineTo(.53, -.61); panel.lineTo(.53, .61); panel.lineTo(-.53, .61); panel.closePath();
  const ph = new THREE.Path(); ph.moveTo(-.4, -.27); ph.lineTo(-.4, .17); ph.lineTo(.4, .17); ph.lineTo(.4, -.27); ph.closePath(); panel.holes.push(ph);
  mesh(new THREE.ExtrudeGeometry(panel, { depth: .03, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 3 }), body, 0, 1.6, .17, g);
  mesh(new THREE.BoxGeometry(1.0, .02, .42), body, 0, 2.2, -.02, g);
  for (const s of [-1, 1]) mesh(new RoundedBoxGeometry(.05, 1.26, .66, 2, .02), trim, s * .54, 1.6, -.1, g);
  // fenêtre des rouleaux
  mesh(new THREE.BoxGeometry(.82, .46, .02), new THREE.MeshStandardMaterial({ color: 0x0a0808, roughness: .9 }), 0, 1.55, -.21, g);
  const frame = new THREE.Shape(); frame.moveTo(-.45, -.28); frame.lineTo(.45, -.28); frame.lineTo(.45, .28); frame.lineTo(-.45, .28); frame.closePath();
  const hole = new THREE.Path(); hole.moveTo(-.39, -.21); hole.lineTo(-.39, .21); hole.lineTo(.39, .21); hole.lineTo(.39, -.21); hole.closePath(); frame.holes.push(hole);
  mesh(new THREE.ExtrudeGeometry(frame, { depth: .02, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 3 }), trim, 0, 1.55, .215, g);
  mesh(new THREE.PlaneGeometry(.78, .42), M.glass, 0, 1.55, .235, g).castShadow = false;
  const rt = reelTex(), rmat = [new THREE.MeshStandardMaterial({ map: rt, roughness: .45, emissive: 0xffffff, emissiveMap: rt, emissiveIntensity: .28 }), new THREE.MeshStandardMaterial({ color: 0x2a2424, metalness: .6, roughness: .4 }), new THREE.MeshStandardMaterial({ color: 0x2a2424, metalness: .6, roughness: .4 })];
  const reels = [-1, 0, 1].map(i => {
    const r = new THREE.Group(); r.position.set(i * .255, 1.55, -.01); g.add(r);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(RR, RR, RW, 48, 1), rmat); cyl.rotation.z = Math.PI / 2; r.add(cyl);
    r.rotation.x = (Math.floor(Math.random() * NS) + .5) * STEP; return r;
  });
  // ligne de gain
  mesh(new THREE.BoxGeometry(.8, .005, .004), new THREE.MeshBasicMaterial({ color: 0xc9a24a, toneMapped: false }), 0, 1.55, .2, g);
  // table des gains
  mesh(new THREE.PlaneGeometry(.86, .43), new THREE.MeshStandardMaterial({ map: payTex(vip), roughness: .4, emissive: 0xffffff, emissiveMap: payTex(vip), emissiveIntensity: .35 }), 0, 2.0, .225, g);
  // fronton lumineux
  const top = new THREE.Group(); top.position.set(0, 2.21, -.1); g.add(top);
  const arch = new THREE.Shape(); arch.moveTo(-.55, 0); arch.lineTo(.55, 0); arch.lineTo(.55, .22); arch.quadraticCurveTo(.55, .5, 0, .52); arch.quadraticCurveTo(-.55, .5, -.55, .22); arch.closePath();
  mesh(new THREE.ExtrudeGeometry(arch, { depth: .5, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 3 }).translate(0, 0, -.25), body, 0, 0, 0, top);
  const signTex = ctex('slotsign' + vip, 512, 200, (x, w, h) => {
    x.fillStyle = '#120607'; x.fillRect(0, 0, w, h);
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6dc94'); gr.addColorStop(1, '#b8892e');
    x.fillStyle = gr; x.font = `700 ${vip ? 92 : 78}px ${FONT_T}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(vip ? 'Prestige' : ['Jackpot', 'Sept d\'or', 'Fortune'][k % 3], w / 2, h * .46);
    x.fillStyle = 'rgba(246,220,148,.65)'; x.font = `700 22px ${FONT}`; x.fillText(vip ? 'SALON VIP · MISES x10' : 'LE GRAND FLAMBEUR', w / 2, h * .84);
  });
  const sign = mesh(new THREE.PlaneGeometry(.92, .36), new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 1.1, roughness: .5 }), 0, .25, .277, top);
  sign.castShadow = false;
  // ampoules du fronton (InstancedMesh)
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.018, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd890, toneMapped: false }), 22);
  const m4 = new THREE.Matrix4(); const pts = arch.getSpacedPoints(21);
  for (let i = 0; i < 22; i++) { m4.makeTranslation(pts[i].x * .96, pts[i].y * .96 + .02, .28); bulbs.setMatrixAt(i, m4); bulbs.setColorAt(i, new THREE.Color(1, 1, 1)); }
  top.add(bulbs);
  // boutons
  const btn = (x, col) => { const b = mesh(new THREE.CylinderGeometry(.035, .035, .025, 20), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .6, roughness: .3 }), x, 1.04, .3, g); b.rotation.x = .28; return b; };
  const spinBtn = btn(.3, 0xd9a441); btn(-.3, 0x8a1a28); btn(-.18, 0x8a1a28);
  // écran des crédits
  const lcd = label(.5, .08, { px: 400, bg: '#070506', color: '#e2c27a', font: FONT, weight: 800 });
  lcd.position.set(0, 1.21, .225); g.add(lcd);
  // bac à pièces
  mesh(new RoundedBoxGeometry(.5, .1, .12, 2, .02), trim, 0, .3, .43, g);
  mesh(new THREE.BoxGeometry(.44, .05, .06), M.black, 0, .31, .48, g);
  // levier (côté droit du joueur)
  const lever = new THREE.Group(); lever.position.set(.6, 1.3, -.05); g.add(lever);
  mesh(new THREE.CylinderGeometry(.07, .07, .09, 24).rotateZ(Math.PI / 2), trim, .02, 0, 0, lever);
  const arm = new THREE.Group(); arm.position.x = .07; lever.add(arm);
  mesh(new THREE.CylinderGeometry(.014, .018, .5, 12), M.chrome, 0, .25, 0, arm);
  const knob = mesh(new THREE.SphereGeometry(.055, 24, 16), new THREE.MeshPhysicalMaterial({ color: vip ? 0x111111 : 0x8a1020, roughness: .15, clearcoat: 1 }), 0, .52, 0, arm);
  arm.rotation.x = -.18;
  // tabouret
  const stool = new THREE.Group(); stool.position.set(0, 0, .95); g.add(stool);
  mesh(new THREE.CylinderGeometry(.2, .23, .03, 32), M.brassDark, 0, .015, 0, stool);
  mesh(new THREE.CylinderGeometry(.03, .03, .62, 12), M.chrome, 0, .33, 0, stool);
  mesh(new RoundedBoxGeometry(.4, .08, .4, 3, .035).scale(1, 1, 1), new THREE.MeshStandardMaterial({ map: M.leather.map, normalMap: M.leather.normalMap, color: vip ? 0x222222 : 0xb0303a, roughness: .5 }), 0, .66, 0, stool);
  mesh(new THREE.TorusGeometry(.17, .012, 8, 32).rotateX(Math.PI / 2), M.chrome, 0, .3, 0, stool);
  return { g, reels, arm, knob, bulbs, lcd, spinBtn, vip };
}

export function buildSlots(scene) {
  const root = new THREE.Group(); scene.add(root);
  const list = MACHINES.map(([x, z, vip], k) => { const m = buildMachine(root, vip, k); m.g.position.set(x - .25, 0, z); m.g.rotation.y = -Math.PI / 2; m.x = x; m.z = z; return m; });
  let cur = null, stake = 0, busy = false, flashUntil = 0;
  const ui = (msg, cls) => {
    if (seated()?.id !== 'slots' || !cur) return;
    if (msg !== undefined) bar.msg(msg, cls);
    stake = bar.chips(chipValues(), stake || chipValues()[0], v => { stake = v; ui(); });
    bar.info(`Mise <b>${fmt(stake)}</b><span class="sep">|</span>7 7 7 paie x150`);
    bar.buttons([{ k: 'spin', label: 'Tirer le levier', sub: 'Espace', cls: 'main', dis: busy }]);
    if (!busy) cur.lcd.userData.set('MISE ' + fmt(stake));
  };
  async function spin() {
    const m = cur; if (!m || busy) return;
    if (!bet(stake || chipValues()[0])) return ui('Pas assez de jetons. Passe au guichet.', 'bad');
    const st = stake || chipValues()[0];
    busy = true; ui('…'); m.lcd.userData.set('BONNE CHANCE');
    // levier
    tween(260, k => { m.arm.rotation.x = lerp(-.18, 1.25, ease(k)); }).then(() => tween(420, k => { m.arm.rotation.x = lerp(1.25, -.18, easeOut(k)); }));
    const res = [pickSym(), pickSym(), pickSym()];
    await Promise.all(m.reels.map((r, i) => {
      const stops = STRIP.map((s, k) => (SYM[s] === res[i] ? k : -1)).filter(k => k >= 0), k = stops[Math.floor(Math.random() * stops.length)];
      const a0 = r.rotation.x, base = Math.ceil(a0 / TAU) * TAU, target = base + (4 + i * 1.5) * TAU + (k + .5) * STEP;
      return tween(1300 + i * 420, t => { const e = 1 - Math.pow(1 - t, 3.2); r.rotation.x = lerp(a0, target + .06, e) - (t > .9 ? .06 * Math.sin((t - .9) / .1 * Math.PI / 2) : 0); }, 120);
    }));
    m.reels.forEach(r => { r.rotation.x = ((r.rotation.x % TAU) + TAU) % TAU; });
    const w = slotWin(res, st);
    win(w, 'aux machines à sous');
    if (w) { flashUntil = performance.now() + (w >= st * 20 ? 4000 : 1800); bar.banner((w >= st * 20 ? 'Jackpot ! ' : 'Gagné · ') + '+' + fmt(w), 'win'); }
    m.lcd.userData.set(w ? 'GAIN ' + fmt(w) : 'MISE ' + fmt(st));
    busy = false; ui(w ? (w >= st * 20 ? 'JACKPOT ! ' : 'Gagné ! ') + '+' + fmt(w) + ' jetons' : 'Perdu. La machine te remercie.', w ? 'good' : '');
  }
  function open(st, vip) {
    cur = list.reduce((b, m) => (Math.hypot(m.x - st.x, m.z - st.z) < Math.hypot(b.x - st.x, b.z - st.z) ? m : b), list[0]);
    const m = cur;
    sitDown({
      id: 'slots', activity: vip ? 'au salon VIP' : 'aux machines à sous',
      pos: [m.x - 2.55, 1.72, m.z], look: [m.x - .25, 1.62, m.z], at: [m.x - 1.4, m.z, Math.PI / 2],
      onClick: e => { const h = pick(e, [m.arm, m.spinBtn]); if (h) spin(); },
      onMove: e => { bar.hint(pick(e, [m.arm, m.spinBtn]) ? 'Tirer le levier' : '', e); },
      onKey: e => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); spin(); } },
      onExit: () => { bar.hint(''); },
    });
    bar.open(vip ? 'Salon VIP' : 'Machine à sous', vip ? 'Machine Prestige' : 'Machine à sous');
    bar.buttons([], k => { if (k === 'spin') spin(); });
    ui('Choisis ta mise et tire le levier.');
  }
  const col = new THREE.Color();
  function frame(dt, t) {
    // ampoules : chenillard lent, clignotement rapide après un gain
    const fl = t < flashUntil;
    for (const m of list) {
      const near = G.me && Math.hypot(G.me.x - m.x, G.me.z - m.z) < 16; if (!near) continue;
      for (let i = 0; i < 22; i++) { const on = fl && m === cur ? ((t / 90 | 0) + i) % 2 : ((t / 260 | 0) + i) % 4 !== 0; col.setScalar(on ? 1 : .18); m.bulbs.setColorAt(i, col); }
      m.bulbs.instanceColor.needsUpdate = true;
    }
  }
  return { open, frame, root };
}
