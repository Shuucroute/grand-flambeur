// Point d'entrée : connexion, contrôles, boucle de jeu, petits boulots, autres joueurs
import * as THREE from 'three';
import { FIREBASE } from './config.js';
import { localDB, firebaseDB } from './db.js';
import { Net, MAX_PLAYERS } from './net.js';
import { buildWorld, drawBoard } from './world.js';
import { initRender } from './render.js';
import { makeAvatar, setHat, setName, bubble, animate, splatOn, T } from './avatar.js';
import { G, hud, earnCash, toast, chatLine, openModal, closeModal, modalOpen, win, refund, addXp, splatHTML } from './ui.js';
import { unlocked, unlockLevel } from './progress.js';
import { $, clamp, rnd, fmt, esc, COLORS, safeColor, safeName, sleep } from './util.js';
import { openGuichet, openBar, openWardrobe, openSlots, openDice, openFortune, openHilo, openScratch, openRocket } from './games/solo.js';
import { openBlackjack } from './games/blackjack.js';
import { openRoulette } from './games/roulette.js';
import { openPoker } from './games/poker.js';

const OPEN = {
  guichet: openGuichet, bar: openBar, wardrobe: openWardrobe, slots: openSlots, slotsvip: openSlots, dice: openDice, fortune: openFortune,
  hilo: openHilo, scratch: openScratch, rocket: openRocket, blackjack: openBlackjack, roulette: openRoulette, poker: openPoker,
  vipgate: () => toast(G.data.level >= 8 ? 'Le videur s\'écarte : « Bienvenue au salon VIP. »' : '« Salon VIP à partir du niveau 8. Circulez. »'),
};
// Texte de l'invite quand la table existe en 3D (on s'assoit au lieu d'ouvrir une fenêtre)
const SEAT = { roulette: 'prendre place à la table de roulette', blackjack: 's\'asseoir à la table de blackjack', poker: 's\'asseoir à la table de poker', dice: 'prendre place à la table de dés', hilo: 'prendre place au plus ou moins', fortune: 'approcher de la roue de la fortune', slots: 's\'asseoir à la machine à sous', slotsvip: 's\'asseoir à la machine VIP (mises x10)' };
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const NEEDS = { slots: 'slots', slotsvip: 'vip', dice: 'dice', fortune: 'fortune', hilo: 'hilo', scratch: 'scratch', rocket: 'rocket', blackjack: 'blackjack', roulette: 'roulette', poker: 'poker' };

// ---------- démarrage ----------
let db, net, R, scene, cam, W, myAv;
const me = { x: 0, z: 9, yaw: 0, pitch: .3, moving: false, holding: false, onPed: false };
const peers = new Map();
const keys = new Set();

(async function boot() {
  $('lmode').textContent = 'Connexion au serveur…';
  try { db = FIREBASE ? await firebaseDB(FIREBASE) : localDB(); }
  catch (e) { console.error(e); db = localDB(); $('lerr').textContent = 'Serveur injoignable : mode hors ligne.'; }
  $('lmode').textContent = db.mode === 'online' ? `Serveur en ligne · ${MAX_PLAYERS} joueurs maximum` : 'Mode hors ligne : tu joues seul (ou avec tes onglets). Le fichier LISEZMOI explique comment activer le multijoueur.';
  $('lmode').classList.toggle('on', db.mode === 'online');
  net = new Net(db); G.net = net;
  try { const last = JSON.parse(localStorage.getItem('gf2_last') || '{}'); if (last.name) $('lname').value = last.name; } catch { /* rien */ }
  $('lform').addEventListener('submit', async e => {
    e.preventDefault(); $('lerr').textContent = ''; $('lgo').disabled = true;
    try {
      const data = await net.login($('lname').value, $('lpin').value);
      try { localStorage.setItem('gf2_last', JSON.stringify({ name: data.name })); } catch { /* rien */ }
      G.data = data; start();
    } catch (err) { $('lerr').textContent = err.message || String(err); $('lgo').disabled = false; }
  });
  await Promise.race([document.fonts.ready, sleep(1500)]);
  setup3D();
  requestAnimationFrame(loop);
  loadTables3D();
})();

