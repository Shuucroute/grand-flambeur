// Jeux en solo et services : guichet, bar, machines à sous, dés, roue, plus ou moins, grattage, fusée, garde-robe
import { G, openModal, bet, wagered, win, refund, exchange, spendCash, chipRow, selChip, betValues, limit, locked, toast, hud } from '../ui.js';
import { ri, sleep, fmt, esc, COLORS } from '../util.js';
import { unlocked, unlockLevel, HATS, UNLOCKS } from '../progress.js';
import { FVALS, FCOL, FSEGS, drawWheel, drawPointer, spinWheel } from '../wheels.js';
import { cardHTML, randCard, rankOf } from '../cards.js';

const gate = (b, id, name) => { if (unlocked(G.data, id)) return false; locked(b, name, unlockLevel(id)); return true; };
const msg = (b, t) => { const m = b.querySelector('.msg'); if (m) m.textContent = t; };

// ---------- guichet ----------
export function openGuichet() {
  openModal('Guichet', 'au guichet', b => {
    const row = (attr, cls) => [10, 50, 100, 500, 1000].map(v => `<button class="${cls}" data-${attr}="${v}">${fmt(v)}</button>`).join('') + `<button class="${cls}" data-${attr}="all">Tout</button>`;
    b.innerHTML = `<p class="lead">« Billets contre jetons, un pour un. Pas de crédit, pas de discussion. »</p>
      <h3>Acheter des jetons avec tes billets</h3><div class="btns">${row('buy', '')}</div>
      <h3>Revendre des jetons contre des billets</h3><div class="btns">${row('sell', 'ghost')}</div><p class="msg"></p>`;
    b.onclick = e => {
      const t = e.target.closest('button'); if (!t) return;
      const d = G.data;
      if (t.dataset.buy) { const v = t.dataset.buy === 'all' ? Math.floor(d.cash) : +t.dataset.buy; msg(b, v > 0 && exchange(true, v) ? fmt(v) + ' jetons pour toi. Bonne chance.' : 'Pas assez de billets. Va travailler dehors.'); }
      if (t.dataset.sell) { const v = t.dataset.sell === 'all' ? Math.floor(d.chips) : +t.dataset.sell; msg(b, v > 0 && exchange(false, v) ? fmt(v) + ' $ en billets. Le guichetier a l\'air déçu.' : 'Tu n\'as pas autant de jetons.'); }
    };
  });
}

// ---------- bar ----------
export function openBar() {
  openModal('Bar', 'au bar', b => {
    const D = [['Verre d\'eau tiède', 0, 'Rafraîchissant. Enfin, presque.'], ['Jus de chaussette', 2, 'Le barman jure que c\'est du café.'], ['Cocktail du Flambeur', 8, 'Tu te sens chanceux. Ça ne change rien, mais tu te sens chanceux.'], ['Champagne pour la salle', 100, 'Tout le casino lève son verre à ta santé.']];
    b.innerHTML = `<p class="lead">Payé en billets. Aucun effet sur tes chances, désolé.</p><div class="btns">${D.map((d, i) => `<button data-d="${i}">${d[0]} · ${d[1]} $</button>`).join('')}</div><p class="msg"></p>`;
    b.onclick = e => {
      const t = e.target.closest('[data-d]'); if (!t) return; const d = D[+t.dataset.d];
      if (!spendCash(d[1])) return msg(b, 'Pas assez de billets.');
      msg(b, d[2]);
      if (d[1] >= 100) G.net.broadcast('chat', { sys: 1, m: G.data.name + ' offre le champagne à tout le casino !' });
    };
  });
}

// ---------- garde-robe (tenue et chapeau) ----------
export function openWardrobe() {
  openModal('Garde-robe', 'à la garde-robe', b => {
    const d = G.data, cols = unlocked(d, 'colors') ? COLORS : COLORS.slice(0, 4);
    const draw = () => {
      b.innerHTML = `<h3>Couleur de ta tenue</h3><div class="btns">${cols.map(c => `<button class="sw${c === d.color ? ' sel' : ''}" style="background:${c}" data-c="${c}" aria-label="Couleur"></button>`).join('')}</div>
        ${unlocked(d, 'colors') ? '' : `<p class="lead small">Six couleurs de plus au niveau ${unlockLevel('colors')}.</p>`}
        <h3>Chapeau</h3><div class="btns">${HATS.map(h => `<button class="${h.id === d.hat ? '' : 'ghost'}" data-h="${h.id}" ${d.level >= h.lvl ? '' : 'disabled'}>${h.name}${d.level >= h.lvl ? '' : ' · niv. ' + h.lvl}</button>`).join('')}</div>
        <h3>Ta progression</h3><div class="unl">${UNLOCKS.map(u => `<span class="${d.level >= u.lvl ? 'on' : ''}">Niv. ${u.lvl} · ${u.name}</span>`).join('')}</div>
        <h3>Tes statistiques</h3><p class="lead">Gagné en travaillant : ${fmt(d.stats.worked)} $ · Misé : ${fmt(d.stats.wagered)} · Gagné au jeu : ${fmt(d.stats.won)} · Plus gros gain : ${fmt(d.stats.biggest)} · Cacas lancés : ${fmt(d.stats.poops)}</p>`;
    };
    draw();
    b.onclick = e => {
      const c = e.target.closest('[data-c]'); if (c) { d.color = c.dataset.c; }
      const h = e.target.closest('[data-h]'); if (h && !h.disabled) d.hat = h.dataset.h;
      if (c || h) { G.net.save(); hud(); if (G.onLook) G.onLook(); draw(); }
    };
  });
}

