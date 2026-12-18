// Poker Texas Hold'em en 3D : table ovale 6 places, rebord cuir, cartes et jetons sur le tapis
import { THREE, RoundedBoxGeometry, TAU, mats, feltMat, ctex, fitUV, slab, flatShape, ellipseShape, ring, mesh, stackSlot, bar, pick, sitDown, seated, now, ease, lerp, tween, FONT_T, FONT, makeCard, moveCard, tag, makeChair, setPose, CARD_W } from './common.js';
import { norm, tick, SEATS, BB, TURN_MS } from '../games/poker.js';
import { bestHand, catOf, CAT } from '../cards.js';
import { Table } from '../table.js';
import { G, take, wagered, addXp } from '../ui.js';
import { fmt } from '../util.js';

const CX = 8, CZ = -12, TOP = .9, OZ = .2;   // centre de l'ovale décalé vers les joueurs
const A = 2.75, B = 1.75, RAIL = .24;
const SEAT_T = Array.from({ length: SEATS }, (_, i) => -Math.PI / 2 + (i + 1) * TAU / (SEATS + 1));
const at = (t, da, db = da) => [Math.cos(t) * (A + da), OZ + Math.sin(t) * (B + db)];
const BUYS = [100, 200, 500, 1000, 2000];

function drawFelt(x, W, H) {
  const sx = W / (2 * A), px = v => (v + A) * sx, pz = v => (v - OZ + B) * sx;
  x.fillStyle = '#0e5a3a'; x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * .55); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  // ligne de mise
  x.strokeStyle = 'rgba(216,183,101,.65)'; x.lineWidth = 5;
  x.beginPath(); x.ellipse(W / 2, H / 2, (A - .78) * sx, (B - .66) * sx, 0, 0, TAU); x.stroke();
  x.lineWidth = 1.5; x.beginPath(); x.ellipse(W / 2, H / 2, (A - .74) * sx, (B - .62) * sx, 0, 0, TAU); x.stroke();
  // emplacements des cartes communes
  x.strokeStyle = 'rgba(233,220,184,.3)'; x.lineWidth = 2; x.setLineDash([9, 7]);
  for (let k = 0; k < 5; k++) { const cx = px((k - 2) * (CARD_W + .03)), cz = pz(OZ - .2); x.beginPath(); x.roundRect(cx - CARD_W / 2 * sx, cz - .0825 * sx, CARD_W * sx, .165 * sx, 8); x.stroke(); }
  x.setLineDash([]);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(201,162,74,.55)'; x.font = `italic 600 ${.12 * sx}px ${FONT_T}`; x.fillText('Le Grand Flambeur', px(0), pz(OZ + .42));
  x.fillStyle = 'rgba(233,220,184,.5)'; x.font = `700 ${.045 * sx}px ${FONT}`; x.fillText("TEXAS HOLD'EM  ·  BLINDES 5 / 10", px(0), pz(OZ + .58));
}