// Tables de jeu en 3D (module optionnel) : si le chargement échoue, les fenêtres classiques restent disponibles
async function loadTables3D() {
  try {
    const m = await import('./table3d/index.js');
    if (typeof m.init === 'function') await m.init(G);
  } catch (e) { console.error('Tables 3D indisponibles, fenêtres classiques utilisées.', e); }
}

function setup3D() {
  // Rendu (ombres douces, ACES, reflets, bloom, qualité adaptative) : voir js/render.js
  const rd = initRender($('c'));
  R = rd.R; scene = rd.scene; cam = rd.cam;
  W = buildWorld(scene);
  W.litter.forEach(placeLitter); W.pigeons.forEach(placePigeon); W.poops.forEach(placePoop);
  myAv = makeAvatar(scene, { color: '#e94b3c', name: '' }); myAv.visible = false;
  cam.position.set(0, 6, 22); cam.lookAt(0, 3, 0);
  rd.render.rebuild(); // applique la taille des ombres aux lumières créées par le monde
  // Points d'accroche pour les autres modules (rendu, tables en 3D)
  Object.assign(G, { R, scene, cam, W, me, myAv, peers, keys, onFrame: G.onFrame || [], focus: null, render: rd.render });
}

function start() {
  const d = G.data;
  $('login').hidden = true; $('hudwrap').hidden = false;
  myAv.visible = true; myAv.userData.tag.visible = false; refreshLook();
  // L'invite « clique pour diriger la caméra » disparaît au premier clic ou au bout de 12 s
  setTimeout(hideLockHint, 12000);
  setupHelp();
  G.onLook = refreshLook; G.onLevel = () => refreshLook();
  G.onModal = open => { if (open) keys.clear(); $('lockhint').hidden = !!document.pointerLockElement || open; pushPresence(true); };
  G.onChange.push(renderPlayersSoon);
  hud(); setupInput();
  net.on('players', syncPeers);
  net.on('chat', (m, from) => {
    if (!m || typeof m.m !== 'string') return;
    const text = m.m.slice(0, 160);
    if (m.sys) { chatLine(null, text); return; }
    const p = peers.get(from); if (p) bubble(p.av, text);
    chatLine(p ? p.name : safeName(from), text, p ? p.color : null);
  });
  net.on('throw', (t, from) => { if (t && ['x', 'y', 'z', 'vx', 'vy', 'vz'].every(k => Number.isFinite(t[k]))) spawnProjectile({ ...t, x: clamp(t.x, -45, 45), y: clamp(t.y, 0, 6), z: clamp(t.z, -31, 25) }, from, false); });
  net.on('splat', (s, from) => {
    const p = peers.get(from); const who = p ? p.name : 'Quelqu\'un';
    showSplat(); splatOn(myAv); chatLine(null, who + ' t\'a lancé un caca en pleine tête !');
    net.broadcast('splatted', { id: net.id });
  });
  net.on('splatted', s => { const p = s && peers.get(s.id); if (p) splatOn(p.av); });
  net.on('credit', c => { if (c.w) { win(c.a, c.w); toast('+' + fmt(c.a) + ' jetons ' + c.w); } else refund(c.a); });
  net.leaderboard(rows => { G.board = rows; drawBoard(W, rows); renderBoard(); });
  chatLine(null, `Bienvenue ${d.name} ! Niveau ${d.level}. Gagne des billets dehors, puis échange-les au guichet.`);
  net.broadcast('chat', { sys: 1, m: d.name + ' entre dans la rue.' });
  pushPresence(true);
  setInterval(renderPlayers, 1000);
}
function hideLockHint() { $('lockhint').classList.add('gone'); }
// Aide clavier repliable (touche H), état mémorisé
function setupHelp() {
  const set = open => { $('help').classList.toggle('closed', !open); $('helpbtn').setAttribute('aria-expanded', open); try { localStorage.setItem('gf_help', open ? '1' : '0'); } catch { /* rien */ } };
  let open = true; try { open = localStorage.getItem('gf_help') !== '0'; } catch { /* rien */ }
  set(open);
  G.toggleHelp = () => set($('help').classList.contains('closed'));
  $('helpbtn').onclick = G.toggleHelp;
}
let rpT = 0;
function renderPlayersSoon() { if (!rpT) rpT = setTimeout(() => { rpT = 0; renderPlayers(); }, 300); }
function refreshLook() {
  const d = G.data; myAv.userData.body.color.set(d.color); setHat(myAv, d.hat); setName(myAv, d.name, d.level); pushPresence(true); renderPlayers();
}

