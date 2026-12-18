// Plus ou moins en 3D : petite table ronde, sabot, carte retournée, gain en jeu en jetons sur le tapis
import { THREE, TAU, mats, feltMat, ctex, fitUV, slab, flatShape, ellipseShape, ring, mesh, stackSlot, bar, pick, sitDown, seated, ease, lerp, tween, FONT_T, FONT, chipValues, makeCard, moveCard, tag, CARD_W, CARD_H } from './common.js';
import { hiloOdds, hv } from '../games/solo.js';
import { randCard } from '../cards.js';
import { G, bet, win, toast } from '../ui.js';
import { fmt } from '../util.js';

const CX = 3.5, CZ = -22, TOP = .9, R = 1.06, RF = .9;
const DECK = [-.55, -.32], CUR = [0, -.14], HIST = k => [.34 + k * .1, -.4 + k * .02], CS = 1.45;
const x2 = v => 'x' + v.toFixed(2).replace('.', ',');

function drawFelt(x, W) {
  const s = W / (2 * RF), p = v => (v + RF) * s;
  x.fillStyle = '#0e5a3a'; x.fillRect(0, 0, W, W);
  const g = x.createRadialGradient(W / 2, W / 2, 20, W / 2, W / 2, W / 2); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(0,0,0,.3)'); x.fillStyle = g; x.fillRect(0, 0, W, W);
  x.strokeStyle = 'rgba(226,201,143,.85)'; x.lineWidth = 3; x.beginPath(); x.arc(W / 2, W / 2, (RF - .06) * s, 0, TAU); x.stroke();
  x.textAlign = 'center'; x.textBaseline = 'middle';
  // emplacement de la carte
  x.setLineDash([10, 8]); x.strokeStyle = 'rgba(226,201,143,.45)'; x.beginPath(); x.roundRect(p(CUR[0] - CARD_W * .73 - .02), p(CUR[1] - CARD_H * .73 - .02), (CARD_W * 1.45 + .04) * s, (CARD_H * 1.45 + .04) * s, 10); x.stroke(); x.setLineDash([]);
  // flèches plus haut / plus bas
  for (const [cx, up] of [[-.42, true], [.42, false]]) {
    const cy = .3; x.strokeStyle = '#e2c98f'; x.lineWidth = 3; x.beginPath(); x.roundRect(p(cx - .25), p(cy - .14), .5 * s, .28 * s, 16); x.stroke();
    x.fillStyle = '#e2c98f'; x.beginPath(); const ax = p(cx - .17), ay = p(cy), d = up ? -1 : 1; x.moveTo(ax - 18, ay - d * 10); x.lineTo(ax, ay + d * 14); x.lineTo(ax + 18, ay - d * 10); x.closePath(); x.fill();
    x.font = `700 ${.06 * s}px ${FONT_T}`; x.fillStyle = '#efe3c6'; x.fillText(up ? 'PLUS HAUT' : 'PLUS BAS', p(cx + .06), p(cy) + 3);
  }
  x.strokeStyle = '#e2c98f'; x.lineWidth = 3; x.beginPath(); x.arc(p(0), p(.6), .13 * s, 0, TAU); x.stroke();
  x.fillStyle = 'rgba(226,201,143,.8)'; x.font = `700 ${.032 * s}px ${FONT}`; x.fillText('MISE', p(0), p(.6) + .18 * s);
  x.fillStyle = 'rgba(201,162,74,.5)'; x.font = `italic 600 ${.06 * s}px ${FONT_T}`; x.fillText('Égalité = perdu · encaisse quand tu veux', p(0), p(-.66));
}

