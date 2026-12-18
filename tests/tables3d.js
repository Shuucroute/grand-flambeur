// Test des tables de jeu en 3D (2 onglets, base locale) : roulette, blackjack et poker partagés, jeux solo, se lever.
// Lancer le site : npx http-server . -p 8099   puis : node tests/tables3d.js   (GAME_URL pour un autre port)
const L = require('./lib.js');
const { check, sleep } = L;
const ui = async (p, fn, arg) => p.evaluate(fn, arg);
const chips = p => p.evaluate(async () => (await import('/js/ui.js')).G.data.chips);
const dbg = (p, g) => p.evaluate(async g => (await import('/js/ui.js')).G.tables3d.games[g].debug(), g);
const state = (p, t) => p.evaluate(async t => (await import('/js/ui.js')).G.net.db.get('tables/' + t), t);
const prep = (p, c) => p.evaluate(async c => { const u = await import('/js/ui.js'); Object.assign(u.G.data, { level: 12, xp: 21000, chips: c }); u.hud(); u.G.net.saveNow(); }, c);
const goTo = (p, x, z, yaw = 0) => p.evaluate(async ([x, z, yaw]) => { const u = await import('/js/ui.js'); Object.assign(u.G.me, { x, z, yaw }); }, [x, z, yaw]);
const openT = (p, id, st) => p.evaluate(async ([id, st]) => { const u = await import('/js/ui.js'); for (let i = 0; i < 100 && !u.G.tableOpen?.[id]; i++) await new Promise(r => setTimeout(r, 100)); u.G.tableOpen[id](st || {}); }, [id, st]);
const btn = (p, k) => p.evaluate(k => { const b = document.querySelector('#tbar [data-k="' + k + '"]'); if (!b) return false; if (b.disabled) return 'disabled'; b.click(); return true; }, k);
const msg = p => p.evaluate(() => document.querySelector('#tbar .tb-msg')?.textContent || '');
// clic sur un point de la scène 3D (coordonnées du monde)
async function clickAt(p, v) {
  const s = await p.evaluate(async v => { const u = await import('/js/ui.js'); const T = await import('three'); const c = u.G.cam; c.updateMatrixWorld(); const w = new T.Vector3(...v).project(c); const r = u.G.R.domElement.getBoundingClientRect(); return [(w.x + 1) / 2 * r.width + r.left, (1 - w.y) / 2 * r.height + r.top]; }, v);
  await p.mouse.click(s[0], s[1]); await sleep(250);
}
// attendre que la caméra soit arrivée à la place
async function settle(p) { for (let i = 0; i < 40; i++) { const d = await p.evaluate(async () => { const G = (await import('/js/ui.js')).G; if (!G.focus) return 0; const [x, y, z] = G.focus.pos; return Math.hypot(G.cam.position.x - x, G.cam.position.y - y, G.cam.position.z - z); }); if (d < .03) return; await sleep(250); } }
async function waitFor(fn, ms, step = 300) { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await sleep(step); } return null; }
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

