// Petites fonctions partagées
export const $ = id => document.getElementById(id);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rnd = (a, b) => a + Math.random() * (b - a);
export const ri = n => Math.floor(Math.random() * n);
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const fmt = n => Math.floor(n || 0).toLocaleString('fr-FR');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Clé de base de données à partir d'un pseudo : minuscules, sans accents, caractères sûrs
export function nameKey(name) {
  return String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);
}

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const COLORS = ['#e94b3c', '#f2c14e', '#3fb0ff', '#46c26b', '#b05cff', '#ff7ac1', '#f0f0f0', '#ff8a2a', '#1fc7b6', '#8a5a3a'];
export const safeColor = c => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#888888');
export const safeName = n => String(n ?? 'Joueur').replace(/[\u0000-\u001f]/g, '').slice(0, 16) || 'Joueur';
