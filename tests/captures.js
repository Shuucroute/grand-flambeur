// Captures d'écran du jeu (avant/après une refonte graphique).
// Lancer le site (npx http-server . -p 8100 -s -c-1), puis : node tests/captures.js
// Variables :
//   GAME_URL  adresse du jeu (défaut http://127.0.0.1:8100/)
//   OUT       dossier de sortie, avec slash final (défaut /mnt/project-files/casino-v3-captures/)
//   PREFIX    préfixe des fichiers (défaut ui-)
//   ONLY      liste de débuts de noms séparés par des virgules (ex. ONLY=04,13)
//   FONTS     dossier des polices @fontsource locales (défaut /tmp/fonts/node_modules/@fontsource/)
//   THREE_DIR dossier local du paquet three (défaut /tmp/t/node_modules/three/)
//   PLAYWRIGHT, CHROME : chemins du module playwright et du navigateur
// Les jeux de table se capturent assis à la table en 3D (G.tableOpen) quand elle existe, sinon dans leur fenêtre.
// Un module de table peut fournir G.captureDemo[id] = async () => {...} pour mettre en scène une partie avant la capture.
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const URL = process.env.GAME_URL || 'http://127.0.0.1:8100/';
const OUT = process.env.OUT || '/mnt/project-files/casino-v3-captures/';
const PREFIX = process.env.PREFIX ?? 'ui-';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const FONTS = process.env.FONTS || '/tmp/fonts/node_modules/@fontsource/';
const THREE_DIR = process.env.THREE_DIR || '/tmp/t/node_modules/three/';
const want = n => !ONLY.length || ONLY.some(o => n.startsWith(o));

