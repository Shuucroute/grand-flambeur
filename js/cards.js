// Cartes, mains de poker et de blackjack
import { shuffle, ri } from './util.js';

export const SUITS = ['♠', '♥', '♦', '♣'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const randCard = () => RANKS[ri(13)] + SUITS[ri(4)];
export const deck52 = () => shuffle(SUITS.flatMap(s => RANKS.map(r => r + s)));
export const rankOf = c => c.slice(0, -1);
export const suitOf = c => c.slice(-1);

const FR = { J: 'V', Q: 'D', K: 'R' };
export function cardHTML(c, hidden, small) {
  if (hidden || !c) return `<div class="card back${small ? ' sm' : ''}"></div>`;
  const r = rankOf(c), s = suitOf(c), red = s === '♥' || s === '♦';
  return `<div class="card${red ? ' red' : ''}${small ? ' sm' : ''}"><span>${FR[r] || r}</span><i>${s}</i></div>`;
}

export function bjValue(cards) {
  let t = 0, a = 0;
  for (const c of cards || []) { const r = rankOf(c); if (r === 'A') { t += 11; a++; } else t += 'JQK'.includes(r) ? 10 : +r; }
  while (t > 21 && a) { t -= 10; a--; }
  return t;
}

export const CAT = ['Hauteur', 'Paire', 'Double paire', 'Brelan', 'Quinte', 'Couleur', 'Full', 'Carré', 'Quinte flush'];
const rv = r => ({ A: 14, K: 13, Q: 12, J: 11 }[r] || +r);
function eval5(cs) {
  const v = cs.map(c => rv(rankOf(c))).sort((a, b) => b - a), fl = cs.every(c => suitOf(c) === suitOf(cs[0]));
  let st = 0;
  if (new Set(v).size === 5) { if (v[0] - v[4] === 4) st = v[0]; else if (v[0] === 14 && v[1] === 5) st = 5; }
  const cnt = {}; v.forEach(x => { cnt[x] = (cnt[x] || 0) + 1; });
  const g = Object.entries(cnt).map(([k, n]) => [n, +k]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const cat = st && fl ? 8 : g[0][0] === 4 ? 7 : g[0][0] === 3 && g[1][0] === 2 ? 6 : fl ? 5 : st ? 4 : g[0][0] === 3 ? 3 : g[0][0] === 2 && g[1][0] === 2 ? 2 : g[0][0] === 2 ? 1 : 0;
  const tb = st ? [st] : g.map(x => x[1]);
  let sc = cat; for (let i = 0; i < 5; i++) sc = sc * 15 + (tb[i] || 0);
  return sc;
}
export function bestHand(cs) {
  let b = 0;
  const rec = (s, ch) => {
    if (ch.length === 5) { const x = eval5(ch); if (x > b) b = x; return; }
    for (let i = s; i < cs.length; i++) { ch.push(cs[i]); rec(i + 1, ch); ch.pop(); }
  };
  if (cs.length >= 5) rec(0, []);
  else if (cs.length === 2) b = rankOf(cs[0]) === rankOf(cs[1]) ? 15 ** 5 : 0;
  return b;
}
export const catOf = s => Math.floor(s / 15 ** 5);