// ---------- contrôles ----------
let drag = null;
function setupInput() {
  const cv = $('c');
  addEventListener('keydown', e => {
    if (e.target === $('chatin')) {
      if (e.key === 'Enter') { sendChat($('chatin').value); $('chatin').value = ''; $('chatin').blur(); }
      else if (e.key === 'Escape') $('chatin').blur();
      return;
    }
    if (modalOpen()) { if (e.key === 'Escape') closeModal(); return; }
    if (G.focus) { if (e.key === 'Escape' && G.focusExit) G.focusExit(); if (G.focusKey) G.focusKey(e); if (e.code !== 'Enter') return; }
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Enter') { e.preventDefault(); if (document.pointerLockElement) document.exitPointerLock(); $('chatin').focus(); return; }
    if (e.code === 'Tab') { e.preventDefault(); $('board').hidden = false; renderBoard(); return; }
    if (e.code === 'KeyE' && !e.repeat) interact();
    if (e.code === 'KeyH' && !e.repeat && G.toggleHelp) G.toggleHelp();
    keys.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  });
  addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Tab') $('board').hidden = true; });
  addEventListener('blur', () => keys.clear());
  cv.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    if (G.focus) { if (G.focusClick) G.focusClick(e); return; }
    if (document.pointerLockElement === cv) { if (me.holding) throwPoop(); return; }
    hideLockHint();
    try { const r = cv.requestPointerLock?.(); if (r && r.catch) r.catch(() => {}); } catch { /* rien */ }
  });
  document.addEventListener('mousemove', e => {
    if (document.pointerLockElement !== cv) return;
    me.yaw -= e.movementX * .0025; me.pitch = clamp(me.pitch + e.movementY * .0018, -.15, .95);
  });
  document.addEventListener('pointerlockchange', () => { $('aim').hidden = document.pointerLockElement !== cv; $('lockhint').hidden = !!document.pointerLockElement || modalOpen(); if (document.pointerLockElement) hideLockHint(); });
  // Toucher (secours)
  cv.addEventListener('touchstart', e => { const t = e.touches[0]; drag = { x: t.clientX, y: t.clientY }; }, { passive: true });
  cv.addEventListener('touchmove', e => { if (!drag) return; const t = e.touches[0]; me.yaw -= (t.clientX - drag.x) * .006; me.pitch = clamp(me.pitch + (t.clientY - drag.y) * .003, -.15, .95); drag = { x: t.clientX, y: t.clientY }; }, { passive: true });
  $('mclose').onclick = closeModal;
  $('modal').addEventListener('mousedown', e => { if (e.target === $('modal')) closeModal(); });
  $('bclose').onclick = () => { $('board').hidden = true; };
  $('btnboard').onclick = () => { $('board').hidden = !$('board').hidden; renderBoard(); };
}

// ---------- boucle ----------
let last = performance.now(), statT = 0, statAcc = 0, signSpin = 0, signAcc = 0;
const STATUE_MAX = 45;
const projectiles = [];
function loop(t) {
  const dt = Math.min(.05, (t - last) / 1000); last = t;
  if (G.data) update(dt, t); else idle(t);
  for (const f of G.onFrame || []) { try { f(dt, t); } catch (e) { console.error(e); } }
  if (G.render) G.render(dt, t); else R.render(scene, cam);
  requestAnimationFrame(loop);
}
function idle(t) { const a = t / 9000; cam.position.set(Math.sin(a) * 6, 4.5, 20 + Math.cos(a) * 2); cam.lookAt(0, 4, 0); W.bulbs.forEach((b, i) => { b.visible = ((t / 300 | 0) + i) % 3 !== 0; }); W.spin.forEach(([m, s]) => { m.rotation.y += s / 60; }); }