export function buildPoker(scene) {
  const M = mats(), root = new THREE.Group(); root.position.set(CX, 0, CZ); scene.add(root);
  const el = (a, b) => { const s = ellipseShape(a, b, 128); s.getPoints(128); return s; };
  const shift = g => { g.translate(0, 0, OZ); return g; };
  mesh(shift(slab(el(A - .04, B - .04), .1, .02, 96)), M.wood, 0, TOP - .16, 0, root);
  mesh(shift(slab(el(A - .9, B - .75), .62, .03, 96)), M.woodDark, 0, .08, 0, root);
  mesh(shift(slab(el(A - .8, B - .65), .08, .01, 96)), M.black, 0, 0, 0, root);
  mesh(shift(slab(ring(el(A, B), ellipseShape(A - RAIL, B - RAIL, 128)), .035, .045, 96, 6)), M.leather, 0, TOP - .045, 0, root);
  // filet de laiton entre bois et cuir
  mesh(shift(slab(ring(el(A + .005, B + .005), ellipseShape(A - .03, B - .03, 128)), .012, 0, 96)), M.brass, 0, TOP - .07, 0, root).castShadow = false;
  const feltTex = ctex('pkfelt', 3072, Math.round(3072 * B / A), drawFelt);
  const felt = mesh(shift(fitUV(flatShape(ellipseShape(A - RAIL + .01, B - RAIL + .01, 128), 128), -A, A, -B, B)), feltMat('#0e5a3a', feltTex), 0, TOP - .02, 0, root);
  felt.castShadow = false;
  SEAT_T.forEach(t => { const [x, z] = at(t, .55), ch = makeChair(.62); ch.position.set(x, 0, z); ch.rotation.y = Math.atan2(x, z - OZ); root.add(ch); });
  // bouton du donneur
  const btnTex = ctex('dealerbtn', 128, 128, (x, w) => { x.fillStyle = '#f3ecdc'; x.beginPath(); x.arc(w / 2, w / 2, w / 2, 0, TAU); x.fill(); x.strokeStyle = '#1a1210'; x.lineWidth = 4; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 10, 0, TAU); x.stroke(); x.fillStyle = '#1a1210'; x.font = `800 30px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('D', w / 2, w / 2 + 2); });
  const dbtn = mesh(new THREE.CylinderGeometry(.045, .045, .014, 28), [new THREE.MeshStandardMaterial({ color: 0xf3ecdc, roughness: .4 }), new THREE.MeshStandardMaterial({ map: btnTex, roughness: .4 }), new THREE.MeshStandardMaterial({ color: 0xf3ecdc })], 0, TOP - .01, 0, root);
  dbtn.visible = false;

  const betSlots = SEAT_T.map(t => { const [x, z] = at(t, -1.0, -.82); return stackSlot(root, x, TOP - .013, z); });
  const stackSlots = SEAT_T.map(t => { const [x, z] = at(t, -.45, -.38); const o = [-Math.sin(t) * .22, Math.cos(t) * .22]; return stackSlot(root, x + o[0], TOP - .013, z + o[1]); });
  const pot = stackSlot(root, 0, TOP - .013, OZ + .2);
  const potTag = tag(.46, .11); potTag.position.set(0, TOP + .16, OZ + .2); root.add(potTag);
  const seatTags = SEAT_T.map(t => { const s = tag(.5, .11); const [x, z] = at(t, -.2, -.15); s.position.set(x, TOP + .5, z); root.add(s); return s; });
  const actTags = SEAT_T.map(t => { const s = tag(.42, .1); const [x, z] = at(t, -.85, -.7); s.position.set(x, TOP + .14, z); root.add(s); return s; });
  const holes = SEAT_T.map(() => []), board = [];
  const holePos = (i, k) => { const t = SEAT_T[i], [x, z] = at(t, -.72, -.58), tx = -Math.sin(t), tz = Math.cos(t); return new THREE.Vector3(x + tx * (k - .5) * .1, TOP - .012 + k * .0012, z + tz * (k - .5) * .1); };
  const holeYaw = i => Math.PI / 2 - Math.atan2(Math.sin(SEAT_T[i]) * B, Math.cos(SEAT_T[i]) * A);
  const boardPos = k => new THREE.Vector3((k - 2) * (CARD_W + .03), TOP - .012, OZ - .2);
  const DECK = [0, OZ - B + .45];

  let S = norm(null), unsubs = null, T = null, sent = '', note = '', xpHand = -1, lastHand = -1, lingering = null, mySeat = -1, chosen = -1, buy = 200, dealQ = 0;
  const myId = () => G.net && G.net.id;
  const poseIds = new Set();
  const watch = on => {
    if (on && !unsubs) unsubs = [G.net.db.on('tables/poker/s', v => { S = norm(v); onState(); })];
    else if (!on && unsubs) { unsubs.forEach(u => u && u()); unsubs = null; }
  };
  function spawn() { const c = makeCard(''); c.position.set(DECK[0], TOP + .05, DECK[1]); c.userData.flip.rotation.z = Math.PI; root.add(c); return c; }
  const delay = (gap = 200) => { const d = Math.max(0, dealQ - performance.now()); dealQ = performance.now() + d + gap; return d; };
  function collect(list) {
    list.forEach((c, k) => { moveCard(c, new THREE.Vector3(DECK[0] + .3, TOP + .02, DECK[1]), { up: false, dur: 520, delay: k * 50 }).then(() => root.remove(c)); });
    list.length = 0;
  }
  function onState() {
    const s = S, me = myId();
    if (s.hand !== lastHand || s.ph === 'wait') { if (holes.some(h => h.length) || board.length) { holes.forEach(collect); collect(board); } if (s.ph !== 'wait') lastHand = s.hand; }
    // cartes privées : face visible pour soi et à l'abattage
    s.seats.forEach((z, i) => {
      const inHand = z.id && z.inHand && !z.folded && s.ph !== 'wait';
      if (!inHand) { if (holes[i].length) collect(holes[i]); return; }
      const mine = z.id === me, codes = (mine ? s.holes[me] : s.show[z.id]) || [];
      while (holes[i].length < 2) { const k = holes[i].length, c = spawn(); holes[i].push(c); c.userData.wantUp = false; moveCard(c, holePos(i, k), { yaw: holeYaw(i), up: false, dur: 450, delay: delay(150) }); }
      holes[i].forEach((c, k) => { if (codes[k] && !c.userData.wantUp) { c.userData.wantUp = true; c.userData.setFace(codes[k]); moveCard(c, holePos(i, k), { yaw: holeYaw(i), up: true, dur: 420, delay: delay(120), lift: .05, tilt: mine ? 0 : 0 }); } });
    });
    while (board.length < s.board.length) { const k = board.length, c = spawn(); c.userData.setFace(s.board[k]); board.push(c); moveCard(c, boardPos(k), { up: true, dur: 520, delay: delay(260) }); }
    if (s.board.length < board.length) collect(board);
    // jetons
    s.seats.forEach((z, i) => {
      const bs = betSlots[i];
      if (z.bet < bs.userData.get() && s.ph === 'hand' && !bs.userData.moving) { // fin de tour d'enchères : les mises rejoignent le pot
        const from = bs.position.clone(); bs.userData.moving = true;
        tween(500, k => { bs.position.lerpVectors(from, pot.position, ease(k)); }).then(() => { bs.position.copy(from); bs.userData.moving = false; bs.userData.set(S.seats[i].bet, false); });
      } else if (!bs.userData.moving) bs.userData.set(z.bet);
      stackSlots[i].userData.set(z.id ? z.stack : 0);
      const turn = s.ph === 'hand' && s.turn === i;
      seatTags[i].userData.set(z.id && z.id !== me ? z.n + ' · ' + fmt(z.stack) : '', turn ? 'turn' : z.folded ? 'lose' : '');
      actTags[i].userData.set(z.id && z.last ? z.last : '', /Relance|Tapis/.test(z.last) ? 'gold' : '');
      if (z.id && z.id !== me && G.peers && G.peers.has(z.id)) { const t = SEAT_T[i], [x, zz] = at(t, .55); setPose(z.id, { x: CX + x, z: CZ + zz, yaw: Math.atan2(x, zz - OZ), y: -.06, sit: true, tag: 'pk' }); poseIds.add(z.id); }
    });
    for (const id of poseIds) if (!s.seats.some(z => z.id === id)) { setPose(id, null); poseIds.delete(id); }
    pot.userData.set(s.pot); potTag.userData.set(s.pot ? 'Pot · ' + fmt(s.pot) : '');
    if (s.dealer >= 0 && s.ph !== 'wait') { const [x, z] = at(SEAT_T[s.dealer], -.95, -.62), o = [-Math.sin(SEAT_T[s.dealer]) * .2, Math.cos(SEAT_T[s.dealer]) * .2]; dbtn.visible = true; dbtn.position.set(x - o[0], TOP - .01, z - o[1]); } else dbtn.visible = false;
    // XP à la fin de la main, selon ce qu'on a mis au pot
    const i = s.seats.findIndex(z => z.id === me), z = s.seats[i];
    if (z && z.inHand && s.ph === 'show' && xpHand !== s.hand && seated()?.id === 'poker') { xpHand = s.hand; if (z.total > 0) { wagered(z.total); addXp(3); } if (s.msg) bar.banner(s.msg, s.msg.startsWith(z.n + ' ') ? 'win' : '', 3800); }
    ui();
  }
  const stateKey = (s, mi) => [s.hand, s.ph, s.street, s.turn, s.cur, mi].join('|');

  function ui() {
    const st = seated(); if (!st || st.id !== 'poker') return;
    const s = S, me = myId(), i = s.seats.findIndex(z => z.id === me), z = s.seats[i], left = Math.max(0, (s.until - now()) / 1000);
    mySeat = i;
    const wait = sent && sent === stateKey(s, i);
    let msg = '', btns = [];
    if (i < 0) {
      if (chosen < 0) msg = 'Table complète. Tu regardes la partie.';
      else {
        msg = 'Choisis ta cave pour t\'asseoir.';
        const buys = BUYS.filter(v => v <= Math.max(100, G.data.chips));
        if (!buys.includes(buy)) buy = buys[Math.min(1, buys.length - 1)];
        btns = [...buys.map(v => ({ k: 'buy' + v, label: fmt(v), cls: v === buy ? 'main' : '' })), { k: 'sit', label: "S'asseoir", sub: 'cave ' + fmt(buy), cls: 'main' }];
      }
    } else if (s.ph === 'hand' && s.turn === i) {
      const toCall = Math.max(0, s.cur - z.bet), inc = s.street < 2 ? BB : BB * 2;
      msg = toCall ? 'À toi : ' + fmt(Math.min(toCall, z.stack)) + ' pour suivre.' : 'À toi de parler.';
      btns = [{ k: 'fold', label: 'Se coucher', cls: 'red', dis: wait }, { k: 'call', label: toCall ? 'Suivre' : 'Parole', sub: toCall ? fmt(Math.min(toCall, z.stack)) : '', cls: 'main', dis: wait },
        { k: 'raise', label: 'Relancer', sub: '+' + inc, dis: wait || !(z.stack > toCall && s.raises < 4) }, { k: 'allin', label: 'Tapis', sub: fmt(z.stack), dis: wait || !(z.stack > toCall) }];
    } else {
      if (s.ph === 'wait') msg = s.seats.filter(x => x.id && x.stack >= BB).length < 2 ? 'En attente d\'un autre joueur.' : 'Prochaine main dans un instant.';
      else if (s.ph === 'hand') msg = s.turn >= 0 ? 'Au tour de ' + s.seats[s.turn].n + '.' : 'Le croupier distribue…';
      else msg = s.msg || 'Fin de la main.';
      if (!(z.inHand && s.ph === 'hand')) btns = [{ k: 'rebuy', label: 'Recaver', sub: '100' }];
    }
    bar.msg(note || msg, note ? 'bad' : '');
    bar.timer(s.ph === 'hand' && s.turn >= 0 ? left : s.ph === 'wait' && s.until ? left : 0, s.ph === 'hand' ? TURN_MS / 1000 : 4);
    const hole = (z && s.holes[me]) || [], mine = hole.length ? CAT[catOf(bestHand([...hole, ...s.board]))] : '';
    bar.info(z ? `Tapis <b>${fmt(z.stack)}</b>${mine && z.inHand && !z.folded ? `<span class="sep">|</span>Ta main : <b>${mine}</b>` : ''}<span class="sep">|</span>Blindes 5 / 10` : 'Six places · blindes 5 / 10 · relances de 10 puis 20');
    bar.chips([]);
    bar.buttons(btns);
  }
  function action(k) {
    const s = S, me = myId(), i = s.seats.findIndex(z => z.id === me);
    note = '';
    if (k.startsWith('buy')) { buy = +k.slice(3); ui(); return; }
    if (!T) return;
    if (k === 'sit') {
      if (i >= 0 || chosen < 0) return;
      if (s.seats[chosen].id) { const f = s.seats.findIndex(z => !z.id); if (f < 0) { note = 'Plus de place libre.'; ui(); return; } chosen = f; }
      if (!take(buy)) { note = 'Pas assez de jetons pour cette cave. Passe au guichet.'; ui(); return; }
      T.act('sit', { seat: chosen, name: G.data.name, amt: buy }); aim(chosen); ui(); return;
    }
    if (i < 0) return;
    if (k === 'rebuy') { if (!take(100)) { note = 'Pas assez de jetons pour recaver.'; ui(); return; } T.act('rebuy', { amt: 100 }); return; }
    if (sent && sent === stateKey(s, i)) return;
    sent = stateKey(s, i); T.act(k, { u: s.until }); ui();
  }
  function aim(i) { // caméra à la place i (ou en retrait si la table est pleine)
    const t = SEAT_T[i >= 0 ? i : 2], [sx, sz] = at(t, i >= 0 ? .3 : 1.4), [lx, lz] = at(t, -A * .75, -B * .75);
    G.focus = { pos: [CX + sx, i >= 0 ? 1.62 : 1.9, CZ + sz], look: [CX + lx * .55, TOP - .25, CZ + OZ + (lz - OZ) * .55] };
    const [ax, az] = at(t, .55); Object.assign(G.me, { x: CX + ax, z: CZ + az, yaw: Math.atan2(ax, az - OZ) });
  }
  function open() {
    watch(true);
    if (lingering) lingering();
    T = new Table(G.net, 'poker', tick); T.onState = v => { S = norm(v); onState(); };
    const s = S, me = G.me;
    let i = s.seats.findIndex(z => z.id === myId());
    if (i < 0) { let best = -1, bd = 1e9; s.seats.forEach((z, k) => { if (z.id) return; const [x, zz] = at(SEAT_T[k], .55), d = Math.hypot(CX + x - me.x, CZ + zz - me.z); if (d < bd) { bd = d; best = k; } }); chosen = best; } else chosen = i;
    sent = ''; note = '';
    sitDown({
      id: 'poker', activity: 'au poker', pos: [0, 0, 0], look: [0, 0, 0],
      onKey: e => { const s = S; if (s.ph === 'hand' && s.turn === mySeat && !e.repeat) { if (e.code === 'KeyF') action('fold'); if (e.code === 'KeyC' || e.code === 'Space') action('call'); if (e.code === 'KeyR') action('raise'); } },
      onExit: () => {
        const t = T; T = null; if (!t) return;
        t.onState = null; t.act('leave');
        const t0 = Date.now(), stop = () => { clearInterval(iv); if (lingering === stop) lingering = null; t.close(); };
        const iv = setInterval(() => { if (!norm(t.s).seats.some(z => z.id === G.net.id) || Date.now() - t0 > 15000) stop(); }, 300);
        lingering = stop;
      },
    });
    aim(chosen);
    bar.open("Texas Hold'em", 'Poker');
    bar.buttons([], action);
    ui();
  }
  let acc = 0;
  function frame(dt) {
    const me = G.me, near = seated()?.id === 'poker' || (me && Math.hypot(me.x - CX, me.z - CZ) < 18);
    if (G.data && G.net) watch(near);
    acc += dt; if (acc > .25) { acc = 0; ui(); }
  }
  const debug = () => ({ ph: S.ph, hand: S.hand, holes: holes.map(h => h.map(c => (c.userData.wantUp ? c.userData.code : '?'))), board: board.length, mySeat, pot: pot.userData.get(), stacks: stackSlots.map(s => s.userData.get()) });
  return { open, frame, root, debug };
}
