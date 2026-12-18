// Jeux en solo et services : guichet, bar, machines à sous, dés, roue, plus ou moins, grattage, fusée, garde-robe
import { G, openModal, bet, wagered, win, refund, exchange, spendCash, chipRow, selChip, betValues, limit, locked, toast, hud } from '../ui.js';
import { ri, sleep, fmt, esc, COLORS } from '../util.js';
import { unlocked, unlockLevel, HATS, UNLOCKS } from '../progress.js';
import { FVALS, FCOL, FSEGS, drawWheel, drawPointer, spinWheel } from '../wheels.js';
import { cardHTML, randCard, rankOf } from '../cards.js';

const gate = (b, id, name) => { if (unlocked(G.data, id)) return false; locked(b, name, unlockLevel(id)); return true; };
const msg = (b, t) => { const m = b.querySelector('.msg'); if (m) m.textContent = t; };

// ---------- guichet ----------
const say = (b, t, cls) => { const m = b.querySelector('.msg'); if (m) { m.textContent = t; m.className = 'msg' + (cls ? ' ' + cls : ''); } };
export function openGuichet() {
  openModal('Guichet', 'au guichet', b => {
    const amounts = (attr, cls) => [10, 50, 100, 500, 1000].map(v => `<button class="${cls}" data-${attr}="${v}">${fmt(v)}</button>`).join('') + `<button class="${cls}" data-${attr}="all">Tout</button>`;
    b.innerHTML = `<p class="quote">« Billets contre jetons, un pour un. Pas de crédit, pas de discussion. »</p>
      <div class="desk">
        <section><header><svg class="ic"><use href="#i-cash"/></svg><div><b>Acheter des jetons</b><small>Tes billets deviennent des jetons</small></div></header>
          <div class="flow">Billets disponibles <span class="spacer"></span><b id="gcash"></b></div>
          <div class="amounts">${amounts('buy', 'ghost')}</div></section>
        <section><header><svg class="ic chipc"><use href="#i-chip"/></svg><div><b>Revendre des jetons</b><small>Tes jetons redeviennent des billets</small></div></header>
          <div class="flow">Jetons disponibles <span class="spacer"></span><b id="gchips"></b></div>
          <div class="amounts">${amounts('sell', 'ghost')}</div></section>
      </div>
      <div class="rate"><span>Taux de change : <b>1 $ = 1 jeton</b></span><span>Sans commission · Sans limite</span></div>
      <p class="msg"></p>`;
    const refresh = () => {
      const d = G.data; if (!b.querySelector('#gcash')) return;
      b.querySelector('#gcash').textContent = fmt(d.cash) + ' $'; b.querySelector('#gchips').textContent = fmt(d.chips);
      b.querySelectorAll('[data-buy]').forEach(x => { x.disabled = x.dataset.buy === 'all' ? d.cash < 1 : d.cash < +x.dataset.buy; });
      b.querySelectorAll('[data-sell]').forEach(x => { x.disabled = x.dataset.sell === 'all' ? d.chips < 1 : d.chips < +x.dataset.sell; });
    };
    refresh();
    b.onclick = e => {
      const t = e.target.closest('button'); if (!t) return;
      const d = G.data;
      if (t.dataset.buy) { const v = t.dataset.buy === 'all' ? Math.floor(d.cash) : +t.dataset.buy; if (v > 0 && exchange(true, v)) say(b, fmt(v) + ' jetons pour toi. Bonne chance.', 'good'); else say(b, 'Pas assez de billets. Va travailler dehors.', 'bad'); }
      if (t.dataset.sell) { const v = t.dataset.sell === 'all' ? Math.floor(d.chips) : +t.dataset.sell; if (v > 0 && exchange(false, v)) say(b, fmt(v) + ' $ en billets. Le guichetier a l\'air déçu.', 'good'); else say(b, 'Tu n\'as pas autant de jetons.', 'bad'); }
      refresh();
    };
  });
}

// ---------- bar ----------
export function openBar() {
  openModal('Bar', 'au bar', b => {
    const D = [['Verre d\'eau tiède', 0, 'Rafraîchissant. Enfin, presque.', 'Servi sans glaçon, sans sourire.'], ['Jus de chaussette', 2, 'Le barman jure que c\'est du café.', 'Le café maison, filtré avec amour (et une chaussette).'], ['Cocktail du Flambeur', 8, 'Tu te sens chanceux. Ça ne change rien, mais tu te sens chanceux.', 'Rhum, citron vert, un soupçon d\'illusion.'], ['Champagne pour la salle', 100, 'Tout le casino lève son verre à ta santé.', 'Une tournée pour tout le monde. Annoncée à toute la salle.']];
    b.innerHTML = `<p class="quote">« Payé en billets. Aucun effet sur tes chances, désolé. »</p>
      <div class="menu">${D.map((d, i) => `<button class="plain" data-d="${i}"><span class="dname">${d[0]}</span><span class="ddesc">${d[3]}</span><span class="price">${d[1] ? fmt(d[1]) + ' $' : 'Offert'}</span></button>`).join('')}</div><p class="msg"></p>`;
    b.onclick = e => {
      const t = e.target.closest('[data-d]'); if (!t) return; const d = D[+t.dataset.d];
      if (!spendCash(d[1])) return say(b, 'Pas assez de billets.', 'bad');
      say(b, d[2]);
      if (d[1] >= 100) G.net.broadcast('chat', { sys: 1, m: G.data.name + ' offre le champagne à tout le casino !' });
    };
  });
}