const inVip = () => me.x > 12.2 && me.z < -17.2;
function update(dt, now) {
  const free = !modalOpen() && !G.focus && document.activeElement !== $('chatin');
  let f = 0, s = 0;
  if (free) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD')) s += 1; if (keys.has('KeyA')) s -= 1;
    if (keys.has('ArrowLeft')) me.yaw += 2.2 * dt; if (keys.has('ArrowRight')) me.yaw -= 2.2 * dt;
  }
  const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
  const sp = ((keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 9.5 : 5.5) * dt, sy = Math.sin(me.yaw), cy = Math.cos(me.yaw);
  me.x += (-sy * f + cy * s) * sp; me.z += (-cy * f - sy * s) * sp; me.moving = l > .05;
  const vipOk = G.data.level >= 8;
  for (const b of W.solids) {
    if (b.tag === 'vip' && vipOk) continue;
    const cx = clamp(me.x, b.x1, b.x2), cz = clamp(me.z, b.z1, b.z2), dx = me.x - cx, dz = me.z - cz, d2 = dx * dx + dz * dz, r = .4;
    if (d2 < r * r) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2); me.x = cx + dx / d * r; me.z = cz + dz / d * r; }
      else { const a = [me.x - b.x1, b.x2 - me.x, me.z - b.z1, b.z2 - me.z], m = Math.min(...a); if (m === a[0]) me.x = b.x1 - r; else if (m === a[1]) me.x = b.x2 + r; else if (m === a[2]) me.z = b.z1 - r; else me.z = b.z2 + r; }
    }
  }
  me.x = clamp(me.x, -42, 42); me.z = clamp(me.z, -29.4, 22.8);
  if (Math.abs(me.x) > 20 && me.z < .7) me.z = .7;
  G.vip = inVip();
  me.onPed = Math.hypot(me.x - W.statue.x, me.z - W.statue.z) < 1.1;
  myAv.position.set(me.x, me.onPed ? .5 : 0, me.z); myAv.rotation.y = me.yaw; animate(myAv, me.moving, now);
  const inside = me.z < -.3 && Math.abs(me.x) < 20;
  if (!modalOpen()) G.activity = inside ? (G.vip ? 'au salon VIP' : 'au casino') : 'dehors';

  // caméra à l'épaule
  const dist = inside ? 4.6 : 6, ch = Math.cos(me.pitch);
  let cx = me.x + sy * dist * ch + cy * .7, cz = me.z + cy * dist * ch - sy * .7, chh = 1.9 + dist * Math.sin(me.pitch) * 1.3;
  if (inside) { cx = clamp(cx, -19.5, 19.5); cz = clamp(cz, -29.5, -.5); chh = clamp(chh, .6, 6.6); }
  else { if (Math.abs(cx) < 20.6 && cz < .8) cz = .8; cz = Math.min(cz, 23.6); chh = Math.max(.6, chh); }
  if (G.focus) {
    // Vue fixe sur une table de jeu en 3D : la caméra glisse vers la place du joueur
    const k = Math.min(1, dt * 4), fp = G.focus.pos, fl = G.focus.look;
    cam.position.lerp(new THREE.Vector3(...fp), k);
    G._look = (G._look || new THREE.Vector3(...fl)).lerp(new THREE.Vector3(...fl), k);
    cam.lookAt(G._look);
  } else {
    G._look = null;
    cam.position.set(cx, chh, cz);
    cam.lookAt(me.x + cy * .7 - sy * 2, 1.7, me.z - sy * .7 - cy * 2);
  }

  W.spin.forEach(([m, sp2]) => { m.rotation.y += sp2 * dt; });
  W.bulbs.forEach((b, i) => { b.visible = ((now / 300 | 0) + i) % 3 !== 0; });
  W.npcs.forEach(n => animate(n, false, now));

  let msg = '';
  // déchets
  for (const o of W.litter) {
    if (o.m.visible) { o.m.rotation.y += dt; if (unlocked(G.data, 'litter') && Math.hypot(o.m.position.x - me.x, o.m.position.z - me.z) < .9) { o.m.visible = false; o.back = now + 7000; earnCash(3, 'déchet ramassé'); } }
    else if (now > o.back) placeLitter(o);
  }
  // pigeons
  for (const p of W.pigeons) {
    const g = p.g;
    if (p.st === 'ground') {
      p.hop -= dt; if (p.hop < 0) { p.hop = rnd(.6, 2.5); g.rotation.y = rnd(0, 7); }
      if (p.hop > 0 && p.hop < .3) { g.position.x = clamp(g.position.x - Math.sin(g.rotation.y) * dt * 1.2, 22, 38); g.position.z = clamp(g.position.z - Math.cos(g.rotation.y) * dt * 1.2, 1, 8.5); }
      g.position.y = p.hop < .3 ? Math.abs(Math.sin(p.hop * 20)) * .12 : 0;
      if (unlocked(G.data, 'pigeons') && Math.hypot(g.position.x - me.x, g.position.z - me.z) < 1.4) { p.st = 'fly'; p.vy = 4; p.vx = rnd(-3, 3); p.vz = rnd(-3, 3); earnCash(2, 'pigeon chassé'); }
    } else if (p.st === 'fly') { p.vy += dt * 2; g.position.x += p.vx * dt; g.position.y += p.vy * dt; g.position.z += p.vz * dt; g.rotation.z = Math.sin(now / 40) * .4; if (g.position.y > 18) { p.st = 'gone'; g.visible = false; p.back = now + 9000; } }
    else if (now > p.back) { placePigeon(p); g.rotation.z = 0; }
  }
  // cacas
  for (const p of W.poops) if (!p.g.visible && now > p.back) placePoop(p);
  // voitures
  for (const c of W.cars) { if (c.dirt < 1 && now > c.cleanUntil) c.dirt = Math.min(1, c.dirt + dt * .05); c.mat.color.copy(c.base).lerp(new THREE.Color(0x5a4630), c.dirt * .75); }
  updateDoor(dt, now);
  // pancarte
  signSpin *= Math.pow(.25, dt); W.signMesh.rotation.y += signSpin * dt; signAcc += Math.abs(signSpin * dt);
  if (signAcc >= Math.PI * 2) { signAcc -= Math.PI * 2; earnCash(1, 'un tour de pancarte'); }

  if (free) {
    const car = W.cars.find(c => Math.abs(me.x - c.x) < 3.3 && Math.abs(me.z - c.z) < 2.2);
    const poop = !me.holding && W.poops.find(p => p.g.visible && Math.hypot(p.g.position.x - me.x, p.g.position.z - me.z) < 1.2);
    const nearSign = Math.hypot(me.x - W.sign.x, me.z - W.sign.z) < 2;
    const door = atDoor();
    if (door) msg = doorMsg();
    else if (car) {
      if (!unlocked(G.data, 'carwash')) msg = 'Laver les voitures : niveau ' + unlockLevel('carwash');
      else if (car.dirt < .3) msg = 'Elle brille déjà. Trouve une voiture plus sale.';
      else if (keys.has('KeyE')) { car.prog += dt / 3; msg = 'Lavage… ' + Math.min(100, Math.round(car.prog * 100)) + ' %'; if (car.prog >= 1) { car.prog = 0; car.dirt = 0; car.cleanUntil = now + 40000; earnCash(25, 'voiture lavée'); } }
      else msg = '<b>E</b> maintenu : laver cette voiture (25 $)';
    } else if (poop) msg = unlocked(G.data, 'poop') ? '<b>E</b> Ramasser ce caca (1 $), puis clic gauche pour le lancer' : 'Ramasser les cacas : niveau ' + unlockLevel('poop');
    else if (nearSign) msg = unlocked(G.data, 'sign') ? 'Appuie plein de fois sur <b>E</b> pour faire tourner la pancarte' : 'Tourner la pancarte : niveau ' + unlockLevel('sign');
    else if (me.onPed) {
      if (!unlocked(G.data, 'statue')) msg = 'Faire la statue : niveau ' + unlockLevel('statue');
      else if (me.moving) { statT = 0; msg = 'Une statue, ça ne bouge pas !'; }
      else if (statT >= STATUE_MAX) msg = 'Les passants se lassent de cette pose. Bouge un peu pour en prendre une nouvelle !';
      else { statT += dt; statAcc += dt; if (statAcc >= 1) { statAcc -= 1; G.data.cash += 2; G.data.stats.worked += 2; addXp(2); hud(); net.save(); } msg = 'Tu fais la statue depuis ' + Math.floor(statT) + ' s · +2 $ par seconde (' + Math.max(0, Math.ceil(STATUE_MAX - statT)) + ' s avant que les passants se lassent)'; }
    } else {
      const st = nearStation();
      if (st) { const need = NEEDS[st.id]; msg = need && !unlocked(G.data, need) ? 'Débloqué au niveau ' + unlockLevel(need) : '<b>E</b> ' + cap(G.tableOpen && G.tableOpen[st.id] && SEAT[st.id] || st.label); }
    }
    if (!me.onPed) { statT = 0; statAcc = 0; }
    if (me.holding && !msg) msg = document.pointerLockElement ? 'Clic gauche : lancer le caca' : 'Clique dans le jeu, puis clic gauche pour lancer le caca';
  }
  const pr = $('prompt'); if (pr.innerHTML !== msg) pr.innerHTML = msg;
  document.body.classList.toggle('seated', !!G.focus);

  // projectiles
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]; p.v.y -= 14 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 8;
    if (p.mine) for (const [id, o] of peers) {
      if (p.hit) break;
      const a = o.av.position; if (Math.hypot(a.x - p.m.position.x, a.z - p.m.position.z) < .6 && p.m.position.y > .3 && p.m.position.y < 2.3) { p.hit = true; net.sendTo(id, 'splat', {}); splatOn(o.av); toast('En plein dans ' + o.name + ' !'); }
    }
    if (p.mine && !p.hit) for (const n of W.npcs) { const a = n.position; if (Math.hypot(a.x - p.m.position.x, a.z - p.m.position.z) < .6 && p.m.position.y < 2.3) { p.hit = true; splatOn(n); toast('Le personnel n\'apprécie pas.'); } }
    if (p.hit || p.m.position.y < .05 || now - p.t > 4000) { scene.remove(p.m); projectiles.splice(i, 1); }
  }

  // autres joueurs
  for (const p of peers.values()) {
    const a = p.av, k = Math.min(1, dt * 10);
    a.position.x += (p.tx - a.position.x) * k; a.position.z += (p.tz - a.position.z) * k;
    let dr = p.ty - a.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); a.rotation.y += dr * k;
    a.position.y = Math.hypot(a.position.x - W.statue.x, a.position.z - W.statue.z) < 1.1 ? .5 : 0;
    animate(a, p.mv, now); a.userData.held.visible = p.ho;
  }
  myAv.userData.held.visible = me.holding;
  pushPresence(false);
}