// ---------- machines à sous ----------
const SYM = [['7', 1, 150, '#d8283c'], ['BAR', 2, 50, '#111'], ['★', 3, 25, '#d49a10'], ['♦', 4, 12, '#2a6fd6'], ['♠', 4, 12, '#111'], ['♥', 5, 10, '#c0182b']];
const pickSym = () => { let r = Math.random() * 19; for (const s of SYM) if ((r -= s[1]) < 0) return s; return SYM[5]; };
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
      let w = 0; if (res[0] === res[1] && res[1] === res[2]) w = stake * res[0][2]; else if (res[0] === res[1]) w = stake * 2;
      win(w, 'aux machines à sous');
      msg(b, w ? (w >= stake * 20 ? 'JACKPOT ! ' : 'Gagné ! ') + '+' + fmt(w) + ' jetons' : 'Perdu. La machine te remercie.');
      busy = false;
    };
  });
}

// ---------- dés ----------
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const die = n => `<div class="die">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<i class="${PIPS[n].includes(i) ? 'on' : ''}"></i>`).join('')}</div>`;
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
      const w = P === 'triple' ? (tri ? stake * 31 : 0) : P === 't7' ? (t === 7 ? stake * 13 : 0) : P === 't14' ? (t === 14 ? stake * 13 : 0) : tri ? 0 : (P === 'small' && t <= 10) || (P === 'big' && t >= 11) ? stake * 2 : 0;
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
const hv = c => ({ A: 14, K: 13, Q: 12, J: 11 }[rankOf(c)] || +rankOf(c));
export function openHilo() {
  openModal('Plus ou moins', 'au plus ou moins', (b, onClose) => {
    if (gate(b, 'hilo', 'Le plus ou moins')) return;
    let stake = betValues()[1] || betValues()[0], cur = null, pot = 0, streak = 0;
    // Cotes justes à 95 % : plus la réponse est probable, moins elle rapporte (13 valeurs, tirage avec remise)
    const odds = up => { const v = hv(cur), n = up ? 14 - v : v - 2; return n > 0 ? Math.max(1.01, Math.floor(0.95 * 13 / n * 100) / 100) : 0; };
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
export function openScratch() {
  openModal('Tickets à gratter', 'aux tickets à gratter', (b, onClose) => {
    if (gate(b, 'scratch', 'Les tickets à gratter')) return;
    const PRICE = 20;
    const prizes = () => { const r = Math.random(); return r < 0.002 ? 2000 : r < 0.015 ? 200 : r < 0.06 ? 60 : r < 0.2 ? 30 : r < 0.4 ? 20 : 0; };
    let busy = false, pending = null;
    onClose(() => { if (pending) pending(true); });
    const draw = () => {
      b.innerHTML = `<p class="lead">Un ticket coûte ${PRICE} jetons. Gratte la zone argentée avec la souris. Lot maximum : 2 000 jetons.</p>
        <div class="scratch"><div id="prize" class="prize">?</div><canvas id="sc" width="360" height="160"></canvas></div>
        <div class="btns"><button id="buyt">Acheter un ticket</button></div><p class="msg"></p>`;
    };
    draw();
    b.onclick = e => {
      if (e.target.id !== 'buyt' || busy) return;
      if (!bet(PRICE)) return msg(b, 'Pas assez de jetons.');
      busy = true;
      const p = prizes(); draw(); busy = true;
      const pr = b.querySelector('#prize'); pr.textContent = p ? fmt(p) + ' jetons' : 'Perdu';
      const cv = b.querySelector('#sc'), x = cv.getContext('2d', { willReadFrequently: true });
      const g = x.createLinearGradient(0, 0, 360, 160); g.addColorStop(0, '#b9b9b9'); g.addColorStop(.5, '#e6e6e6'); g.addColorStop(1, '#9a9a9a');
      x.fillStyle = g; x.fillRect(0, 0, 360, 160); x.fillStyle = '#555'; x.font = '700 22px Barlow, sans-serif'; x.textAlign = 'center'; x.fillText('GRATTE ICI', 180, 88);
      x.globalCompositeOperation = 'destination-out';
      let down = false, done = false;
      const finish = closing => {
        if (done) return; done = true; pending = null; busy = false; cv.style.opacity = 0; win(p, 'au grattage');
        if (closing) { if (p) toast('Ticket à gratter : ' + fmt(p) + ' jetons gagnés'); } else msg(b, p ? 'Gagné : ' + fmt(p) + ' jetons !' : 'Perdu. Le suivant sera le bon.');
      };
      pending = finish;
      const scr = ev => {
        if (!down || done) return; const r = cv.getBoundingClientRect();
        x.beginPath(); x.arc((ev.clientX - r.left) * 360 / r.width, (ev.clientY - r.top) * 160 / r.height, 18, 0, 7); x.fill();
        const data = x.getImageData(0, 0, 360, 160).data; let clear = 0; for (let i = 3; i < data.length; i += 64) if (!data[i]) clear++;
        if (clear / (data.length / 64) > 0.55) finish(false);
      };
      cv.onpointerdown = ev => { down = true; cv.setPointerCapture(ev.pointerId); scr(ev); };
      cv.onpointermove = scr; cv.onpointerup = () => { down = false; };
    };
  });
}

// ---------- la fusée (crash) ----------
export function openRocket() {
  openModal('La Fusée', 'à la fusée', (b, onClose) => {
    if (gate(b, 'rocket', 'La Fusée')) return;
    let stake = betValues()[1] || betValues()[0], flying = false, mult = 1, crash = 1, raf = 0, t0 = 0;
    b.innerHTML = `<p class="lead">La fusée décolle et le multiplicateur grimpe. Encaisse avant qu'elle explose. Elle peut exploser à tout moment.</p>
      <div class="rocket"><canvas id="rk" width="640" height="260"></canvas><div id="mult">x1,00</div></div>
      <div class="row"><span>Mise</span>${chipRow(betValues(), stake, 'bet')}<button id="launch">Décoller</button><button id="rcash" disabled>Encaisser</button></div><p class="msg"></p>`;
    const cv = b.querySelector('#rk'), x = cv.getContext('2d'), M = b.querySelector('#mult');
    const paint = (boom) => {
      x.fillStyle = '#0b0d26'; x.fillRect(0, 0, 640, 260);
      for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect((i * 97) % 640, (i * 53) % 260, 2, 2); }
      const k = Math.min(1, Math.log(mult) / Math.log(10)); const px = 30 + k * 560, py = 230 - k * 190;
      x.strokeStyle = '#f2c14e'; x.lineWidth = 3; x.beginPath(); x.moveTo(30, 230); x.quadraticCurveTo(px * 0.7, 230, px, py); x.stroke();
      x.font = '40px serif'; x.textAlign = 'center'; x.fillStyle = boom ? '#ff4a3a' : '#fff';
      x.save(); x.translate(px, py); x.rotate(-0.6); x.fillRect(-14, -6, 28, 12); x.fillStyle = '#d8283c'; x.beginPath(); x.moveTo(14, -6); x.lineTo(24, 0); x.lineTo(14, 6); x.fill(); x.restore();
      if (boom) { x.fillStyle = 'rgba(255,120,40,.85)'; x.beginPath(); x.arc(px, py, 30, 0, 7); x.fill(); }
      M.textContent = 'x' + mult.toFixed(2).replace('.', ',');
    };
    paint();
    const end = () => { flying = false; cancelAnimationFrame(raf); b.querySelector('#launch').disabled = false; b.querySelector('#rcash').disabled = true; };
    const loop = t => {
      mult = Math.exp((performance.now() - t0) / 1000 * 0.288);
      if (mult >= crash) { mult = crash; paint(true); end(); msg(b, 'Boum ! Explosion à x' + crash.toFixed(2).replace('.', ',') + '.'); return; }
      paint(); raf = requestAnimationFrame(loop);
    };
    onClose(() => {
      if (!flying) return;
      const m = Math.exp((performance.now() - t0) / 1000 * 0.288); end();
      if (m < crash) { const w = Math.floor(stake * m); win(w, 'à la fusée'); toast('Fusée : encaissé à x' + m.toFixed(2).replace('.', ',') + ' (+' + fmt(w) + ' jetons)'); }
      else toast('La fusée a explosé à x' + crash.toFixed(2).replace('.', ','));
    });
    b.onclick = e => {
      const c = e.target.closest('[data-bet]'); if (c && !flying) { stake = +c.dataset.bet; selChip(b, 'bet', stake); return; }
      if (e.target.id === 'launch' && !flying) {
        if (!bet(stake)) return msg(b, 'Pas assez de jetons.');
        crash = Math.max(1, Math.floor(0.96 / (1 - Math.random()) * 100) / 100); // espérance ~96 %
        mult = 1; flying = true; t0 = performance.now(); msg(b, '');
        b.querySelector('#launch').disabled = true; b.querySelector('#rcash').disabled = false;
        if (crash <= 1) { mult = 1; paint(true); end(); msg(b, 'Explosion au décollage !'); return; }
        raf = requestAnimationFrame(loop);
      }
      if (e.target.id === 'rcash' && flying) {
        mult = Math.min(Math.exp((performance.now() - t0) / 1000 * 0.288), crash);
        if (mult >= crash) { paint(true); end(); msg(b, 'Trop tard ! Explosion à x' + crash.toFixed(2).replace('.', ',') + '.'); return; }
        const w = Math.floor(stake * mult); end(); win(w, 'à la fusée'); msg(b, 'Encaissé à x' + mult.toFixed(2).replace('.', ',') + ' : +' + fmt(w) + ' jetons');
      }
    };
  });
}
export { toast, esc };
