// Interface : porte-monnaie, notifications, fenêtres de jeu, discussion
import { $, fmt, esc, rnd } from './util.js';
import { levelOf, nextLevelXp, LEVELS, UNLOCKS, maxBet } from './progress.js';

export const G = { net: null, data: null, activity: 'dehors', vip: false, onLevel: null, onChange: [] };

// Valeur affichée précédente : petit flash vert/rouge quand l'argent change
const shown = {};
function setMoney(id, v, txt) {
  const el = $(id); if (!el) return;
  if (el.textContent !== txt) {
    el.textContent = txt;
    if (shown[id] !== undefined && v !== shown[id]) {
      el.classList.remove('up', 'down'); void el.offsetWidth; el.classList.add(v > shown[id] ? 'up' : 'down');
      clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('up', 'down'), 700);
    }
  }
  shown[id] = v;
}
export function hud() {
  const d = G.data; if (!d) return;
  setMoney('cash', d.cash, fmt(d.cash) + ' $');
  setMoney('chips', d.chips, fmt(d.chips));
  $('lvl').textContent = d.level;
  const a = LEVELS[d.level] || 0, b = nextLevelXp(d.level);
  $('xpbar').style.width = b ? Math.min(100, (d.xp - a) / (b - a) * 100) + '%' : '100%';
  $('xptxt').textContent = b ? fmt(d.xp - a) + ' / ' + fmt(b - a) + ' XP' : 'Niveau maximum';
  if (!$('modal').hidden) { $('mcash').textContent = fmt(d.cash) + ' $'; $('mchips').textContent = fmt(d.chips); }
  G.onChange.forEach(f => f());
}

function changed() { hud(); G.net.save(); }

export function addXp(n) {
  const d = G.data; if (!(n > 0)) return;
  d.xp = Math.round((d.xp + n) * 100) / 100;
  const l = levelOf(d.xp), old = d.level;
  if (l > old) {
    d.level = l;
    const news = UNLOCKS.filter(u => u.lvl > old && u.lvl <= l).map(u => u.name);
    toast('Niveau ' + l, 'big');
    if (news.length) toast('Débloqué : ' + news.join(', '), 'big wide');
    const w = $('wallet'); if (w) { w.classList.remove('lvup'); void w.offsetWidth; w.classList.add('lvup'); }
    G.net.broadcast('chat', { sys: 1, m: d.name + ' passe au niveau ' + l + ' !' });
    chatLine(null, 'Tu passes au niveau ' + l + (news.length ? '. Débloqué : ' + news.join(', ') : ''));
    if (G.onLevel) G.onLevel(l);
  }
}
export function earnCash(n, why) {
  G.data.cash += n; G.data.stats.worked += n; addXp(n); changed();
  if (why) toast('+' + n + ' $ · ' + why, 'money');
}
export function spendCash(n) { if (!(n >= 0) || G.data.cash < n) return false; G.data.cash -= n; changed(); return true; }
// Mise : retire les jetons, rapporte de l'XP (1 XP par tranche de 5 jetons misés).
// xp = false pour une mise encore récupérable (roulette, roue, blackjack) : l'XP est donnée par wagered() quand le coup est joué.
export function bet(n, xp = true) {
  n = Math.floor(n);
  if (!(n > 0) || G.data.chips < n) return false;
  G.data.chips -= n; if (xp) wagered(n, true); changed(); return true;
}
// Compte une mise réellement jouée : statistiques et XP
export function wagered(n, quiet) {
  if (!(n > 0)) return;
  G.data.stats.wagered += n; addXp(n / 5); if (!quiet) changed();
}
// Retire des jetons sans compter de mise (cave de poker)
export function take(n) { n = Math.floor(n); if (!(n > 0) || G.data.chips < n) return false; G.data.chips -= n; changed(); return true; }
export function win(n, gameName) {
  n = Math.floor(n); if (!(n > 0)) return;
  G.data.chips += n; G.data.stats.won += n;
  if (n > G.data.stats.biggest) G.data.stats.biggest = n;
  changed();
  if (n >= 1000 && gameName) G.net.broadcast('chat', { sys: 1, m: G.data.name + ' gagne ' + fmt(n) + ' jetons ' + gameName + ' !' });
}
export function refund(n) { n = Math.floor(n); if (n > 0) { G.data.chips += n; changed(); } }
export function exchange(cashToChips, n) {
  const d = G.data; n = Math.floor(n); if (!(n > 0)) return false;
  if (cashToChips) { if (d.cash < n) return false; d.cash -= n; d.chips += n; }
  else { if (d.chips < n) return false; d.chips -= n; d.cash += n; }
  changed(); return true;
}
export const limit = () => maxBet(G.data, G.vip);

export function toast(t, cls) {
  const el = document.createElement('div'); el.className = 'toast' + (cls ? ' ' + cls : ''); el.textContent = t;
  const long = cls && cls.includes('big');
  $('toasts').appendChild(el); setTimeout(() => el.remove(), long ? 4200 : 2700);
  while ($('toasts').children.length > 5) $('toasts').firstChild.remove();
}

export function chatLine(who, text, color) {
  const el = document.createElement('div');
  if (who === null) { el.className = 'sys'; el.textContent = text; }
  else { const b = document.createElement('b'); b.textContent = who + ' '; if (color) b.style.color = color; el.append(b, document.createTextNode(text)); }
  const log = $('log'); log.appendChild(el);
  while (log.children.length > 40) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}