// ---------- tenir la porte du casino (groom) ----------
const DOOR = { x: 4.3, z: 1.3, r: 1.1, tip: 8, peerTip: 10 };
let client = null, clientNext = 0;
const peerTipAt = new Map();
const atDoor = () => Math.hypot(me.x - DOOR.x, me.z - DOOR.z) < DOOR.r;
function doorMsg() {
  if (!unlocked(G.data, 'door')) return 'Tenir la porte du casino : niveau ' + unlockLevel('door');
  if (client && client.st === 'wait') return 'Un client attend ! <b>E</b> : lui tenir la porte (' + DOOR.tip + ' $ de pourboire)';
  if (client && client.st === 'walk') return 'Un client arrive… prépare-toi à lui ouvrir (<b>E</b> quand il est devant la porte)';
  return 'Tu tiens la porte du casino. Attends les clients (et les joueurs qui entrent).';
}
function updateDoor(dt, now) {
  const on = !modalOpen() && atDoor() && unlocked(G.data, 'door');
  if (!client) {
    if (!on) { clientNext = Math.max(clientNext, now + 1500); return; }
    if (now < clientNext) return;
    const cols = ['#3fb0ff', '#46c26b', '#b05cff', '#ff7ac1', '#ff8a2a', '#1fc7b6', '#f0f0f0'];
    const av = makeAvatar(scene, { color: cols[Math.floor(Math.random() * cols.length)], name: 'Client', hat: Math.random() < .3 ? 'top' : 'none' });
    const x = rnd(-1.2, 1.2); av.position.set(x, 0, 21.5); av.rotation.y = 0;
    client = { av, x, st: 'walk', t: 0 };
    return;
  }
  const a = client.av;
  if (client.st === 'walk') {
    a.position.z -= 3.2 * dt; animate(a, true, now);
    if (a.position.z <= 1.6) { a.position.z = 1.6; client.st = 'wait'; client.t = now + 5000; bubble(a, 'Hum hum…'); }
  } else if (client.st === 'wait') {
    animate(a, false, now);
    if (now > client.t) { client.st = 'in'; bubble(a, 'Bon, j\'ouvre moi-même…'); if (atDoor()) toast('Trop lent ! Le client est entré tout seul.'); }
  } else {
    a.position.z -= 3.2 * dt; animate(a, true, now);
    if (a.position.z < -5) { scene.remove(a); client = null; clientNext = now + rnd(2500, 5000); }
  }
}
function holdDoor() {
  if (!client || client.st !== 'wait') { toast('Personne à qui ouvrir pour l\'instant.'); return; }
  client.st = 'in'; bubble(client.av, Math.random() < .5 ? 'Merci, jeune homme !' : 'Quel service !');
  earnCash(DOOR.tip, 'pourboire du client');
}
// Un vrai joueur qui entre dans le casino pendant qu'on tient la porte = gros pourboire
function peerEntered(id, name) {
  if (!G.data || !unlocked(G.data, 'door') || !atDoor() || modalOpen()) return;
  const now = performance.now(); if (now - (peerTipAt.get(id) || -1e9) < 30000) return;
  peerTipAt.set(id, now); earnCash(DOOR.peerTip, 'tu as tenu la porte à ' + name);
}