const face = (fam, dir, w, style = 'normal') => `@font-face{font-family:'${fam}';font-style:${style};font-weight:${w};src:url(/__f/${dir}/files/${dir}-latin-${w}-${style}.woff2) format('woff2')}`;
const fontCss = [
  ...[600, 700].map(w => face('Playfair Display', 'playfair-display', w)), face('Playfair Display', 'playfair-display', 600, 'italic'),
  ...[400, 500, 600, 700, 800].map(w => face('Manrope', 'manrope', w)),
  face('Limelight', 'limelight', 400), ...[400, 600, 700].map(w => face('Barlow', 'barlow', w)),
].join('\n');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
  const errs = [];
  p.on('pageerror', e => errs.push('ERR ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('CON ' + m.text()); });
  await p.route('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js', r => r.fulfill({ path: THREE_DIR + 'build/three.module.min.js', contentType: 'text/javascript' }));
  await p.route('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/**', r => { const rest = r.request().url().split('/examples/jsm/')[1]; r.fulfill({ path: THREE_DIR + 'examples/jsm/' + rest, contentType: 'text/javascript' }); });
  await p.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: fontCss, contentType: 'text/css' }));
  await p.route('https://fonts.gstatic.com/**', r => r.fulfill({ body: '', contentType: 'font/woff2' }));
  await p.route('**/__f/**', r => { const u = new (require('url').URL)(r.request().url()); const f = FONTS + u.pathname.replace('/__f/', ''); fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'font/woff2' }) : r.fulfill({ status: 404, body: '' }); });

  const shot = async n => { if (!want(n)) return; await p.screenshot({ path: OUT + PREFIX + n + '.jpg', type: 'jpeg', quality: 86 }); console.log('ok', PREFIX + n); };
  const ui = fn => p.evaluate(fn);
  // Attend que le rendu (logiciel, lent) ait produit quelques images
  const frames = (n = 4) => p.evaluate(n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

  await p.goto(URL + 'index.html');
  await p.waitForFunction(() => window.document.fonts.status === 'loaded', null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(3500); await frames(6);
  await shot('01-connexion');

  await p.fill('#lname', 'Shuucroute'); await p.fill('#lpin', '1234'); await p.click('#lgo');
  await p.waitForFunction(() => document.getElementById('login').hidden, null, { timeout: 15000 });
  await p.waitForTimeout(1500);
  await ui(async () => {
    const ui = await import('/js/ui.js');
    Object.assign(ui.G.data, { level: 12, xp: 16000, chips: 5000, cash: 1240 }); ui.hud();
    ui.chatLine(null, 'Bienvenue au Grand Flambeur.');
    ui.chatLine('Marcel', 'quelqu\'un pour un blackjack ?', '#46c26b');
    ui.chatLine('Shuucroute', 'j\'arrive, je lave une voiture d\'abord', '#e94b3c');
    ui.chatLine(null, 'Marcel gagne 1 200 jetons à la roulette !');
  });
  const go = async (x, z, yaw, pitch = .3, wait = 900) => {
    await p.evaluate(async ([x, z, yaw, pitch]) => { const ui = await import('/js/ui.js'); ui.G.focus = null; Object.assign(ui.G.me, { x, z, yaw, pitch }); }, [x, z, yaw, pitch]);
    await p.waitForTimeout(wait); await frames(3);
  };
  const closeAll = () => p.evaluate(async () => { const ui = await import('/js/ui.js'); ui.closeModal(); if (ui.G.focus && ui.G.focusExit) ui.G.focusExit(); ui.G.focus = null; });

  if (want('02')) { await go(-2, 13, 0, .25); await ui(async () => { const ui = await import('/js/ui.js'); ui.toast('+3 $ · déchet ramassé', 'money'); }); await p.waitForTimeout(300); await shot('02-rue'); }
  if (want('03')) { await go(0, -4, 0, .3, 1500); await shot('03-interieur'); }

  // Ouvre une fenêtre (module, fonction), joue une action, capture
  const open = async (n, mod, fn, act, wait = 400) => {
    if (!want(n)) return;
    await closeAll();
    await p.evaluate(async ([mod, fn]) => { const m = await import(mod); m[fn](); }, [mod, fn]);
    await p.waitForTimeout(wait); if (act) await act().catch(e => console.log(n, 'action :', e.message.slice(0, 80)));
    await shot(n);
  };
  // Table de jeu : vue 3D assise si disponible, sinon fenêtre
  const table = async (n, id, mod, fn, act, standXZ) => {
    if (!want(n)) return;
    await closeAll();
    const has3d = await p.evaluate(async id => { const ui = await import('/js/ui.js'); return !!(ui.G.tableOpen && ui.G.tableOpen[id]); }, id);
    if (has3d) {
      const st = await p.evaluate(async id => { const ui = await import('/js/ui.js'); const s = ui.G.W.stations.find(s => s.id === id); return s && { x: s.x, z: s.z }; }, id);
      const [sx, sz] = standXZ || [st.x, st.z + 1.2];
      await go(sx, sz, 0, .3, 400);
      await p.evaluate(async id => { const ui = await import('/js/ui.js'); const s = ui.G.W.stations.find(s => s.id === id); ui.G.tableOpen[id](s); }, id);
      await p.waitForTimeout(2200); await frames(4);
      const demo = await p.evaluate(async id => { const ui = await import('/js/ui.js'); if (ui.G.captureDemo && ui.G.captureDemo[id]) { await ui.G.captureDemo[id](); return true; } return false; }, id);
      if (demo) { await p.waitForTimeout(600); await frames(3); }
      await shot(n);
      await closeAll(); await p.waitForTimeout(300);
    } else await open(n, mod, fn, act, 600);
  };

  await open('04-guichet', '/js/games/solo.js', 'openGuichet', async () => { await p.click('[data-buy="500"]'); });
  await table('05-machine-a-sous', 'slots', '/js/games/solo.js', 'openSlots', async () => { await p.click('[data-bet]:nth-child(3)'); await p.click('#spin'); await p.waitForTimeout(2000); }, [17.6, -7]);
  await table('06-roulette', 'roulette', '/js/games/roulette.js', 'openRoulette', async () => { await p.waitForTimeout(800); await p.click('[data-k="red"]'); await p.click('[data-k="n17"]'); await p.click('[data-k="d2"]'); await p.waitForTimeout(800); });
  await table('07-blackjack', 'blackjack', '/js/games/blackjack.js', 'openBlackjack', async () => { await p.waitForTimeout(800); const s = await p.$('[data-sit="2"]'); if (s) await s.click(); await p.waitForTimeout(800); const bb = await p.$('[data-a="bet"]'); if (bb) await bb.click(); await p.waitForTimeout(16500); });
  await table('08-poker', 'poker', '/js/games/poker.js', 'openPoker', async () => { await p.waitForTimeout(800); await p.click('[data-sit="1"]', { timeout: 3000 }); await p.waitForTimeout(1500); });
  await table('09-des', 'dice', '/js/games/solo.js', 'openDice', async () => { await p.click('[data-p="big"]'); await p.waitForTimeout(1300); });
  await table('10-roue', 'fortune', '/js/games/solo.js', 'openFortune', async () => { await p.click('[data-v="2"]'); await p.click('[data-v="5"]'); await p.click('#go'); await p.waitForTimeout(4700); });
  await table('11-plus-ou-moins', 'hilo', '/js/games/solo.js', 'openHilo', async () => { await p.click('[data-a="go"]'); await p.waitForTimeout(300); });
  await open('12-grattage', '/js/games/solo.js', 'openScratch', async () => {
    await p.click('#buyt'); await p.waitForTimeout(200);
    const r = await (await p.$('#sc')).boundingBox();
    await p.mouse.move(r.x + 30, r.y + 40); await p.mouse.down();
    for (let i = 0; i < 16; i++) await p.mouse.move(r.x + 30 + i * 13, r.y + 40 + (i % 2) * 70, { steps: 3 });
    await p.mouse.up();
  });
  await open('13-fusee', '/js/games/solo.js', 'openRocket', async () => {
    // Vol de démonstration : on force une fusée qui monte jusqu'à environ x2,3
    await p.evaluate(() => { window.__rnd = Math.random; Math.random = () => 0.75; });
    await p.click('#launch'); await p.evaluate(() => { Math.random = window.__rnd; });
    await p.waitForTimeout(2600);
  });
  if (want('13b')) await open('13b-fusee-explosion', '/js/games/solo.js', 'openRocket', async () => {
    await p.evaluate(() => { window.__rnd = Math.random; Math.random = () => 0.35; });
    await p.click('#launch'); await p.evaluate(() => { Math.random = window.__rnd; });
    await p.waitForTimeout(1500);
  });
  await open('14-garde-robe', '/js/games/solo.js', 'openWardrobe');
  await open('14b-bar', '/js/games/solo.js', 'openBar', async () => { await p.click('[data-d="2"]'); });
  await closeAll();
  if (want('15')) {
    await p.evaluate(async () => { const ui = await import('/js/ui.js'); const me = { key: ui.G.net.id, n: ui.G.data.name, l: ui.G.data.level, f: ui.G.data.cash + ui.G.data.chips };
      ui.G.board = [{ key: 'marcel', n: 'Marcel', l: 12, f: 48250 }, { key: 'josiane', n: 'Josiane', l: 11, f: 21730 }, me, { key: 'kevin', n: 'Kévin du 3e', l: 9, f: 4210 }, { key: 'lulu', n: 'Lulu', l: 6, f: 1980 }, { key: 'bernard', n: 'Bernard', l: 4, f: 655 }, { key: 'nina', n: 'Nina', l: 2, f: 120 }]; });
    await p.click('#btnboard'); await p.waitForTimeout(500); await shot('15-classement'); await p.click('#bclose'); }
  if (want('16')) { await go(14.2, -18.6, -.5, .3, 1500); await shot('16-salon-vip'); }
  if (want('17')) {
    await go(-2, 13, 0, .25, 300);
    await p.evaluate(() => { document.getElementById('aim').hidden = false; });
    await p.evaluate(async () => {
      const ui = await import('/js/ui.js');
      const s = document.getElementById('splat'); s.innerHTML = ui.splatHTML(7); s.hidden = false; ui.toast('Niveau 12', 'big'); ui.chatLine(null, 'Marcel t\'a lancé un caca en pleine tête !');
    });
    await p.waitForTimeout(600); await shot('17-caca-recu');
  }
  if (errs.length) { console.log('Erreurs console :\n' + errs.join('\n')); process.exitCode = 1; } else console.log('Aucune erreur console.');
  await b.close();
})();
