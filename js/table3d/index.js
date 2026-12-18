// Tables de jeu en 3D : construit les meubles de jeu dans la salle et branche la touche E (G.tableOpen)
// Utilisation (main.js) : import('./table3d/index.js').then(m => m.init(G))
import { loadCss, mats, runTweens, applyPoses, onMouseMove, hookActivity, standUp, seated, bar } from './common.js';
import { buildRoulette } from './roulette3d.js';
import { buildBlackjack } from './blackjack3d.js';
import { buildPoker } from './poker3d.js';
import { buildDice } from './dice3d.js';
import { buildSlots } from './slots3d.js';
import { buildFortune } from './fortune3d.js';
import { buildHilo } from './hilo3d.js';

let started = false;
export async function init(G) {
  if (started) return; started = true;
  loadCss();
  // attendre la scène et les polices (les textures dessinées en ont besoin)
  for (let i = 0; i < 200 && !G.scene; i++) await new Promise(r => setTimeout(r, 50));
  try { await Promise.race([Promise.all(["700 40px 'Playfair Display'", "600 40px 'Playfair Display'", "italic 600 40px 'Playfair Display'", '800 40px Manrope', '700 40px Manrope'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]); } catch { /* polices de secours */ }
  mats();
  const scene = G.scene, games = {};
  const build = (name, fn) => { try { games[name] = fn(scene); } catch (e) { console.error('table 3D ' + name, e); } };
  build('roulette', buildRoulette);
  build('blackjack', buildBlackjack);
  build('poker', buildPoker);
  build('dice', buildDice);
  build('slots', buildSlots);
  build('fortune', buildFortune);
  build('hilo', buildHilo);
  G.tableOpen = Object.assign(G.tableOpen || {}, {
    roulette: () => games.roulette?.open(),
    blackjack: () => games.blackjack?.open(),
    poker: () => games.poker?.open(),
    dice: () => games.dice?.open(),
    hilo: () => games.hilo?.open(),
    fortune: () => games.fortune?.open(),
    slots: st => games.slots?.open(st, false),
    slotsvip: st => games.slots?.open(st, true),
  });
  hookActivity();
  G.R.domElement.addEventListener('mousemove', onMouseMove);
  G.onFrame = G.onFrame || [];
  G.onFrame.push((dt, t) => {
    runTweens(t);
    for (const g of Object.values(games)) { try { g.frame(dt, t); } catch (e) { console.error(e); } }
    applyPoses();
  });
  // une fenêtre pop-up qui s'ouvre pendant qu'on est assis : on se lève proprement
  addEventListener('beforeunload', () => { if (seated()) standUp(); });
  G.tables3d = { games, standUp, bar };
  return games;
}