function nearStation() { let best = null, bd = 1e9; for (const s of W.stations) { const d = Math.hypot(me.x - s.x, me.z - s.z); if (d < s.r && d < bd) { bd = d; best = s; } } return best; }
function interact() {
  if (!G.data || modalOpen()) return;
  if (atDoor()) { if (unlocked(G.data, 'door')) holdDoor(); else toast('Tenir la porte : niveau ' + unlockLevel('door')); return; }
  if (W.cars.some(c => Math.abs(me.x - c.x) < 3.3 && Math.abs(me.z - c.z) < 2.2)) return;
  if (Math.hypot(me.x - W.sign.x, me.z - W.sign.z) < 2) { if (unlocked(G.data, 'sign')) signSpin = Math.min(signSpin + 2.2, 26); return; }
  const poop = !me.holding && W.poops.find(p => p.g.visible && Math.hypot(p.g.position.x - me.x, p.g.position.z - me.z) < 1.2);
  if (poop) { if (!unlocked(G.data, 'poop')) return; poop.g.visible = false; poop.back = performance.now() + 15000; me.holding = true; earnCash(1, 'caca ramassé (beurk)'); return; }
  const st = nearStation(); if (!st) return;
  const need = NEEDS[st.id]; if (need && !unlocked(G.data, need)) { toast('Débloqué au niveau ' + unlockLevel(need)); return; }
  if (G.tableOpen && G.tableOpen[st.id]) { if (document.pointerLockElement) document.exitPointerLock(); G.tableOpen[st.id](st); return; }
  OPEN[st.id]();
}

