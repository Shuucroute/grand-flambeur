// Blackjack en 3D : table en demi-lune, 5 places, sabot, cartes distribuées et retournées en 3D
import { THREE, RoundedBoxGeometry, TAU, mats, feltMat, ctex, fitUV, slab, flatShape, mesh, stackSlot, stackFor, bar, pick, sitDown, seated, now, ease, lerp, tween, FONT_T, FONT, chipValues, makeCard, moveCard, makeChip, CHIP_H, tag, arcText, makeChair, setPose, V2, CARD_W } from './common.js';
import { norm, tick, SEATS, TURN_MS, BET_MS } from '../games/blackjack.js';
import { bjValue } from '../cards.js';
import { Table } from '../table.js';
import { G, bet, wagered } from '../ui.js';
import { fmt } from '../util.js';

const CX = -1, CZ = -11.5, TOP = .9;
const ZC = -1.6, RAD = 2.2, RAIL = .2;           // corde (côté croupière), rayon de la demi-lune
const SEAT_A = Array.from({ length: SEATS }, (_, i) => .42 + i * .575); // angle de chaque place (0 = côté +x, gauche de la croupière)
const polar = (a, r) => [Math.cos(a) * r, ZC + Math.sin(a) * r];
const SHOE = [1.42, ZC + .34], DISCARD = [-1.42, ZC + .32];

function demiLune(r, zc) {
  const s = new THREE.Shape(); const n = 64;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; const p = V2(Math.cos(a) * r, zc + Math.sin(a) * r); i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y); }
  s.closePath(); return s;
}
function railShape() {
  const s = new THREE.Shape(), n = 64, ro = RAD, ri = RAD - RAIL;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI, p = V2(Math.cos(a) * ro, ZC + Math.sin(a) * ro); i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y); }
  for (let i = n; i >= 0; i--) { const a = i / n * Math.PI, p = V2(Math.cos(a) * ri, ZC + Math.sin(a) * ri); s.lineTo(p.x, p.y); }
  s.closePath(); return s;
}

function drawFelt(x, W, H) {
  const X0 = -RAD, X1 = RAD, Z0 = ZC, Z1 = ZC + RAD, px = v => (v - X0) / (X1 - X0) * W, pz = v => (v - Z0) / (Z1 - Z0) * H, s = W / (X1 - X0);
  x.fillStyle = '#0e5a3a'; x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(px(0), pz(ZC + .9), 40, px(0), pz(ZC + .9), W * .6); g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,.25)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const cx = px(0), cy = pz(ZC), line = '#e9dcb8';
  arcText(x, 'LE BLACKJACK PAIE 3 POUR 2', cx, cy, 1.02 * s, Math.PI / 2, `700 ${.085 * s}px ${FONT_T}`, '#d8b765', 1.12);
  arcText(x, 'LA BANQUE TIRE À 16 ET RESTE À 17', cx, cy, .86 * s, Math.PI / 2, `600 ${.05 * s}px ${FONT}`, 'rgba(233,220,184,.85)', 1.25);
  x.strokeStyle = 'rgba(216,183,101,.7)'; x.lineWidth = 5;
  for (const r of [1.13, .74]) { x.beginPath(); x.arc(cx, cy, r * s, .5, Math.PI - .5); x.stroke(); }
  // places : cercle de mise
  SEAT_A.forEach(a => {
    const [bx, bz] = polar(a, RAD - .48);
    x.strokeStyle = line; x.lineWidth = 7; x.beginPath(); x.arc(px(bx), pz(bz), .15 * s, 0, TAU); x.stroke();
    x.lineWidth = 3; x.beginPath(); x.arc(px(bx), pz(bz), .175 * s, 0, TAU); x.stroke();
  });
  // emplacement des cartes de la croupière
  x.strokeStyle = 'rgba(233,220,184,.35)'; x.lineWidth = 2; x.setLineDash([10, 8]);
  x.strokeRect(px(-.32), pz(ZC + .36), .64 * s, .26 * s); x.setLineDash([]);
}

