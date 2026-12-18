// Roues dessinées (roulette, roue de la fortune) : utilisées dans les fenêtres et comme textures 3D
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const RSEGS = WHEEL.map(n => ({ label: String(n), color: n === 0 ? '#0f7a3d' : RED.has(n) ? '#b3172a' : '#151515' }));
export const FVALS = [1, 2, 1, 5, 1, 2, 1, 10, 1, 2, 1, 5, 1, 2, 1, 20, 1, 2, 1, 5, 1, 10, 2, 0];
export const FCOL = { 0: '#111111', 1: '#d8283c', 2: '#3f8fe0', 5: '#2f9e57', 10: '#e07a1f', 20: '#f2c14e' };
export const FSEGS = FVALS.map(v => ({ label: v ? 'x' + v : 'BANQUE', color: FCOL[v], fg: v === 20 ? '#111' : '#fff' }));

export function drawWheel(cv, segs, rot, hub) {
  const x = cv.getContext('2d'), W = cv.width, c = W / 2, R = c - 6, a = 2 * Math.PI / segs.length;
  x.clearRect(0, 0, W, W);
  x.fillStyle = '#5a3417'; x.beginPath(); x.arc(c, c, c - 1, 0, 7); x.fill();
  segs.forEach((s, i) => {
    const th = rot + i * a;
    x.beginPath(); x.moveTo(c, c); x.arc(c, c, R, th - a / 2 - Math.PI / 2, th + a / 2 - Math.PI / 2); x.closePath();
    x.fillStyle = s.color; x.fill(); x.strokeStyle = 'rgba(242,193,78,.7)'; x.lineWidth = 1.5; x.stroke();
    x.save(); x.translate(c, c); x.rotate(th); x.fillStyle = s.fg || '#fff';
    // le texte est écrit le long du rayon s'il est long (BANQUE), sinon à l'horizontale
    let fs = Math.round(R * (segs.length > 30 ? 0.085 : 0.1));
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (s.label.length > 3) {
      x.rotate(-Math.PI / 2); x.font = '700 ' + Math.round(fs * .8) + 'px Barlow, sans-serif';
      x.fillText(s.label, R * 0.68, 0);
    } else { x.font = '700 ' + fs + 'px Barlow, sans-serif'; x.fillText(s.label, 0, -R * 0.85); }
    x.restore();
  });
  x.strokeStyle = '#d9a441'; x.lineWidth = 3; x.beginPath(); x.arc(c, c, R + 1, 0, 7); x.stroke();
  x.fillStyle = '#3a2210'; x.beginPath(); x.arc(c, c, R * (hub || 0.5), 0, 7); x.fill();
  x.strokeStyle = 'rgba(242,193,78,.8)'; x.lineWidth = 2; x.beginPath(); x.arc(c, c, R * (hub || 0.5), 0, 7); x.stroke();
  x.fillStyle = '#f2c14e'; x.beginPath(); x.arc(c, c, R * 0.1, 0, 7); x.fill();
}
export function drawPointer(cv) {
  const x = cv.getContext('2d'), c = cv.width / 2;
  x.fillStyle = '#fff'; x.strokeStyle = '#111'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(c - 12, 2); x.lineTo(c + 12, 2); x.lineTo(c, 28); x.closePath(); x.fill(); x.stroke();
}
export function spinWheel(cv, segs, from, idx, ms, hub, done) {
  const a = 2 * Math.PI / segs.length, T = 2 * Math.PI, target = -idx * a;
  const delta = ((target - from) % T + T) % T, to = from + T * 5 + delta, t0 = performance.now();
  const step = t => {
    const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3;
    drawWheel(cv, segs, from + (to - from) * e, hub); drawPointer(cv);
    if (k < 1) requestAnimationFrame(step); else done(to % T);
  };
  requestAnimationFrame(step);
}
