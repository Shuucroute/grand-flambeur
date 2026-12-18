// Interface : porte-monnaie, notifications, fenêtres de jeu, discussion
import { $, fmt, esc } from './util.js';
import { levelOf, nextLevelXp, LEVELS, UNLOCKS, maxBet } from './progress.js';

export const G = { net: null, data: null, activity: 'dehors', vip: false, onLevel: null, onChange: [] };

export function hud() {
  const d = G.data; if (!d) return;
  $('cash').textContent = fmt(d.cash) + ' $';
  $('chips').textContent = fmt(d.chips);
  $('lvl').textContent = d.level;
  const a = LEVELS[d.level] || 0, b = nextLevelXp(d.level);
  $('xpbar').style.width = b ? Math.min(100, (d.xp - a) / (b - a) * 100) + '%' : '100%';
  $('xptxt').textContent = b ? fmt(d.xp - a) + ' / ' + fmt(b - a) + ' XP' : 'Niveau max';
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
    toast('Niveau ' + l + ' !', 'big');
    if (news.length) toast('Débloqué : ' + news.join(', '), 'big');
    G.net.broadcast('chat', { sys: 1, m: d.name + ' passe au niveau ' + l + ' !' });
    chatLine(null, 'Tu passes au niveau ' + l + (news.length ? '. Débloqué : ' + news.join(', ') : ''));
    if (G.onLevel) G.onLevel(l);
  }
}
export function earnCash(n, why) {
  G.data.cash += n; G.data.stats.worked += n; addXp(n); changed();
  if (why) toast('+' + n + ' $ · ' + why);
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
  $('toasts').appendChild(el); setTimeout(() => el.remove(), cls ? 4200 : 2700);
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
let closeFn = null;
export function openModal(title, activity, render, opts = {}) {
  if (document.pointerLockElement) document.exitPointerLock();
  $('mtitle').textContent = title;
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
  body.innerHTML = `<div class="locked"><p>${esc(what)} se débloque au <b>niveau ${lvl}</b>.</p><p class="lead">Tu es niveau ${G.data.level}. Joue et travaille pour gagner de l'expérience.</p></div>`;
}