// ---------- cacas ----------
const poopGeo = new THREE.SphereGeometry(.18, 10, 8);
function poopMesh() { const m = new THREE.Mesh(poopGeo, T(0x6b4423)); m.scale.y = .8; scene.add(m); return m; }
function throwPoop() {
  me.holding = false; G.data.stats.poops++; net.save();
  const sy = Math.sin(me.yaw), cy = Math.cos(me.yaw), up = .35 - me.pitch * .5;
  const t = { x: me.x - sy * .5, y: 1.6, z: me.z - cy * .5, vx: -sy * 15, vy: 15 * Math.max(.05, up) + 3, vz: -cy * 15 };
  spawnProjectile(t, net.id, true); net.broadcast('throw', t);
}
function spawnProjectile(t, from, mine) {
  const m = poopMesh(); m.position.set(t.x, t.y, t.z);
  projectiles.push({ m, v: new THREE.Vector3(clamp(t.vx, -30, 30), clamp(t.vy, -30, 30), clamp(t.vz, -30, 30)), mine, t: performance.now(), from });
}
function showSplat() {
  const el = $('splat'); el.innerHTML = splatHTML(7);
  el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 3500);
}

// ---------- placement ----------
function blocked(x, z, r) { return W.solids.some(b => x > b.x1 - r && x < b.x2 + r && z > b.z1 - r && z < b.z2 + r); }
function placeLitter(o) { let x, z; do { x = rnd(-38, 38); z = rnd(1.5, 22.5); } while (blocked(x, z, .8) || (Math.abs(x) < 4 && z < 3)); o.m.position.set(x, .08, z); o.m.visible = true; }
function placePigeon(p) { p.g.position.set(rnd(23, 37), 0, rnd(1.5, 8)); p.g.rotation.y = rnd(0, 7); p.st = 'ground'; p.g.visible = true; }
function placePoop(p) { const side = Math.random() < .5 ? -22 : 22; p.g.position.set(side + rnd(-4.5, 4.5), 0, rnd(1.8, 5.2)); p.g.visible = true; }