export function buildHilo(scene) {
  const M = mats(), root = new THREE.Group(); root.position.set(CX, 0, CZ); scene.add(root);
  mesh(slab(ellipseShape(R - .03, R - .03, 96), .1, .02, 64), M.wood, 0, TOP - .16, 0, root);
  mesh(new THREE.CylinderGeometry(.16, .22, .66, 32), M.woodDark, 0, .41, 0, root);
  mesh(new THREE.CylinderGeometry(.55, .62, .08, 48), M.black, 0, .04, 0, root);
  mesh(new THREE.TorusGeometry(.6, .012, 8, 64).rotateX(Math.PI / 2), M.brass, 0, .085, 0, root);
  mesh(slab(ring(ellipseShape(R, R, 96), ellipseShape(RF + .01, RF + .01, 96)), .03, .04, 64, 6), M.leather, 0, TOP - .04, 0, root);
  const felt = mesh(fitUV(flatShape(ellipseShape(RF + .02, RF + .02, 96)), -RF, RF, -RF, RF), feltMat('#0e5a3a', ctex('hilofelt', 1024, 1024, drawFelt)), 0, TOP - .02, 0, root);
  felt.castShadow = false;
  // sabot (pile de cartes)
  const deck = new THREE.Group(); deck.position.set(DECK[0], TOP - .02, DECK[1]); deck.rotation.y = .25; root.add(deck);
  for (let k = 0; k < 14; k++) { const c = makeCard(''); c.scale.setScalar(CS); c.userData.flip.rotation.z = Math.PI; c.position.y = .002 + k * .0016; c.rotation.y = (Math.random() - .5) * .04; deck.add(c); }
  const potSlot = stackSlot(root, 0, TOP - .015, .6);
  const upTag = tag(.2, .06), dnTag = tag(.2, .06);
  upTag.position.set(-.42, TOP + .05, .52); dnTag.position.set(.42, TOP + .05, .52); root.add(upTag, dnTag);

  let cur = null, curCard = null, hist = [], pot = 0, stake = 0, streak = 0, busy = false;
  const zones = [{ k: 'hi', x0: -.67, x1: -.17, z0: .16, z1: .44 }, { k: 'lo', x0: .17, x1: .67, z0: .16, z1: .44 }];
  function ui(msg, cls) {
    if (seated()?.id !== 'hilo') return;
    if (msg !== undefined) bar.msg(msg, cls);
    const up = cur && pot ? hiloOdds(cur, true) : 0, dn = cur && pot ? hiloOdds(cur, false) : 0;
    upTag.userData.set(''); dnTag.userData.set('');
    bar.info(pot ? `Gain en jeu <b>${fmt(pot)}</b><span class="sep">|</span>Série de ${streak}` : 'Cotes justes à 95 % · plus c\'est risqué, plus ça rapporte');
    stake = bar.chips(pot ? [] : chipValues(), stake || undefined, v => { stake = v; });
    bar.buttons(pot ? [
      { k: 'hi', label: 'Plus haut', sub: up ? x2(up) : '', cls: 'main', dis: busy || !up },
      { k: 'lo', label: 'Plus bas', sub: dn ? x2(dn) : '', cls: 'main', dis: busy || !dn },
      { k: 'cash', label: 'Encaisser', sub: fmt(pot), dis: busy },
    ] : [{ k: 'go', label: 'Tirer une carte', sub: stake ? 'mise ' + fmt(stake) : '', cls: 'main', dis: busy }]);
  }
  function drawCard(code) {
    const c = makeCard(code); c.scale.setScalar(CS); c.position.set(DECK[0], TOP + .03, DECK[1]); c.rotation.y = .25; c.userData.flip.rotation.z = Math.PI; root.add(c);
    return moveCard(c, new THREE.Vector3(CUR[0], TOP - .01 + hist.length * .0004, CUR[1]), { yaw: 0, up: true, dur: 520, lift: .12 }).then(() => c);
  }
  function retire() { // l'ancienne carte part sur le côté
    if (!curCard) return;
    const c = curCard; curCard = null; hist.unshift(c);
    hist.forEach((h, k) => moveCard(h, new THREE.Vector3(HIST(k)[0], TOP - .012 + .0006 * (6 - k), HIST(k)[1]), { yaw: -.2 + k * .06, up: true, dur: 380, lift: .03 }));
    while (hist.length > 5) { const o = hist.pop(); tween(300, k => { o.position.y = TOP - .01 - k * .05; }).then(() => root.remove(o)); }
  }
  function clearAll() { [...hist, curCard].filter(Boolean).forEach(c => moveCard(c, new THREE.Vector3(DECK[0] + .1, TOP + .02, DECK[1] - .25), { up: false, dur: 420 }).then(() => root.remove(c))); hist = []; curCard = null; }
  async function act(k) {
    if (busy) return;
    if (k === 'go') {
      if (pot) return; const v = stake || chipValues()[0];
      if (!bet(v)) return ui('Pas assez de jetons.', 'bad');
      busy = true; clearAll(); pot = v; streak = 0; potSlot.userData.set(pot); cur = randCard(); ui('…');
      curCard = await drawCard(cur); busy = false; ui('Plus haut ou plus bas ?'); return;
    }
    if (!pot) return;
    if (k === 'cash') { const p = pot; pot = 0; win(p, 'au plus ou moins'); slideHome(); bar.banner('Encaissé · +' + fmt(p), 'win'); return ui('Tu encaisses ' + fmt(p) + ' jetons.', 'good'); }
    const up = k === 'hi', m = hiloOdds(cur, up); if (!m) return;
    busy = true; ui('…');
    const nx = randCard(), was = hv(cur), ok = up ? hv(nx) > was : hv(nx) < was;
    retire(); cur = nx; curCard = await drawCard(nx);
    if (ok) { pot = Math.floor(pot * m); streak++; potSlot.userData.set(pot); busy = false; ui('Bien vu ! ' + x2(m), 'good'); }
    else {
      pot = 0; const s = potSlot, from = s.position.clone();
      tween(550, x => { s.position.set(lerp(from.x, 0, ease(x)), from.y, lerp(from.z, -1.2, ease(x))); }).then(() => { s.userData.set(0, false); s.position.copy(from); });
      bar.banner('Raté · la carte était ' + (hv(nx) === was ? 'égale' : up ? 'plus basse' : 'plus haute'), 'lose');
      busy = false; ui('Raté.', 'bad');
    }
  }
  function slideHome() { const s = potSlot, from = s.position.clone(); tween(500, x => { s.position.set(from.x, from.y, lerp(from.z, 1.4, ease(x))); }).then(() => { s.userData.set(0, false); s.position.copy(from); }); }
  const zoneAt = e => { const h = pick(e, [felt]); if (!h) return null; const p = root.worldToLocal(h.point.clone()); return zones.find(z => p.x >= z.x0 && p.x < z.x1 && p.z >= z.z0 && p.z < z.z1) || null; };
  function open() {
    sitDown({
      id: 'hilo', activity: 'au plus ou moins', pos: [CX, 1.55, CZ + 1.15], look: [CX, TOP - .35, CZ - .2], at: [CX, CZ + 1.5, 0],
      onClick: e => { const z = zoneAt(e); if (z && pot) act(z.k); },
      onMove: e => { const z = zoneAt(e); bar.hint(z && pot ? (z.k === 'hi' ? 'Plus haut' : 'Plus bas') + ' · ' + x2(hiloOdds(cur, z.k === 'hi')) : '', e); },
      onKey: e => { if (e.repeat) return; if (e.code === 'ArrowUp' || e.code === 'KeyW') act('hi'); if (e.code === 'ArrowDown' || e.code === 'KeyS') act('lo'); if (e.code === 'Space') act(pot ? 'cash' : 'go'); },
      // se lever avec un gain en jeu = encaisser
      onExit: () => { bar.hint(''); if (pot) { const p = pot; pot = 0; win(p, 'au plus ou moins'); potSlot.userData.set(0); toast('Plus ou moins : ' + fmt(p) + ' jetons encaissés'); } },
    });
    bar.open('Carte suivante', 'Plus ou moins');
    bar.buttons([], act);
    ui(pot ? 'Plus haut ou plus bas ?' : 'Choisis ta mise et tire une carte.');
  }
  return { open, frame() {}, root };
}