export function buildBlackjack(scene) {
  const M = mats(), root = new THREE.Group(); root.position.set(CX, 0, CZ); scene.add(root);
  // ----- meuble -----
  mesh(slab(demiLune(RAD - .04, ZC + .02), .1, .02), M.wood, 0, TOP - .16, 0, root);
  mesh(slab(demiLune(RAD - .5, ZC + .2), .6, .03), M.woodDark, 0, .1, 0, root);
  mesh(slab(demiLune(RAD - .38, ZC + .12), .1, .01), M.black, 0, 0, 0, root);
  mesh(slab(railShape(), .035, .04, 64, 6), M.leather, 0, TOP - .04, 0, root);
  const feltTex = ctex('bjfelt', 4096, 2048, drawFelt);
  const felt = mesh(fitUV(flatShape(demiLune(RAD - RAIL + .01, ZC + .06), 96), -RAD, RAD, ZC, ZC + RAD), feltMat('#0e5a3a', feltTex), 0, TOP - .02, 0, root);
  fitUV(felt.geometry, -RAD, RAD, ZC, ZC + RAD); felt.castShadow = false;
  // côté croupière : bordure en bois et plateau de jetons
  mesh(new RoundedBoxGeometry(RAD * 2 - .02, .07, .14, 3, .025), M.wood, 0, TOP - .005, ZC + .07, root);
  const tray = new THREE.Group(); tray.position.set(0, TOP - .01, ZC + .18); root.add(tray);
  mesh(new RoundedBoxGeometry(1.05, .05, .2, 2, .015), M.black, 0, 0, 0, tray);
  [1000, 500, 100, 25, 5, 1].forEach((v, i) => { for (let k = 0; k < 9 - (i % 3) * 2; k++) { const c = makeChip(v); c.scale.set(1.2, 1, 1.2); c.position.set(-.42 + i * .168, .03 + k * CHIP_H, 0); c.rotation.y = k; tray.add(c); } });
  // sabot et défausse
  const shoe = new THREE.Group(); shoe.position.set(SHOE[0], TOP - .02, SHOE[1]); shoe.rotation.y = -Math.PI / 2 + .35; root.add(shoe);
  const prof = new THREE.Shape([[-.17, 0], [-.17, .13], [.08, .13], [.18, .035], [.18, 0]].map(([z, y]) => new THREE.Vector2(z, y)));
  const shg = new THREE.ExtrudeGeometry(prof, { depth: .19, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 2 }); shg.rotateY(-Math.PI / 2); shg.translate(.095, 0, 0);
  const sh = mesh(shg, M.black, 0, 0, 0, shoe);
  const cardsIn = mesh(new THREE.BoxGeometry(.15, .02, .2), new THREE.MeshStandardMaterial({ color: 0xf1ebdd, roughness: .6 }), 0, .135, -.04, shoe); cardsIn.castShadow = false;
  mesh(new THREE.BoxGeometry(.21, .016, .016), M.brass, 0, .132, .085, shoe);
  const disc = new THREE.Group(); disc.position.set(DISCARD[0], TOP - .02, DISCARD[1]); disc.rotation.y = .5; root.add(disc);
  mesh(new RoundedBoxGeometry(.16, .14, .2, 2, .012), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .05, transparent: true, opacity: .25, depthWrite: false }), 0, .07, 0, disc);
  const discPile = mesh(new THREE.BoxGeometry(.14, .01, .19), new THREE.MeshStandardMaterial({ color: 0x5c0f1f, roughness: .6 }), 0, .01, 0, disc); discPile.castShadow = false;
  // chaises
  SEAT_A.forEach(a => { const [x, z] = polar(a, RAD + .5), ch = makeChair(.62); ch.position.set(x, 0, z); ch.rotation.y = Math.atan2(x, z - ZC); root.add(ch); });
  // plaque des limites
  const plaque = new THREE.Group(); plaque.position.set(-1.25, TOP - .02, ZC + .17); root.add(plaque);

  // ----- objets de jeu -----
  const seatStacks = SEAT_A.map(a => { const [x, z] = polar(a, RAD - .48); return stackSlot(root, x, TOP - .015, z); });
  const winStacks = SEAT_A.map(a => { const [x, z] = polar(a + .1, RAD - .48); return stackSlot(root, x, TOP - .015, z); });
  const seatTags = SEAT_A.map(a => { const t = tag(.36, .1); const [x, z] = polar(a, RAD - 1.18); t.position.set(x, TOP + .1, z); root.add(t); return t; });
  const nameTags = SEAT_A.map(a => { const t = tag(.44, .1); const [x, z] = polar(a, RAD + .15); t.position.set(x, TOP + .42, z); root.add(t); return t; });
  const dealerTag = tag(.4, .11); dealerTag.position.set(0, TOP + .2, ZC + .5); root.add(dealerTag);
  const hands = SEAT_A.map(() => []), dealer = [];
  const cardPos = (i, k) => { const a = SEAT_A[i], [x, z] = polar(a, RAD - .8), t = [-Math.sin(a), Math.cos(a)]; return new THREE.Vector3(x + t[0] * (k - .5) * .055 + Math.cos(a) * -k * .022, TOP - .012 + k * .0012, z + t[1] * (k - .5) * .055 + Math.sin(a) * -k * .022); };
  const cardYaw = i => Math.PI / 2 - SEAT_A[i];
  const dealerPos = k => new THREE.Vector3((k - .5) * (CARD_W + .02) - (k > 1 ? 0 : 0), TOP - .012 + k * .001, ZC + .49);

  let S = norm(null), unsubs = null, T = null, chip = 0, pending = 0, sent = '', xpRound = -1, xpDone = 0, dealQ = 0, lastRound = -1, shownRes = -1, flash = '', lingering = null, mySeat = -1;
  const myId = () => G.net && G.net.id;
  const watch = on => {
    if (on && !unsubs) unsubs = [G.net.db.on('tables/blackjack/s', v => { S = norm(v); onState(); })];
    else if (!on && unsubs) { unsubs.forEach(u => u && u()); unsubs = null; }
  };
  function spawn(code) { const c = makeCard(code); c.position.set(SHOE[0] - .2, TOP + .02, SHOE[1] + .06); c.rotation.y = .35; c.userData.flip.rotation.z = Math.PI; root.add(c); return c; }
  function deal(list, codes, posFn, yaw, hideIdx = -1) {
    // nouvelles cartes depuis le sabot, l'une après l'autre
    for (let k = list.length; k < codes.length; k++) {
      const hidden = k === hideIdx, c = spawn(hidden ? '' : codes[k]); c.userData.wantUp = !hidden;
      list.push(c); const d = Math.max(0, dealQ - performance.now()); dealQ = performance.now() + d + 230;
      moveCard(c, posFn(k), { yaw, up: !hidden, dur: 480, delay: d });
    }
    // cartes révélées (carte cachée de la croupière)
    list.forEach((c, k) => { if (k !== hideIdx && !c.userData.wantUp && codes[k]) { c.userData.wantUp = true; c.userData.setFace(codes[k]); const d = Math.max(0, dealQ - performance.now()); dealQ = performance.now() + d + 300; moveCard(c, c.position.clone(), { yaw: c.rotation.y, up: true, dur: 420, delay: d, lift: .05 }); } });
  }
  function collect(list) {
    list.forEach((c, k) => { moveCard(c, new THREE.Vector3(DISCARD[0], TOP + .03, DISCARD[1]), { yaw: .5, up: false, dur: 520, delay: k * 60 }).then(() => root.remove(c)); });
    list.length = 0;
  }
  function onState() {
    const s = S;
    if (s.round !== lastRound || (s.ph === 'bet' && s.seats.every(z => !z.cards.length) && (hands.some(h => h.length) || dealer.length))) {
      if (lastRound !== -1) { hands.forEach(collect); collect(dealer); winStacks.forEach(w => w.userData.set(0)); }
      lastRound = s.round; shownRes = -1;
    }
    const hideHole = s.ph === 'play' || s.ph === 'bet';
    s.seats.forEach((z, i) => { if (z.cards.length < hands[i].length) collect(hands[i]); deal(hands[i], z.cards, k => cardPos(i, k), cardYaw(i)); });
    if (s.dealer.length < dealer.length) collect(dealer);
    deal(dealer, s.dealer, dealerPos, 0, hideHole ? 1 : -1);
    // mises
    s.seats.forEach((z, i) => {
      const mine = z.id === myId();
      if (!(s.ph === 'res' && lost[i] === s.round)) seatStacks[i].userData.set(z.bet || (mine && s.ph === 'bet' ? pending : 0));
      nameTags[i].userData.set(z.id && !mine ? z.n : '', s.ph === 'play' && s.turn === i ? 'turn' : '');
      const v = z.cards.length ? bjValue(z.cards) : 0;
      seatTags[i].userData.set(mine ? '' : z.res ? z.res.replace(/ · \+\d+/, '') : v ? String(v) : '', z.res ? (/Gagn|Blackjack !/.test(z.res) ? 'win' : /Égalité/.test(z.res) ? '' : 'lose') : '');
      if (z.id && !mine && G.peers && G.peers.has(z.id)) { const a = SEAT_A[i], [x, zz] = polar(a, RAD + .5); setPose(z.id, { x: CX + x, z: CZ + zz, yaw: Math.atan2(x, zz - ZC), y: -.06, sit: true, tag: 'bj' }); }
    });
    // joueurs qui ne sont plus assis : on rend leur position
    for (const id of poseIds) if (!s.seats.some(z => z.id === id)) { setPose(id, null); poseIds.delete(id); }
    s.seats.forEach(z => { if (z.id && z.id !== myId()) poseIds.add(z.id); });
    const dv = s.dealer.length ? bjValue(hideHole ? s.dealer.slice(0, 1) : s.dealer) : 0;
    dealerTag.userData.set(dv ? (hideHole ? dv + ' + ?' : String(dv)) : '', s.ph === 'res' && dv > 21 ? 'lose' : '');
    // résultat : gains posés à côté de la mise, mises perdues ramassées
    if (s.ph === 'res' && shownRes !== s.round) {
      shownRes = s.round;
      s.seats.forEach((z, i) => {
        if (!(z.bet > 0)) return;
        const m = /\+(\d+)/.exec(z.res || ''), pay = m ? +m[1] : 0;
        if (pay > z.bet) winStacks[i].userData.set(pay - z.bet);
        else if (!pay) { lost[i] = s.round; const st = seatStacks[i], from = st.position.clone(); tween(600, k => { st.position.set(lerp(from.x, 0, ease(k)), from.y, lerp(from.z, ZC + .18, ease(k))); }, 700).then(() => { st.userData.set(0, false); st.position.copy(from); }); }
        if (z.id === myId()) bar.banner(z.res.replace(/ · \+(\d+)/, (_, n) => ' · +' + fmt(+n)), pay > z.bet ? 'win' : pay ? '' : 'lose', 3200);
      });
    }
    ui();
  }
  const poseIds = new Set(), lost = [];
  const stateKey = (s, z) => [s.round, s.ph, s.turn, z ? z.bet + ':' + z.cards.length : '-'].join('|');

  function ui() {
    const st = seated(); if (!st || st.id !== 'blackjack') return;
    const s = S, me = myId(), i = s.seats.findIndex(z => z.id === me), z = s.seats[i], left = Math.max(0, (s.until - now()) / 1000);
    mySeat = i;
    // XP comptée quand la donne part réellement
    if (z && z.bet > 0 && s.ph !== 'bet') { if (xpRound !== s.round) { xpRound = s.round; xpDone = 0; } if (z.bet > xpDone) { wagered(z.bet - xpDone); xpDone = z.bet; } }
    if (z && s.ph !== 'bet') pending = 0;
    const wait = sent && sent === stateKey(s, z);
    const max = chipValues().at(-1);
    chip = bar.chips(s.ph === 'bet' && z && !z.bet ? chipValues() : [], chip || undefined, v => { chip = v; });
    let msg = '', btns = [];
    if (i < 0) msg = s.seats.every(x => x.id) ? 'Table complète. Tu regardes la partie.' : 'Installation à ta place…';
    else if (s.ph === 'bet' && !z.bet) {
      msg = pending ? 'Mise prête : ' + fmt(pending) + '. Valide pour jouer.' : 'Clique sur ton cercle de mise pour poser des jetons.';
      btns = [{ k: 'clear', label: 'Effacer', dis: !pending }, { k: 'bet', label: 'Miser', sub: pending ? fmt(pending) : '', cls: 'main', dis: !pending || wait }];
    } else if (s.ph === 'bet') msg = s.until ? 'Mise posée. Distribution imminente…' : 'Mise posée. En attente des autres joueurs.';
    else if (s.ph === 'play' && s.turn === i) {
      msg = 'À toi de jouer · ' + bjValue(z.cards);
      btns = [{ k: 'hit', label: 'Carte', cls: 'main', dis: wait }, { k: 'stand', label: 'Je reste', dis: wait }, { k: 'dbl', label: 'Doubler', sub: fmt(z.bet), dis: wait || z.cards.length !== 2 || G.data.chips < z.bet }];
    } else if (s.ph === 'play') msg = "Au tour de " + (s.seats[s.turn]?.n || '…') + '.';
    else if (s.ph === 'dealer') msg = 'La croupière joue…';
    else msg = z && z.res ? z.res.replace(/ · \+(\d+)/, (_, n) => ' · +' + fmt(+n)) : 'Prochaine donne dans un instant.';
    bar.msg(flash || msg, flash ? 'bad' : '');
    bar.timer(s.ph === 'play' && s.turn >= 0 ? left : s.ph === 'bet' && s.until ? left : 0, s.ph === 'play' ? TURN_MS / 1000 : BET_MS / 1000);
    bar.info(z ? `Place ${i + 1}<span class="sep">|</span>Mise maximale ${fmt(max)}<span class="sep">|</span>Blackjack payé 3 pour 2` : 'Cinq places · la croupière tire jusqu\'à 16');
    bar.buttons(btns);
  }
  function action(k) {
    const s = S, z = s.seats.find(x => x.id === myId()); if (!z || !T) return;
    flash = '';
    if (k === 'clear') { pending = 0; seatStacks[mySeat].userData.set(0); ui(); return; }
    if (sent && sent === stateKey(s, z)) return;
    if (k === 'bet') { if (s.ph !== 'bet' || z.bet || !pending) return; if (!bet(pending, false)) { flash = 'Pas assez de jetons. Passe au guichet.'; ui(); return; } T.act('bet', { amt: pending }); }
    else if (k === 'dbl') { if (z.cards.length !== 2 || !bet(z.bet, false)) return; T.act('dbl', { amt: z.bet, u: s.until }); }
    else T.act(k, { u: s.until });
    sent = stateKey(s, z); ui();
  }
  function addChip() {
    const s = S, z = s.seats[mySeat]; if (!z || s.ph !== 'bet' || z.bet) return;
    const max = chipValues().at(-1), v = chip || chipValues()[0];
    if (pending + v > max) { flash = 'Mise maximale : ' + fmt(max) + '.'; ui(); return; }
    if (pending + v > G.data.chips) { flash = 'Pas assez de jetons.'; ui(); return; }
    flash = ''; pending += v; seatStacks[mySeat].userData.set(pending); ui();
  }
  function open() {
    watch(true);
    if (lingering) lingering();
    T = new Table(G.net, 'blackjack', tick); T.onState = v => { S = norm(v); onState(); };
    const me = G.me, s = S;
    let i = s.seats.findIndex(z => z.id === myId());
    if (i < 0) { let best = -1, bd = 1e9; s.seats.forEach((z, k) => { if (z.id) return; const [x, zz] = polar(SEAT_A[k], RAD + .5), d = Math.hypot(CX + x - me.x, CZ + zz - me.z); if (d < bd) { bd = d; best = k; } }); i = best; if (i >= 0) T.act('sit', { seat: i, name: G.data.name }); }
    mySeat = i; pending = 0; sent = ''; flash = '';
    const a = SEAT_A[i >= 0 ? i : 2], [sx, sz] = polar(a, RAD + (i >= 0 ? .22 : 1.2)), [lx, lz] = polar(a, .75);
    sitDown({
      id: 'blackjack', activity: 'au blackjack',
      pos: [CX + sx, i >= 0 ? 1.42 : 1.75, CZ + sz], look: [CX + lx, TOP - .25, CZ + lz], at: [CX + polar(a, RAD + .5)[0], CZ + polar(a, RAD + .5)[1], Math.atan2(sx, sz - ZC)],
      onClick: e => {
        if (mySeat < 0) return;
        const h = pick(e, [felt, seatStacks[mySeat]]); if (!h) return;
        const p = root.worldToLocal(h.point.clone()), [bx, bz] = polar(SEAT_A[mySeat], RAD - .48);
        if (Math.hypot(p.x - bx, p.z - bz) < .26) addChip();
      },
      onMove: e => {
        if (mySeat < 0) return;
        const h = pick(e, [felt]); if (!h) { bar.hint(''); return; }
        const p = root.worldToLocal(h.point.clone()), [bx, bz] = polar(SEAT_A[mySeat], RAD - .48);
        const s = S, z = s.seats[mySeat];
        bar.hint(Math.hypot(p.x - bx, p.z - bz) < .26 && s.ph === 'bet' && z && !z.bet ? 'Poser un jeton de ' + fmt(chip || chipValues()[0]) : '', e);
      },
      onKey: e => { if (e.code === 'Space' && !e.repeat) { const s = S; if (s.ph === 'play' && s.turn === mySeat) action('hit'); else if (s.ph === 'bet') action('bet'); } },
      onExit: () => {
        bar.hint('');
        if (pending) { seatStacks[mySeat]?.userData.set(0); pending = 0; }
        const t = T; T = null; if (!t) return;
        t.onState = null; t.act('leave');
        const t0 = Date.now(), stop = () => { clearInterval(iv); if (lingering === stop) lingering = null; t.close(); };
        const iv = setInterval(() => { if (!norm(t.s).seats.some(z => z.id === G.net.id) || Date.now() - t0 > 15000) stop(); }, 300);
        lingering = stop;
      },
    });
    bar.open('Table à cinq places', 'Blackjack');
    bar.buttons([], action);
    ui();
  }
  let acc = 0;
  function frame(dt) {
    const me = G.me, near = seated()?.id === 'blackjack' || (me && Math.hypot(me.x - CX, me.z - CZ) < 18);
    if (G.data && G.net) watch(near);
    acc += dt; if (acc > .25) { acc = 0; if (seated()?.id === 'blackjack') { const s = S; if (s.seats[mySeat]?.id !== myId()) mySeat = s.seats.findIndex(z => z.id === myId()); ui(); } }
  }
  const debug = () => ({ ph: S.ph, round: S.round, seats: hands.map(h => h.length), faces: hands.map(h => h.filter(c => c.userData.wantUp).length), dealer: dealer.length, mySeat, stacks: seatStacks.map(s => s.userData.get()) });
  return { open, frame, root, debug };
}