// ---------- garde-robe (tenue et chapeau) ----------
export function openWardrobe() {
  openModal('Garde-robe', 'à la garde-robe', b => {
    const d = G.data, open = unlocked(d, 'colors'), cols = open ? COLORS : COLORS.slice(0, 4);
    const draw = () => {
      const next = UNLOCKS.find(u => u.lvl > d.level);
      const stat = (k, v) => `<div><small>${k}</small><b>${v}</b></div>`;
      b.innerHTML = `<div class="wardrobe">
        <div>
          <h3>Couleur de la tenue</h3>
          <div class="swatches">${cols.map(c => `<button class="sw${c === d.color ? ' sel' : ''}" style="background:${c}" data-c="${c}" aria-label="Couleur ${c}"></button>`).join('')}${open ? '' : COLORS.slice(4).map(() => '<span class="slot"><svg class="ic"><use href="#i-lock"/></svg></span>').join('')}</div>
          ${open ? '' : `<p class="lead small">Six couleurs de plus au niveau ${unlockLevel('colors')}.</p>`}
          <h3>Chapeau</h3>
          <div class="hats">${HATS.map(h => { const ok = d.level >= h.lvl, sel = h.id === d.hat; return `<button class="tile${sel ? ' sel' : ''}" data-h="${h.id}" ${ok ? '' : 'disabled'}><span>${h.name}</span>${sel ? '<svg class="ic"><use href="#i-check"/></svg>' : ok ? '' : `<small><svg class="ic"><use href="#i-lock"/></svg>Niveau ${h.lvl}</small>`}</button>`; }).join('')}</div>
        </div>
        <div>
          <h3>Progression · niveau ${d.level}</h3>
          <div class="unl">${UNLOCKS.map(u => `<span class="${d.level >= u.lvl ? 'on' : next && u === next ? 'next' : ''}"><u>Niv. ${u.lvl}</u>${u.name}</span>`).join('')}</div>
        </div>
      </div>
      <h3>Statistiques</h3>
      <div class="stats">${stat('Gagné en travaillant', fmt(d.stats.worked) + ' $') + stat('Total misé', fmt(d.stats.wagered)) + stat('Gagné au jeu', fmt(d.stats.won)) + stat('Plus gros gain', fmt(d.stats.biggest)) + stat('Cacas lancés', fmt(d.stats.poops))}</div>`;
    };
    draw();
    b.onclick = e => {
      const c = e.target.closest('[data-c]'); if (c) { d.color = c.dataset.c; }
      const h = e.target.closest('[data-h]'); if (h && !h.disabled) d.hat = h.dataset.h;
      if (c || h) { G.net.save(); hud(); if (G.onLook) G.onLook(); draw(); }
    };
  }, { wide: true });
}

// ---------- machines à sous ----------
export const SYM = [['7', 1, 150, '#d8283c'], ['BAR', 2, 50, '#111'], ['★', 3, 25, '#d49a10'], ['♦', 4, 12, '#2a6fd6'], ['♠', 4, 12, '#111'], ['♥', 5, 10, '#c0182b']];
export const pickSym = () => { let r = Math.random() * 19; for (const s of SYM) if ((r -= s[1]) < 0) return s; return SYM[5]; };
// Gain d'un tirage (partagé avec la machine 3D)
export const slotWin = (res, stake) => (res[0] === res[1] && res[1] === res[2] ? stake * res[0][2] : res[0] === res[1] ? stake * 2 : 0);
export function openSlots() {
  openModal(G.vip ? 'Machine à sous VIP' : 'Machine à sous', 'aux machines à sous', b => {
    let stake = betValues()[0], busy = false;
    b.innerHTML = `<div class="reels">${[0, 1, 2].map(i => `<div class="reel" id="r${i}"></div>`).join('')}</div>
      <div class="row"><span>Mise</span>${chipRow(betValues(), stake, 'bet')}<button id="spin">Tirer le levier</button></div><p class="msg"></p>
      <h3>Gains</h3><div class="pay">${SYM.map(s => `<span>${s[0]} ${s[0]} ${s[0]} : x${s[2]}</span>`).join('')}<span>Deux premiers pareils : x2</span></div>`;
    const reels = [0, 1, 2].map(i => b.querySelector('#r' + i));
    const show = (el, s) => { el.textContent = s[0]; el.style.color = s[3]; el.style.fontSize = s[0] === 'BAR' ? '30px' : ''; };
    reels.forEach(r => show(r, pickSym()));
    b.onclick = async e => {
      const c = e.target.closest('[data-bet]'); if (c) { stake = +c.dataset.bet; selChip(b, 'bet', stake); return; }
      if (e.target.id !== 'spin' || busy) return;
      if (!bet(stake)) return msg(b, 'Pas assez de jetons. Passe au guichet.');
      busy = true; msg(b, '');
      const res = [pickSym(), pickSym(), pickSym()], stop = [false, false, false];
      const iv = setInterval(() => reels.forEach((r, i) => { if (!stop[i]) show(r, SYM[ri(6)]); }), 70);
      for (let i = 0; i < 3; i++) { await sleep(500 + i * 350); stop[i] = true; show(reels[i], res[i]); }
      clearInterval(iv);
      const w = slotWin(res, stake);
      win(w, 'aux machines à sous');
      msg(b, w ? (w >= stake * 20 ? 'JACKPOT ! ' : 'Gagné ! ') + '+' + fmt(w) + ' jetons' : 'Perdu. La machine te remercie.');
      busy = false;
    };
  });
}