// ---------- autres joueurs ----------
function pushPresence(force) {
  if (!G.data || !net.id) return;
  const d = G.data;
  net.presence({ n: d.name, c: d.color, h: d.hat, l: d.level, x: Math.round(me.x * 100) / 100, z: Math.round(me.z * 100) / 100, r: Math.round(me.yaw * 100) / 100, mv: me.moving ? 1 : 0, ho: me.holding ? 1 : 0, a: G.activity, w: Math.floor(d.cash + d.chips) }, force);
}
function syncPeers(list) {
  for (const [id, p] of list) {
    const name = safeName(p.n), color = safeColor(p.c), lvl = Math.max(1, Math.min(99, p.l | 0)), hat = ['none', 'cap', 'top', 'cowboy', 'crown'].includes(p.h) ? p.h : 'none';
    let o = peers.get(id);
    if (!o) { o = { av: makeAvatar(scene, { color, name, hat, level: lvl }), name, color }; o.av.position.set(clamp(+p.x || 0, -42, 42), 0, clamp(+p.z || 0, -30, 24)); const held = poopMesh(); scene.remove(held); held.position.set(0, 0, 0); o.av.userData.held.add(held); peers.set(id, o); }
    setName(o.av, name, lvl); setHat(o.av, hat);
    const nz = clamp(+p.z || 0, -30, 24), nx = clamp(+p.x || 0, -42, 42);
    if (o.tz !== undefined && o.tz > .3 && nz <= .3 && Math.abs(nx) < 3) peerEntered(id, name);
    if (o.color !== color) { o.av.userData.body.color.set(color); o.color = color; }
    Object.assign(o, { name, tx: clamp(+p.x || 0, -42, 42), tz: clamp(+p.z || 0, -30, 24), ty: +p.r || 0, mv: !!p.mv, ho: !!p.ho, a: String(p.a || '').slice(0, 24), w: Math.max(0, +p.w || 0), lvl });
  }
  for (const [id, o] of peers) if (!list.has(id)) { scene.remove(o.av); peers.delete(id); chatLine(null, o.name + ' est parti.'); }
  renderPlayers();
}
function renderPlayers() {
  if (!G.data) return;
  const d = G.data;
  const rows = [{ n: d.name, a: G.activity, w: d.cash + d.chips, lvl: d.level, me: 1, c: d.color }, ...[...peers.values()].map(o => ({ n: o.name, a: o.a, w: o.w, lvl: o.lvl, c: o.color }))];
  $('pcount').textContent = rows.length + ' / ' + MAX_PLAYERS;
  const html = rows.map(r => `<li class="${r.me ? 'me' : ''}"><i style="background:${safeColor(r.c)}"></i><span>${esc(r.n)}${r.me ? '<em>toi</em>' : ''}</span><u>Niv. ${r.lvl}</u><small>${esc(r.a || '')}</small></li>`).join('');
  if ($('plist').innerHTML !== html) $('plist').innerHTML = html;
}
function renderBoard() {
  if ($('board').hidden) return;
  const rows = G.board || [];
  $('blist').innerHTML = rows.map((r, i) => `<tr class="${r.key === net.id ? 'me' : ''}"><td><span class="rank${i < 3 ? ' r' + (i + 1) : ''}">${i + 1}</span></td><td>${esc(r.n)}</td><td>${r.l | 0}</td><td>${fmt(r.f)}</td></tr>`).join('') || '<tr><td colspan="4">Personne pour l\'instant</td></tr>';
}
function sendChat(t) {
  t = String(t).trim().slice(0, 160); if (!t || !G.data) return;
  bubble(myAv, t); chatLine(G.data.name, t, G.data.color); net.broadcast('chat', { m: t });
}
