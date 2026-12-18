// Niveaux, expérience et déblocages
export const LEVELS = [0, 0, 150, 400, 800, 1400, 2300, 3500, 5200, 7500, 10500, 15000, 21000];
// LEVELS[n] = XP total nécessaire pour atteindre le niveau n
export function levelOf(xp) { let l = 1; while (l + 1 < LEVELS.length && xp >= LEVELS[l + 1]) l++; return l; }
export function nextLevelXp(l) { return LEVELS[l + 1] ?? null; }

export const UNLOCKS = [
  { id: 'slots', lvl: 1, name: 'Machines à sous' },
  { id: 'litter', lvl: 1, name: 'Ramasser les déchets' },
  { id: 'pigeons', lvl: 1, name: 'Chasser les pigeons' },
  { id: 'statue', lvl: 1, name: 'Faire la statue' },
  { id: 'blackjack', lvl: 2, name: 'Blackjack' },
  { id: 'carwash', lvl: 2, name: 'Laver les voitures' },
  { id: 'roulette', lvl: 3, name: 'Roulette' },
  { id: 'poop', lvl: 3, name: 'Ramasser et lancer des cacas' },
  { id: 'dice', lvl: 4, name: 'Dés' },
  { id: 'sign', lvl: 4, name: 'Faire tourner la pancarte' },
  { id: 'poker', lvl: 5, name: 'Poker' },
  { id: 'door', lvl: 5, name: 'Tenir la porte du casino' },
  { id: 'hilo', lvl: 5, name: 'Plus ou moins' },
  { id: 'fortune', lvl: 6, name: 'Roue de la fortune' },
  { id: 'colors', lvl: 6, name: 'Nouvelles couleurs de tenue' },
  { id: 'scratch', lvl: 7, name: 'Tickets à gratter' },
  { id: 'vip', lvl: 8, name: 'Salon VIP (mises x10)' },
  { id: 'hats', lvl: 8, name: 'Chapeaux' },
  { id: 'rocket', lvl: 10, name: 'La Fusée' },
  { id: 'crown', lvl: 12, name: 'Couronne dorée' },
];
export const unlocked = (data, id) => (data.level || 1) >= (UNLOCKS.find(u => u.id === id)?.lvl ?? 99);
export const unlockLevel = id => UNLOCKS.find(u => u.id === id)?.lvl ?? 99;

export const HATS = [
  { id: 'none', name: 'Aucun', lvl: 1 },
  { id: 'cap', name: 'Casquette', lvl: 8 },
  { id: 'top', name: 'Haut-de-forme', lvl: 8 },
  { id: 'cowboy', name: 'Chapeau de cowboy', lvl: 9 },
  { id: 'crown', name: 'Couronne', lvl: 12 },
];

export function defaultData(name) {
  return {
    name, cash: 50, chips: 0, xp: 0, level: 1, color: '#e94b3c', hat: 'none',
    stats: { worked: 0, wagered: 0, won: 0, biggest: 0, poops: 0 },
    created: Date.now(),
  };
}

// Mise maximale selon le niveau (et x10 dans le salon VIP)
export const maxBet = (data, vip) => (vip ? 10 : 1) * (data.level >= 8 ? 500 : data.level >= 5 ? 200 : data.level >= 3 ? 100 : 50);