// ---------- dés ----------
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const die = n => `<div class="die">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<i class="${PIPS[n].includes(i) ? 'on' : ''}"></i>`).join('')}</div>`;
// Gain d'un pari aux dés (partagé avec la table 3D) : P = small, big, triple, t7, t14 ; r = les trois dés
export function diceWin(P, r, stake) {
  const t = r[0] + r[1] + r[2], tri = r[0] === r[1] && r[1] === r[2];
  return P === 'triple' ? (tri ? stake * 31 : 0) : P === 't7' ? (t === 7 ? stake * 13 : 0) : P === 't14' ? (t === 14 ? stake * 13 : 0) : tri ? 0 : (P === 'small' && t <= 10) || (P === 'big' && t >= 11) ? stake * 2 : 0;
}
export function openDice() {
  openModal('Dés', 'aux dés', b => {
    if (gate(b, 'dice', 'Les dés')) return;
    let stake = betValues()[1] || betValues()[0], busy = false;
    b.innerHTML = `<p class="lead">Trois dés. Petit = total de 4 à 10, Grand = 11 à 17 (x2, perdus sur un triple). Triple = trois dés identiques (x31). Total exact de 7 ou 14 : x13.</p>
      <div class="felt"><div class="dice" id="dd">${die(1) + die(3) + die(6)}</div><div class="tag center" id="dt">&nbsp;</div></div>
      <div class="row"><span>Mise</span>${chipRow(betValues(), stake, 'bet')}</div>
      <div class="btns" style="margin-top:10px"><button data-p="small">Petit</button><button data-p="big">Grand</button><button data-p="triple">Triple</button><button class="ghost" data-p="t7">Total 7</button><button class="ghost" data-p="t14">Total 14</button></div><p class="msg"></p>`;
    b.onclick = async e => {
      const c = e.target.closest('[data-bet]'); if (c) { stake = +c.dataset.bet; selChip(b, 'bet', stake); return; }
      const p = e.target.closest('[data-p]'); if (!p || busy) return;
      if (!bet(stake)) return msg(b, 'Pas assez de jetons.');
      busy = true; msg(b, 'Les dés roulent…');
      const dd = b.querySelector('#dd');
      for (let i = 0; i < 8; i++) { dd.innerHTML = die(1 + ri(6)) + die(1 + ri(6)) + die(1 + ri(6)); await sleep(90); }
      const r = [1 + ri(6), 1 + ri(6), 1 + ri(6)], t = r[0] + r[1] + r[2], tri = r[0] === r[1] && r[1] === r[2];
      dd.innerHTML = r.map(die).join(''); b.querySelector('#dt').textContent = 'Total : ' + t + (tri ? ' · triple !' : '');
      const P = p.dataset.p;
      const w = diceWin(P, r, stake);
      win(w, 'aux dés'); msg(b, w ? 'Gagné ! +' + fmt(w) + ' jetons' : 'Perdu.'); busy = false;
    };
  });
}

// ---------- roue de la fortune ----------
let fRot = 0;
export function openFortune() {
  openModal('Roue de la fortune', 'à la roue', (b, onClose) => {
    if (gate(b, 'fortune', 'La roue de la fortune')) return;
    let chip = betValues()[0], bets = {}, busy = false;
    const opts = [1, 2, 5, 10, 20];
    b.innerHTML = `<div class="wheelwrap"><canvas id="fw" width="480" height="480"></canvas><div class="grow"><p class="lead">Mise sur un multiplicateur. Si la roue s'arrête dessus, tu gagnes ta mise fois le chiffre, plus ta mise. Sur BANQUE, tout le monde perd.</p>
      <div class="btns">${opts.map(v => `<button data-v="${v}" style="background:${FCOL[v]};color:${v === 20 ? '#111' : '#fff'}">x${v} <span></span></button>`).join('')}</div>
      <div class="row" style="margin-top:10px"><span>Jeton</span>${chipRow(betValues(), chip, 'chip')}</div>
      <div class="row" style="margin-top:10px"><button class="ghost" id="clr">Reprendre</button><button id="go">Faire tourner</button></div><p class="msg"></p></div></div>`;
    const cv = b.querySelector('#fw'); drawWheel(cv, FSEGS, fRot, 0.22); drawPointer(cv);
    const paint = () => b.querySelectorAll('[data-v]').forEach(x => { x.querySelector('span').textContent = bets[x.dataset.v] ? '· ' + fmt(bets[x.dataset.v]) : ''; });
    const total = () => Object.values(bets).reduce((a, c) => a + c, 0);
    const back = () => { const t = total(); bets = {}; refund(t); paint(); };
    onClose(() => { if (!busy) back(); });
    b.onclick = e => {
      const c = e.target.closest('[data-chip]'); if (c) { chip = +c.dataset.chip; selChip(b, 'chip', chip); return; }
      if (busy) return;
      const v = e.target.closest('[data-v]');
      if (v) { if (total() + chip > limit() * 5) return msg(b, 'Limite de mise atteinte pour ce tour (' + fmt(limit() * 5) + ').'); if (!bet(chip, false)) return msg(b, 'Pas assez de jetons.'); bets[v.dataset.v] = (bets[v.dataset.v] || 0) + chip; paint(); return; }
      if (e.target.id === 'clr') return back();
      if (e.target.id === 'go') {
        if (!total()) return msg(b, 'Mise d\'abord.');
        busy = true; msg(b, 'Ça tourne…');
        wagered(total()); const idx = ri(FVALS.length), val = FVALS[idx], placed = bets; bets = {};
        spinWheel(cv, FSEGS, fRot, idx, 4200, 0.22, rot => {
          fRot = rot; const w = val && placed[val] ? placed[val] * (val + 1) : 0;
          win(w, 'à la roue'); paint();
          msg(b, val ? `x${val} ! ` + (w ? `Tu gagnes ${fmt(w)} jetons.` : 'Pas sur ta case.') : 'BANQUE. La maison rafle tout.'); busy = false;
        });
      }
    };
  });
}

// ---------- plus ou moins ----------
export const hv = c => ({ A: 14, K: 13, Q: 12, J: 11 }[rankOf(c)] || +rankOf(c));
// Cotes justes à 95 % : plus la réponse est probable, moins elle rapporte (13 valeurs, tirage avec remise)
export const hiloOdds = (cur, up) => { const v = hv(cur), n = up ? 14 - v : v - 2; return n > 0 ? Math.max(1.01, Math.floor(0.95 * 13 / n * 100) / 100) : 0; };
export function openHilo() {
  openModal('Plus ou moins', 'au plus ou moins', (b, onClose) => {
    if (gate(b, 'hilo', 'Le plus ou moins')) return;
    let stake = betValues()[1] || betValues()[0], cur = null, pot = 0, streak = 0;
    // Cotes justes à 95 % : plus la réponse est probable, moins elle rapporte (13 valeurs, tirage avec remise)
    const odds = up => hiloOdds(cur, up);
    const x = v => 'x' + v.toFixed(2).replace('.', ',');
    const draw = (t) => {
      b.innerHTML = `<p class="lead">Devine si la prochaine carte sera plus haute ou plus basse. Plus c'est risqué, plus ça rapporte. Égalité = perdu. Encaisse quand tu veux.</p>
        <div class="felt center"><div class="hand">${cur ? cardHTML(cur) : cardHTML(null, true)}</div>${pot ? '<div class="tag">Gain en jeu : ' + fmt(pot) + ' · série de ' + streak + '</div>' : ''}</div>
        ${pot ? `<div class="btns"><button data-a="hi" ${odds(true) ? '' : 'disabled'}>Plus haut ${odds(true) ? x(odds(true)) : ''}</button><button data-a="lo" ${odds(false) ? '' : 'disabled'}>Plus bas ${odds(false) ? x(odds(false)) : ''}</button><button class="ghost" data-a="cash">Encaisser ${fmt(pot)}</button></div>`
        : `<div class="row"><span>Mise</span>${chipRow(betValues(), stake, 'bet')}<button data-a="go">Tirer une carte</button></div>`}<p class="msg">${t || ''}</p>`;
    };
    draw();
    // Fermer la fenêtre avec un gain en jeu = encaisser
    onClose(() => { if (pot) { win(pot, 'au plus ou moins'); toast('Plus ou moins : ' + fmt(pot) + ' jetons encaissés'); pot = 0; } });
    b.onclick = e => {
      const c = e.target.closest('[data-bet]'); if (c) { stake = +c.dataset.bet; selChip(b, 'bet', stake); return; }
      const a = e.target.closest('[data-a]'); if (!a || a.disabled) return;
      if (a.dataset.a === 'go') { if (pot) return; if (!bet(stake)) return msg(b, 'Pas assez de jetons.'); cur = randCard(); pot = stake; streak = 0; return draw(); }
      if (!pot) return;
      if (a.dataset.a === 'cash') { const p = pot; pot = 0; win(p, 'au plus ou moins'); return draw('Tu encaisses ' + fmt(p) + ' jetons.'); }
      const up = a.dataset.a === 'hi', k = odds(up); if (!k) return;
      const nx = randCard(), was = hv(cur), ok = up ? hv(nx) > was : hv(nx) < was;
      cur = nx;
      if (ok) { pot = Math.floor(pot * k); streak++; draw('Bien vu !'); }
      else { pot = 0; draw('Raté. La carte était ' + (hv(nx) === was ? 'égale' : up ? 'plus basse' : 'plus haute') + '.'); }
    };
  });
}

// ---------- tickets à gratter ----------
// Couche argentée du ticket (dessin seulement)
function scratchCoat(x, text) {
  const g = x.createLinearGradient(0, 0, 360, 160); g.addColorStop(0, '#a9aaad'); g.addColorStop(.45, '#e4e5e8'); g.addColorStop(.55, '#d2d3d6'); g.addColorStop(1, '#8f9094');
  x.globalCompositeOperation = 'source-over'; x.fillStyle = g; x.fillRect(0, 0, 360, 160);
  x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 1;
  for (let i = -160; i < 360; i += 9) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 160, 160); x.stroke(); }
  x.fillStyle = 'rgba(40,40,46,.7)'; x.font = '800 15px Manrope, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  if ('letterSpacing' in x) x.letterSpacing = '3px';
  x.fillText(text, 180, 80);
}
export function openScratch() {
  openModal('Tickets à gratter', 'aux tickets à gratter', (b, onClose) => {
    if (gate(b, 'scratch', 'Les tickets à gratter')) return;
    const PRICE = 20;
    const prizes = () => { const r = Math.random(); return r < 0.002 ? 2000 : r < 0.015 ? 200 : r < 0.06 ? 60 : r < 0.2 ? 30 : r < 0.4 ? 20 : 0; };
    let busy = false, pending = null;
    onClose(() => { if (pending) pending(true); });
    const draw = () => {
      const no = String(100000 + ri(900000));
      b.innerHTML = `<div class="scratchwrap">
        <div class="ticket"><div class="thead"><b>Le Grand Gratteur</b><small>Ticket N° ${no}</small></div>
          <div class="scratch"><div id="prize" class="prize">?</div><canvas id="sc" width="360" height="160"></canvas></div>
          <div class="tfoot"><span>Gratte la zone argentée</span><span>${PRICE} jetons</span></div></div>
        <div>
          <h3 style="margin-top:0">Lots</h3>
          <div class="prizes"><div><span>Gros lot</span><b>2 000 jetons</b></div><div><span>Deuxième lot</span><b>200 jetons</b></div><div><span>Troisième lot</span><b>60 jetons</b></div><div><span>Petit lot</span><b>30 jetons</b></div><div><span>Remboursé</span><b>20 jetons</b></div></div>
          <p class="lead small">Environ un ticket sur trois rapporte quelque chose.</p>
          <div class="row"><button id="buyt" class="big">Acheter un ticket · ${PRICE} jetons</button></div>
          <p class="msg"></p>
        </div></div>`;
      const cv = b.querySelector('#sc'); cv.style.pointerEvents = 'none';
      scratchCoat(cv.getContext('2d', { willReadFrequently: true }), 'ACHÈTE UN TICKET');
    };
    draw();
    b.onclick = e => {
      if (e.target.closest('button')?.id !== 'buyt' || busy) return;
      if (!bet(PRICE)) return say(b, 'Pas assez de jetons.', 'bad');
      busy = true;
      const p = prizes(); draw(); busy = true;
      const pr = b.querySelector('#prize'); pr.textContent = p ? fmt(p) + ' jetons' : 'Perdu'; pr.classList.toggle('lose', !p);
      const cv = b.querySelector('#sc'), x = cv.getContext('2d', { willReadFrequently: true });
      cv.style.pointerEvents = '';
      scratchCoat(x, 'GRATTE ICI');
      x.globalCompositeOperation = 'destination-out'; x.fillStyle = x.strokeStyle = '#000';
      let down = false, done = false, last = null;
      const finish = closing => {
        if (done) return; done = true; pending = null; busy = false; cv.style.opacity = 0; win(p, 'au grattage');
        if (closing) { if (p) toast('Ticket à gratter : ' + fmt(p) + ' jetons gagnés'); } else say(b, p ? 'Gagné : ' + fmt(p) + ' jetons !' : 'Perdu. Le suivant sera le bon.', p ? 'good' : '');
      };
      pending = finish;
      const scr = ev => {
        if (!down || done) return; const r = cv.getBoundingClientRect();
        const px = (ev.clientX - r.left) * 360 / r.width, py = (ev.clientY - r.top) * 160 / r.height;
        x.lineCap = 'round'; x.lineWidth = 34; x.beginPath(); x.moveTo(last ? last[0] : px, last ? last[1] : py); x.lineTo(px, py); x.stroke();
        x.beginPath(); x.arc(px, py, 18, 0, 7); x.fill(); last = [px, py];
        const data = x.getImageData(0, 0, 360, 160).data; let clear = 0; for (let i = 3; i < data.length; i += 64) if (!data[i]) clear++;
        if (clear / (data.length / 64) > 0.55) finish(false);
      };
      cv.onpointerdown = ev => { down = true; last = null; cv.setPointerCapture(ev.pointerId); scr(ev); };
      cv.onpointermove = scr; cv.onpointerup = () => { down = false; last = null; };
    };
  });
}

// ---------- la fusée (crash) ----------
const rkHist = [];
// Dessin de la fusée, pointe vers +x
function drawRocketShip(x, flame, t) {
  if (flame) {
    const L = 26 + Math.sin(t / 37) * 5 + Math.sin(t / 23) * 3;
    const fg = x.createLinearGradient(-14, 0, -14 - L, 0);
    fg.addColorStop(0, 'rgba(255,248,220,1)'); fg.addColorStop(.25, 'rgba(255,196,90,.95)'); fg.addColorStop(.6, 'rgba(232,96,40,.65)'); fg.addColorStop(1, 'rgba(180,40,30,0)');
    x.fillStyle = fg; x.beginPath(); x.moveTo(-13, -5.5); x.quadraticCurveTo(-14 - L * .55, -7, -14 - L, 0); x.quadraticCurveTo(-14 - L * .55, 7, -13, 5.5); x.closePath(); x.fill();
  }
  // ailerons
  x.fillStyle = '#7d1424';
  x.beginPath(); x.moveTo(-6, -6.5); x.lineTo(-17, -15); x.lineTo(-15, -6.5); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(-6, 6.5); x.lineTo(-17, 15); x.lineTo(-15, 6.5); x.closePath(); x.fill();
  // tuyère
  x.fillStyle = '#3b3b40'; x.fillRect(-16, -4.5, 3.5, 9);
  // corps
  const bg = x.createLinearGradient(0, -8, 0, 8); bg.addColorStop(0, '#ffffff'); bg.addColorStop(.45, '#e9e3d8'); bg.addColorStop(1, '#9d968b');
  x.fillStyle = bg; x.beginPath(); x.moveTo(-13, -7); x.lineTo(9, -7); x.quadraticCurveTo(21, -6, 27, 0); x.quadraticCurveTo(21, 6, 9, 7); x.lineTo(-13, 7); x.closePath(); x.fill();
  // nez
  x.save(); x.clip(); const ng = x.createLinearGradient(0, -8, 0, 8); ng.addColorStop(0, '#c8283d'); ng.addColorStop(1, '#6e1424'); x.fillStyle = ng; x.fillRect(14, -9, 16, 18);
  x.fillStyle = 'rgba(201,162,74,.9)'; x.fillRect(12.5, -9, 1.6, 18); x.restore();
  // hublot
  x.fillStyle = '#c9a24a'; x.beginPath(); x.arc(2, 0, 4.2, 0, 7); x.fill();
  const wg = x.createRadialGradient(1, -1.5, .5, 2, 0, 3.2); wg.addColorStop(0, '#bfe3ff'); wg.addColorStop(1, '#244a72'); x.fillStyle = wg; x.beginPath(); x.arc(2, 0, 3, 0, 7); x.fill();
}
export function openRocket() {
  openModal('La Fusée', 'à la fusée', (b, onClose) => {
    if (gate(b, 'rocket', 'La Fusée')) return;
    let stake = betValues()[1] || betValues()[0], flying = false, mult = 1, crash = 1, raf = 0, t0 = 0;
    b.innerHTML = `<div class="rocket"><canvas id="rk" width="1456" height="520"></canvas><div class="rkhist" id="rkh"></div><div id="mult"><small>Multiplicateur</small><span>x1,00</span></div></div>
      <div class="row"><span>Mise</span>${chipRow(betValues(), stake, 'bet')}<span class="spacer"></span><button id="launch" class="big">Décoller</button><button id="rcash" class="big" disabled>Encaisser</button></div><p class="msg"></p>
      <p class="lead small">Le multiplicateur grimpe tant que la fusée vole. Encaisse avant l'explosion : elle peut survenir à tout moment.</p>`;
    const cv = b.querySelector('#rk'), x = cv.getContext('2d'), M = b.querySelector('#mult'), MV = M.querySelector('span');
    const W = 728, H = 260, PL = 54, PR = 22, PT = 26, PB = 32;
    x.scale(2, 2);
    const stars = Array.from({ length: 90 }, (_, i) => ({ x: (i * 137.51) % W, y: (i * 71.37 + (i % 5) * 13) % H, s: i % 9 === 0 ? 1.6 : i % 3 === 0 ? 1.1 : .7, a: .2 + ((i * 37) % 10) / 16 }));
    const fx2 = v => v.toFixed(2).replace('.', ',');
    const nice = (r, c) => c.find(v => r / v <= 4.2) || c[c.length - 1];
    let smoke = [], debris = [], blobs = [], boomAt = 0, boomXY = null, fxRaf = 0, lastT = performance.now(), frozen = null;
    const hist = () => { b.querySelector('#rkh').innerHTML = rkHist.map(v => `<span class="${v >= 2 ? 'hi' : v < 1.2 ? 'lo' : ''}">x${fx2(v)}</span>`).join(''); };
    hist();
    // Une image : fond étoilé, grille, courbe, fumée, fusée ou explosion
    const frame = (boom, now) => {
      const dt = Math.min(.05, (now - lastT) / 1000); lastT = now;
      const m = Math.max(1, mult), tt = Math.log(m) / 0.288;
      const view = frozen || { maxT: Math.max(8, tt * 1.18), maxM: Math.max(2, 1 + (m - 1) * 1.22) };
      const { maxT, maxM } = view, gw = W - PL - PR, gh = H - PT - PB;
      const X = s => PL + s / maxT * gw, Y = v => H - PB - (v - 1) / (maxM - 1) * gh;
      const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#04050b'); bg.addColorStop(1, '#121626'); x.fillStyle = bg; x.fillRect(0, 0, W, H);
      const off = tt * 30;
      for (const s of stars) { x.fillStyle = `rgba(230,232,255,${s.a})`; x.fillRect(((s.x - off * s.s) % W + W) % W, (s.y + off * .35 * s.s) % H, s.s, s.s); }
      // grille
      x.font = '700 10.5px Manrope, sans-serif'; x.textBaseline = 'middle'; x.lineWidth = 1;
      const sm = nice(maxM - 1, [.25, .5, 1, 2, 5, 10, 20, 50, 100, 250, 500, 1000]);
      for (let v = 1; v <= maxM + 1e-6; v += sm) { const y = Math.round(Y(v)) + .5; x.strokeStyle = 'rgba(255,255,255,.06)'; x.beginPath(); x.moveTo(PL, y); x.lineTo(W - PR, y); x.stroke(); x.fillStyle = 'rgba(200,195,185,.55)'; x.textAlign = 'right'; x.fillText('x' + (Math.round(v * 100) / 100).toString().replace('.', ','), PL - 10, y); }
      const st = nice(maxT, [1, 2, 5, 10, 15, 30, 60, 120]);
      x.textAlign = 'center'; x.textBaseline = 'top';
      for (let s = 0; s <= maxT + 1e-6; s += st) { const xx = Math.round(X(s)) + .5; x.strokeStyle = 'rgba(255,255,255,.04)'; x.beginPath(); x.moveTo(xx, PT); x.lineTo(xx, H - PB); x.stroke(); x.fillStyle = 'rgba(200,195,185,.45)'; x.fillText(s + ' s', xx, H - PB + 9); }
      x.strokeStyle = 'rgba(255,255,255,.14)'; x.beginPath(); x.moveTo(PL + .5, PT); x.lineTo(PL + .5, H - PB + .5); x.lineTo(W - PR, H - PB + .5); x.stroke();
      // courbe
      const px = X(tt), py = Y(m);
      if (tt > 0) {
        x.beginPath(); x.moveTo(X(0), Y(1)); for (let i = 1; i <= 60; i++) { const s = tt * i / 60; x.lineTo(X(s), Y(Math.exp(.288 * s))); }
        const line = new Path2D(); line.moveTo(X(0), Y(1)); for (let i = 1; i <= 60; i++) { const s = tt * i / 60; line.lineTo(X(s), Y(Math.exp(.288 * s))); }
        x.lineTo(px, H - PB); x.lineTo(X(0), H - PB); x.closePath();
        const fg = x.createLinearGradient(0, py, 0, H - PB); fg.addColorStop(0, boom ? 'rgba(231,96,80,.28)' : 'rgba(201,162,74,.3)'); fg.addColorStop(1, 'rgba(201,162,74,0)'); x.fillStyle = fg; x.fill();
        x.strokeStyle = boom ? '#e7806e' : '#e0c27a'; x.lineWidth = 2.5; x.lineJoin = 'round'; x.stroke(line);
      }
      const ang = Math.atan2(-(.288 * m) * gh / (maxM - 1), gw / maxT);
      // fumée
      if (flying && !boom) { const tx = px - Math.cos(ang) * 18, ty = py - Math.sin(ang) * 18; smoke.push({ x: tx, y: ty, r: 3, a: .35, vx: -Math.cos(ang) * 20 + (Math.random() - .5) * 10, vy: -Math.sin(ang) * 20 + (Math.random() - .5) * 10 }); }
      smoke = smoke.filter(p => (p.a -= dt * .45) > 0);
      for (const p of smoke) { p.r += dt * 22; p.x += p.vx * dt; p.y += p.vy * dt; const sg = x.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r); sg.addColorStop(0, `rgba(205,205,220,${p.a * .45})`); sg.addColorStop(1, 'rgba(205,205,220,0)'); x.fillStyle = sg; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill(); }
      if (!boom) { x.save(); x.translate(px, py); x.rotate(ang); x.scale(1.25, 1.25); drawRocketShip(x, flying, now); x.restore(); }
      else if (boomXY) {
        const k = Math.min(1, (now - boomAt) / 1500), e = 1 - Math.pow(1 - k, 3), [bx, by] = boomXY;
        if (k < .15) { x.fillStyle = `rgba(255,240,210,${(.15 - k) * 2.4})`; x.fillRect(0, 0, W, H); }
        x.strokeStyle = `rgba(255,214,160,${.45 * (1 - k) * (1 - k)})`; x.lineWidth = 2 * (1 - k) + .5; x.beginPath(); x.arc(bx, by, 12 + 130 * e, 0, 7); x.stroke();
        // boule de feu : plusieurs nuages qui gonflent puis s'éteignent
        if (k < .8) for (const f of blobs) {
          const fr = f.r * (.35 + .65 * Math.sin(Math.min(1, k * 1.8) * Math.PI / 2)) * (1 - k * .5), fx = bx + f.dx * e, fy = by + f.dy * e - k * 14, al = Math.max(0, 1 - k / .8);
          const g = x.createRadialGradient(fx, fy, 0, fx, fy, fr); g.addColorStop(0, `rgba(255,248,220,${al})`); g.addColorStop(.3, `rgba(255,190,90,${.95 * al})`); g.addColorStop(.65, `rgba(214,72,38,${.7 * al})`); g.addColorStop(1, 'rgba(90,20,20,0)');
          x.fillStyle = g; x.beginPath(); x.arc(fx, fy, fr, 0, 7); x.fill();
        }
        for (const d of debris) {
          d.vy += 190 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= .985; d.r += d.w * dt;
          if (d.ember) { x.fillStyle = `rgba(255,${150 + d.h},60,${Math.max(0, 1 - k * 1.3)})`; x.fillRect(d.x, d.y, 2, 2); }
          else { x.save(); x.translate(d.x, d.y); x.rotate(d.r); x.globalAlpha = Math.max(0, 1 - k * .9); x.fillStyle = d.c; x.fillRect(-d.s, -d.s * .45, d.s * 2, d.s * .9); x.restore(); }
        }
        if (k < 1) { if (smoke.length < 40) for (let i = 0; i < 2; i++) smoke.push({ x: bx + (Math.random() - .5) * 20, y: by + (Math.random() - .5) * 20, r: 6, a: .4 * (1 - k), vx: (Math.random() - .5) * 30, vy: -10 - Math.random() * 15 }); }
      }
      MV.textContent = 'x' + fx2(m);
      return [px, py];
    };
    const paint = (boom) => {
      const now = performance.now();
      if (!boom) { M.classList.remove('boom'); frame(false, now); return; }
      // Explosion animée
      cancelAnimationFrame(fxRaf);
      const tt = Math.log(Math.max(1, mult)) / 0.288;
      frozen = { maxT: Math.max(8, tt * 1.18), maxM: Math.max(2, 1 + (Math.max(1, mult) - 1) * 1.22) };
      const gw = W - PL - PR, gh = H - PT - PB;
      boomXY = [PL + tt / frozen.maxT * gw, H - PB - (Math.max(1, mult) - 1) / (frozen.maxM - 1) * gh]; boomAt = now; M.classList.add('boom');
      blobs = Array.from({ length: 7 }, (_, i) => ({ r: i ? 22 + Math.random() * 22 : 56, dx: i ? (Math.random() - .5) * 60 : 0, dy: i ? (Math.random() - .5) * 46 : 0 }));
      debris = Array.from({ length: 46 }, (_, i) => { const a = Math.random() * 7, v = 60 + Math.random() * 220; return { x: boomXY[0], y: boomXY[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: a, w: (Math.random() - .5) * 14, s: 2 + Math.random() * 3.5, c: ['#ece6da', '#a8192b', '#c9a24a', '#5a5a60'][i % 4], ember: i > 22, h: ri(90) }; });
      const anim = t => { frame(true, t); if (t - boomAt < 2200) fxRaf = requestAnimationFrame(anim); };
      fxRaf = requestAnimationFrame(anim);
    };
    paint();
    const end = () => { flying = false; cancelAnimationFrame(raf); b.querySelector('#launch').disabled = false; b.querySelector('#rcash').disabled = true; rkHist.unshift(crash); rkHist.length = Math.min(rkHist.length, 8); hist(); };
    const loop = t => {
      mult = Math.exp((performance.now() - t0) / 1000 * 0.288);
      if (mult >= crash) { mult = crash; paint(true); end(); say(b, 'Boum ! Explosion à x' + crash.toFixed(2).replace('.', ',') + '.', 'bad'); return; }
      paint(); raf = requestAnimationFrame(loop);
    };
    onClose(() => {
      cancelAnimationFrame(fxRaf);
      if (!flying) return;
      const m = Math.exp((performance.now() - t0) / 1000 * 0.288); end();
      if (m < crash) { const w = Math.floor(stake * m); win(w, 'à la fusée'); toast('Fusée : encaissé à x' + m.toFixed(2).replace('.', ',') + ' (+' + fmt(w) + ' jetons)'); }
      else toast('La fusée a explosé à x' + crash.toFixed(2).replace('.', ','));
    });
    b.onclick = e => {
      const c = e.target.closest('[data-bet]'); if (c && !flying) { stake = +c.dataset.bet; selChip(b, 'bet', stake); return; }
      const id = e.target.closest('button')?.id;
      if (id === 'launch' && !flying) {
        if (!bet(stake)) return say(b, 'Pas assez de jetons.', 'bad');
        crash = Math.max(1, Math.floor(0.96 / (1 - Math.random()) * 100) / 100); // espérance ~96 %
        cancelAnimationFrame(fxRaf); smoke = []; debris = []; frozen = null; boomXY = null; M.classList.remove('won', 'boom');
        mult = 1; flying = true; t0 = performance.now(); say(b, '');
        b.querySelector('#launch').disabled = true; b.querySelector('#rcash').disabled = false;
        if (crash <= 1) { mult = 1; paint(true); end(); say(b, 'Explosion au décollage !', 'bad'); return; }
        raf = requestAnimationFrame(loop);
      }
      if (id === 'rcash' && flying) {
        mult = Math.min(Math.exp((performance.now() - t0) / 1000 * 0.288), crash);
        if (mult >= crash) { paint(true); end(); say(b, 'Trop tard ! Explosion à x' + crash.toFixed(2).replace('.', ',') + '.', 'bad'); return; }
        const w = Math.floor(stake * mult); end(); paint(); M.classList.add('won'); win(w, 'à la fusée'); say(b, 'Encaissé à x' + mult.toFixed(2).replace('.', ',') + ' : +' + fmt(w) + ' jetons', 'good');
      }
    };
  });
}

export { toast, esc };