// ----- fenêtre de jeu -----
// Petite ligne au-dessus du titre de la fenêtre
const KIND = { 'au guichet': 'Service · Caisse', 'au bar': 'Service · Bar', 'à la garde-robe': 'Vestiaire · Profil', 'aux tickets à gratter': 'Jeu de hasard', 'à la fusée': 'Jeu de hasard · Salon VIP', 'aux machines à sous': 'Machines', 'aux dés': 'Table de dés', 'à la roue': 'Grande roue', 'au plus ou moins': 'Jeu de cartes', 'à la roulette': 'Table de roulette', 'au blackjack': 'Table de blackjack', 'au poker': 'Table de poker' };
let closeFn = null;
export function openModal(title, activity, render, opts = {}) {
  if (document.pointerLockElement) document.exitPointerLock();
  $('mtitle').textContent = title;
  $('mkind').textContent = opts.kind || KIND[activity] || 'Casino';
  const body = $('mbody'); body.innerHTML = ''; body.onclick = null; body.className = opts.wide ? 'wide' : '';
  closeFn = null; $('modal').hidden = false; G.activity = activity;
  hud(); render(body, f => { closeFn = f; });
  if (G.onModal) G.onModal(true);
}
export function closeModal() {
  if ($('modal').hidden) return;
  $('modal').hidden = true; const f = closeFn; closeFn = null;
  try { if (f) f(); } catch (e) { console.error(e); }
  $('mbody').innerHTML = ''; G.activity = 'au casino';
  if (G.onModal) G.onModal(false);
}
export const modalOpen = () => !$('modal').hidden;

export function chipRow(vals, cur, attr) {
  return `<div class="btns chips">${vals.map(v => `<button class="chip${v === cur ? ' sel' : ''}" data-${attr}="${v}">${fmt(v)}</button>`).join('')}</div>`;
}
export function selChip(root, attr, v) { root.querySelectorAll(`[data-${attr}]`).forEach(x => x.classList.toggle('sel', +x.dataset[attr] === v)); }
export const betValues = () => { const m = limit(); return [1, 5, 10, 25, 50, 100, 250, 500, 1000, 5000].filter(v => v <= m).slice(-5); };

export function locked(body, what, lvl) {
  const need = LEVELS[lvl] || 0, pct = need ? Math.min(100, G.data.xp / need * 100) : 0;
  body.innerHTML = `<div class="locked"><svg class="ic"><use href="#i-lock"/></svg><p>${esc(what)} se débloque au <b>niveau ${lvl}</b>.</p><p class="lead">Tu es niveau ${G.data.level}. Joue et travaille pour gagner de l'expérience.</p><div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div><p class="lead small">${fmt(G.data.xp)} / ${fmt(need)} XP</p></div>`;
}

// ----- taches de caca à l'écran (forme organique en SVG, avec gouttes et coulures) -----
let splatId = 0;
function splatSVG() {
  const id = 'sp' + (++splatId), N = 18, pts = [];
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, r = 25 + Math.random() * 9 + (Math.random() < .28 ? Math.random() * 13 : 0); pts.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r]); }
  const mid = (a, b) => [((a[0] + b[0]) / 2).toFixed(1), ((a[1] + b[1]) / 2).toFixed(1)];
  let d = 'M' + mid(pts[0], pts[1]).join(' ');
  for (let i = 1; i <= N; i++) { const p = pts[i % N], q = pts[(i + 1) % N]; d += ` Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, q).join(' ')}`; }
  const drops = Array.from({ length: 7 }, () => { const a = Math.random() * Math.PI * 2, r = 42 + Math.random() * 14; return `<circle cx="${(50 + Math.cos(a) * r).toFixed(1)}" cy="${(50 + Math.sin(a) * r).toFixed(1)}" r="${(1.2 + Math.random() * 3.4).toFixed(1)}"/>`; }).join('');
  const drips = Array.from({ length: 2 + (Math.random() * 2 | 0) }, () => { const x = 34 + Math.random() * 32, w = 2 + Math.random() * 2.8, l = 14 + Math.random() * 36; return `<path d="M${(x - w).toFixed(1)} 62 L${(x - w).toFixed(1)} ${(62 + l).toFixed(1)} a${w.toFixed(1)} ${w.toFixed(1)} 0 0 0 ${(2 * w).toFixed(1)} 0 L${(x + w).toFixed(1)} 62 Z"/>`; }).join('');
  return `<svg viewBox="0 0 100 130" preserveAspectRatio="xMidYMin meet"><defs><radialGradient id="${id}" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#8b5a2b"/><stop offset=".55" stop-color="#5e3a19"/><stop offset="1" stop-color="#3a220d"/></radialGradient></defs>
    <g fill="url(#${id})">${drips}<g transform="rotate(${(Math.random() * 360) | 0} 50 50)"><path d="${d}"/>${drops}</g></g>
    <ellipse cx="41" cy="39" rx="11" ry="6" fill="#fff" opacity=".13" transform="rotate(-25 41 39)"/><ellipse cx="38" cy="37" rx="3.5" ry="2" fill="#fff" opacity=".22" transform="rotate(-25 38 37)"/></svg>`;
}
export function splatHTML(n = 7) {
  return Array.from({ length: n }, () => { const w = rnd(110, 240); return `<i style="left:${rnd(2, 84).toFixed(1)}%;top:${rnd(0, 70).toFixed(1)}%;width:${w | 0}px;height:${(w * 1.3) | 0}px">${splatSVG()}</i>`; }).join('');
}