(async () => {
  const { b, ctx } = await L.setup();
  const p0 = await L.page(ctx, 'P0'); await p0.evaluate(() => new Promise(r => { const q = indexedDB.deleteDatabase('gf2db'); q.onsuccess = q.onerror = q.onblocked = () => r(); })); await p0.close();
  // chaque onglet reste « visible » (sinon un onglet en arrière-plan passe pour déconnecté)
  ctx.on('page', async p => { try { const c = await ctx.newCDPSession(p); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch { /* rien */ } });
  const A = await L.page(ctx, 'A'); await A.bringToFront();
  await L.login(A, 'Alice', '1234'); check('connexion A', await waitFor(() => A.evaluate(() => document.getElementById('login').hidden), 15000));
  const B = await L.page(ctx, 'B'); await B.bringToFront();
  await B.bringToFront(); await L.login(B, 'Bob', '5678'); check('connexion B', await waitFor(() => B.evaluate(() => document.getElementById('login').hidden), 15000));
  for (const p of [A, B]) await prep(p, 5000);
  const C = A; // le spectateur et les jeux solo : onglet A
  await A.bringToFront();
  check('tables 3D chargées', await A.evaluate(async () => !!(await import('/js/ui.js')).G.tables3d));

  // ---------- roulette : A et B misent, C regarde ----------
  await goTo(A, -9, -11.4); await goTo(B, -8, -11.4); 
  await openT(A, 'roulette'); await openT(B, 'roulette'); await settle(A);
  check('roulette : A assis (caméra fixe, barre)', await A.evaluate(async () => { const G = (await import('/js/ui.js')).G; return !!G.focus && !document.getElementById('tbar').hidden; }));
  const a0 = await chips(A), b0 = await chips(B);
  await clickAt(A, [-9 + .8, .9, -14 + .74]);            // case Rouge
  await B.bringToFront(); await settle(B);
  await clickAt(B, [-9 + 1.3, .9, -14 + .74]);           // case Noir
  await clickAt(B, [-9 - .6 + .245 * 5 + .12, .9, -14 - .98 + .4 * 1 + .2]); // le 17
  await A.bringToFront(); await sleep(1200);
  const bets = (await state(A, 'roulette')).b || {};
  const stA = a0 - await chips(A), stB = b0 - await chips(B);
  check('roulette : mises enregistrées', bets.alice && bets.alice.k.red === stA && bets.bob && bets.bob.k.black && bets.bob.k.n17, bets);
  check('roulette : les jetons de B visibles chez A', (await waitFor(async () => (await dbg(A, 'roulette')).stacks >= 3, 4000)) !== null);
  console.log('attente du lancer (~25 s)…');
  const spin = await waitFor(async () => { const s = (await state(A, 'roulette')).s; return s && s.ph !== 'bet' ? s : null; }, 60000, 400);
  if (!spin) console.log('état roulette', JSON.stringify(await state(A, 'roulette')));
  check('roulette : la bille part', !!spin && (await dbg(A, 'roulette')).ball);
  const res = await waitFor(async () => { const s = (await state(A, 'roulette')).s; return s && s.ph === 'res' ? s : null; }, 40000, 400);
  await sleep(1500);
  const n = res.res, dA = await dbg(A, 'roulette'); await B.bringToFront(); await sleep(1200); const dC = await dbg(B, 'roulette'); await A.bringToFront();
  check('roulette : la bille tombe dans la case du résultat (A et B)', dA.pocket === n && dC.pocket === n, { n, a: dA.pocket, c: dC.pocket });
  const expA = RED.has(n) ? stA * 2 : 0, perB = stB / 2, expB = (n && !RED.has(n) ? perB * 2 : 0) + (n === 17 ? perB * 36 : 0);
  check('roulette : paiement A', await chips(A) === a0 - stA + expA, { n, a: await chips(A), want: a0 - stA + expA });
  check('roulette : paiement B', await chips(B) === b0 - stB + expB, { n, b: await chips(B), want: b0 - stB + expB });
  await A.keyboard.press('Escape'); await B.bringToFront(); await B.keyboard.press('Escape'); await A.bringToFront(); await sleep(800);
  check('roulette : se lever', await A.evaluate(async () => { const G = (await import('/js/ui.js')).G; return !G.focus && document.getElementById('tbar').hidden; }));

  // ---------- blackjack : A et B assis ----------
  await goTo(A, 0.5, -8.6); await goTo(B, -2.5, -8.6);
  await openT(A, 'blackjack'); await sleep(900); await openT(B, 'blackjack'); await B.bringToFront(); await settle(B); await A.bringToFront(); await settle(A);
  const seats = await waitFor(async () => { const s = (await state(A, 'blackjack')).s; return s && s.seats && s.seats.filter(z => z.id).length === 2 ? s.seats : null; }, 6000);
  check('blackjack : deux joueurs assis', !!seats, seats && seats.map(z => z.id));
  const ia = (await dbg(A, 'blackjack')).mySeat, ib = (await dbg(B, 'blackjack')).mySeat;
  check('blackjack : places différentes', ia >= 0 && ib >= 0 && ia !== ib, { ia, ib });
  const ba = await chips(A), bb = await chips(B);
  // clic sur son cercle de mise (3 jetons), puis Miser
  const circle = i => { const a = .42 + i * .575, r = 2.2 - .48; return [-1 + Math.cos(a) * r, .9, -11.5 - 1.6 + Math.sin(a) * r]; };
  await A.bringToFront(); for (let k = 0; k < 2; k++) await clickAt(A, circle(ia));
  await B.bringToFront(); await clickAt(B, circle(ib));
  check('blackjack : jetons posés sur le cercle', (await dbg(A, 'blackjack')).stacks[ia] > 0);
  check('blackjack : A mise', await btn(A, 'bet') === true); check('blackjack : B mise', await btn(B, 'bet') === true);
  const dealt = await waitFor(async () => { const d = await dbg(C, 'blackjack'); return d.seats[ia] >= 2 && d.seats[ib] >= 2 && d.dealer >= 2 ? d : null; }, 12000);
  check('blackjack : cartes 3D des deux joueurs distribuées', !!dealt, dealt);
  const stakeA = ba - await chips(A), stakeB = bb - await chips(B);
  // chacun reste quand c'est son tour
  const end = await waitFor(async () => {
    for (const p of [A, B]) if ((await btn(p, 'stand')) === true) await sleep(400);
    const s = (await state(A, 'blackjack')).s; return s && s.ph === 'res' ? s : null;
  }, 50000, 600);
  check('blackjack : résultat', !!end);
  await sleep(1500);
  const pay = z => { const m = /\+(\d+)/.exec(z.res || ''); return m ? +m[1] : 0; };
  const za = end.seats[ia], zb = end.seats[ib];
  check('blackjack : paiement A', await chips(A) === ba - stakeA + pay(za), { res: za.res, stakeA, got: await chips(A) - ba });
  check('blackjack : paiement B', await chips(B) === bb - stakeB + pay(zb), { res: zb.res, stakeB, got: await chips(B) - bb });
  const dA2 = await dbg(A, 'blackjack');
  check('blackjack : cartes de la croupière retournées', dA2.dealer >= 2);
  await A.bringToFront(); await A.keyboard.press('Escape'); await B.bringToFront(); await B.keyboard.press('Escape');
  const left = await waitFor(async () => { const s = (await state(C, 'blackjack')).s; return s && s.seats.every(z => !z.id); }, 12000);
  check('blackjack : les deux joueurs se sont levés', !!left);

  // ---------- poker : A et B s'assoient avec une cave de 200 ----------
  await goTo(A, 10, -9.4); await goTo(B, 6, -9.4);
  const pa = await chips(A), pb = await chips(B);
  await openT(A, 'poker'); await openT(B, 'poker'); await settle(A);
  await btn(A, 'buy200'); await btn(B, 'buy200');
  check('poker : A s\'assoit', await btn(A, 'sit') === true); await sleep(700);
  check('poker : B s\'assoit', await btn(B, 'sit') === true);
  const hand = await waitFor(async () => { const s = (await state(A, 'poker')).s; return s && s.ph === 'hand' ? s : null; }, 15000);
  check('poker : une main commence', !!hand);
  await sleep(2500);
  const pkA = await dbg(A, 'poker'), ma = pkA.mySeat, mb = (await dbg(B, 'poker')).mySeat;
  check('poker : mes cartes visibles, celles de l\'autre cachées', pkA.holes[ma].length === 2 && !pkA.holes[ma].includes('?') && pkA.holes[mb].join() === '?,?', pkA.holes);
  check('poker : blindes en jetons 3D', pkA.stacks[ma] > 0 && pkA.stacks[mb] > 0);
  // le joueur dont c'est le tour se couche
  const fold = await waitFor(async () => { for (const p of [A, B]) if ((await btn(p, 'fold')) === true) return true; return null; }, 30000, 500);
  await A.bringToFront();
  check('poker : se coucher', !!fold);
  const shown = await waitFor(async () => { const s = (await state(A, 'poker')).s; return s && s.ph === 'show' ? s : null; }, 8000);
  check('poker : fin de la main', !!shown, shown && shown.msg);
  await A.bringToFront(); await A.keyboard.press('Escape'); await B.bringToFront(); await B.keyboard.press('Escape');
  const empty = await waitFor(async () => { const s = (await state(C, 'poker')).s; return s && s.seats.every(z => !z.id); }, 15000);
  await sleep(1500);
  check('poker : les tapis reviennent (total conservé)', !!empty && (await chips(A)) + (await chips(B)) === pa + pb, { avant: pa + pb, apres: (await chips(A)) + (await chips(B)) });

  // ---------- jeux solo ----------
  await A.bringToFront();
  // dés
  await goTo(C, -9, -21.2); await openT(C, 'dice'); await settle(C);
  let c0 = await chips(C); await clickAt(C, [-9 - .75, .9, -23 + .66]); await clickAt(C, [-9, .9, -23 + .12]);
  let c1 = await chips(C); check('dés : deux mises posées', c0 - c1 === 100, { c0, c1 });
  await btn(C, 'roll'); await waitFor(async () => !/roulent/.test(await msg(C)) && /Gagné|Perdu/.test(await msg(C)), 15000);
  let m = await msg(C), w = /\+([\d\s\u202f\u00a0]+)/.exec(m); check('dés : paiement', await chips(C) - c1 === (w ? +w[1].replace(/\D/g, '') : 0), m);
  await C.keyboard.press('Escape');
  // machine à sous
  await goTo(C, 17.6, -7, Math.PI / 2); await openT(C, 'slots', { x: 17.6, z: -7 }); await settle(C);
  c0 = await chips(C); await btn(C, 'spin'); await waitFor(async () => /Gagné|Perdu|JACKPOT/.test(await msg(C)), 15000);
  m = await msg(C); w = /\+([\d\s\u202f\u00a0]+)/.exec(m); check('machine à sous : paiement', await chips(C) - c0 === (w ? +w[1].replace(/\D/g, '') : 0) - 25, m);
  await C.keyboard.press('Escape');
  // roue de la fortune
  await goTo(C, -1, -25.6); await openT(C, 'fortune'); await settle(C);
  c0 = await chips(C); await clickAt(C, [-1 - 1.0, .95, -27.66]); c1 = await chips(C); check('roue : mise posée', c0 - c1 === 50, { c0, c1 });
  await btn(C, 'spin'); await waitFor(async () => /!|BANQUE/.test(await msg(C)), 20000);
  m = await msg(C); w = /gagnes ([\d\s\u202f\u00a0]+)/.exec(m); check('roue : paiement', await chips(C) - c1 === (w ? +w[1].replace(/\D/g, '') : 0), m);
  await C.keyboard.press('Escape');
  // plus ou moins
  await goTo(C, 3.5, -20.6); await openT(C, 'hilo'); await settle(C);
  c0 = await chips(C); await btn(C, 'go'); await waitFor(async () => /haut ou plus bas/.test(await msg(C)), 8000);
  check('plus ou moins : mise', c0 - await chips(C) === 50);
  await btn(C, 'cash'); await sleep(600); check('plus ou moins : encaisser rend la mise', await chips(C) === c0);
  await C.keyboard.press('Escape'); await sleep(500);
  check('se lever : retour à la marche', await C.evaluate(async () => !(await import('/js/ui.js')).G.focus));

  const errs = L.errs.filter(e => !/GPU stall|GL Driver|willReadFrequently/.test(e));
  check('aucune erreur dans la console', !errs.length, errs.slice(0, 8));
  console.log(L.fails ? L.fails + ' échec(s)' : 'Tout est bon.');
  await b.close(); process.exit(L.fails ? 1 : 0);
})();
