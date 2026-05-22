import { Player, PlayerColor } from '../types';

export const ADMIN_PIN = '1957';

export const COLORS: PlayerColor[] = [
  { bg: 'rgba(29,158,117,0.2)', fg: '#5DCAA5' },
  { bg: 'rgba(55,138,221,0.2)', fg: '#85B7EB' },
  { bg: 'rgba(186,117,23,0.2)', fg: '#FAC775' },
  { bg: 'rgba(83,74,183,0.2)', fg: '#7F77DD' },
  { bg: 'rgba(216,90,48,0.2)', fg: '#F0997B' },
  { bg: 'rgba(99,153,34,0.2)', fg: '#97C459' },
  { bg: 'rgba(212,83,126,0.2)', fg: '#ED93B1' },
  { bg: 'rgba(136,135,128,0.2)', fg: '#B4B2A9' },
  { bg: 'rgba(226,75,74,0.2)', fg: '#F09595' },
];

export const INITIAL_PLAYERS: { name: string; balance: number }[] = [
  { name: 'Aakash', balance: 60.14 },
  { name: 'Anand', balance: 95.77 },
  { name: 'Arun', balance: 50.00 },
  { name: 'Ashok', balance: 22.89 },
  { name: 'Bharath', balance: 66.99 },
  { name: 'Chaitanya', balance: 69.01 },
  { name: 'Eswar', balance: 80.04 },
  { name: 'Jagdeesh', balance: 56.34 },
  { name: 'Jatinder', balance: 40.91 },
  { name: 'Malli', balance: 98.90 },
  { name: 'Maruthi Dr', balance: 28.41 },
  { name: 'Nag', balance: 59.81 },
  { name: 'Navan', balance: 54.12 },
  { name: 'Raghu', balance: 39.35 },
  { name: 'Rakesh', balance: 28.67 },
  { name: 'Ram', balance: 82.89 },
  { name: 'Ravi', balance: 6.52 },
  { name: 'Sachin', balance: 37.11 },
  { name: 'Sai', balance: 31.77 },
  { name: 'Sandeep', balance: 27.10 },
  { name: 'Shailesh', balance: 40.62 },
  { name: 'Siva', balance: 128.37 },
  { name: 'Srinivas', balance: 58.33 },
  { name: 'Subash', balance: 30.28 },
  { name: 'SandeepParchuri', balance: 42.42 },
  { name: 'Vamsi', balance: 107.56 },
];

export function buildPlayers(balanceMap?: Record<string, number>): Player[] {
  return INITIAL_PLAYERS.map((p, i) => {
    const color = COLORS[i % COLORS.length];
    const initials = p.name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
    const balance = balanceMap ? (balanceMap[p.name] ?? p.balance) : p.balance;
    return { name: p.name, skill: null, balance, color, initials };
  });
}

export function makeInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function getPlayerColor(_name: string, index: number): PlayerColor {
  return COLORS[index % COLORS.length];
}

export function getWeekKey(): string {
  const now = new Date();
  // Use Saturday as the week anchor — each week key belongs to the Saturday of that session
  const day = now.getDay(); // 0=Sun, 6=Sat
  const daysUntilSat = (6 - day + 7) % 7;
  const thisSat = new Date(now);
  thisSat.setDate(now.getDate() + daysUntilSat);
  const yyyy = thisSat.getFullYear();
  const mm = String(thisSat.getMonth() + 1).padStart(2, '0');
  const dd = String(thisSat.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getNextWeekday(dayNum: number): Date {
  const today = new Date();
  const result = new Date(today);
  const diff = (dayNum - today.getDay() + 7) % 7;

  if (dayNum === 6) {
    // Saturday: show current Saturday; after 10 PM Saturday roll to next
    if (diff === 0) {
      if (today.getHours() >= 22) result.setDate(today.getDate() + 7);
    } else {
      result.setDate(today.getDate() + diff);
    }
  } else if (dayNum === 2) {
    // Tuesday: show this week's Tuesday until Saturday 6 PM, then next Tuesday.
    // Mirrors the logic in cutoff.ts getNextSessionDate.
    const dow = today.getDay();
    const hour = today.getHours();

    if (diff === 0) {
      // Today IS Tuesday — show today
    } else if (dow > 2 && dow < 6) {
      // Wed/Thu/Fri → go back to this week's Tuesday
      result.setDate(today.getDate() - (dow - 2));
    } else if (dow === 6 && hour < 18) {
      // Saturday before 6 PM → show this week's Tuesday (4 days back)
      result.setDate(today.getDate() - 4);
    } else {
      // Saturday after 6 PM, Sunday, Monday → show upcoming Tuesday
      result.setDate(today.getDate() + diff);
    }
  } else {
    result.setDate(today.getDate() + diff);
  }
  return result;
}

export function formatDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export type ThemeId = 'teal' | 'forest' | 'rose' | 'ember';

export interface ThemeConfig {
  id: ThemeId;
  label: string;
  emoji: string;
  bgGradient: string;
  cardBorder: string;
  accent: string;
  navBorder: string;
  swatchGradient: string;
  topColor: string;
  textPrimary: string;
  cardBg: string;
}

export const THEMES: ThemeConfig[] = [
  {
    id: 'teal',
    label: 'Teal',
    emoji: '🌊',
    bgGradient: 'linear-gradient(155deg, #040e10 0%, #082028 50%, #0a2a2a 100%)',
    cardBorder: 'rgba(0,229,255,0.13)',
    accent: '#00e5ff',
    navBorder: 'rgba(0,229,255,0.18)',

    swatchGradient: 'linear-gradient(135deg, #040e10 0%, #0a2a2a 100%)',
    topColor: '#040e10',
    textPrimary: '#f1f5f9', cardBg: 'rgba(15,23,42,0.45)',
    navBg: 'rgba(4,14,16,0.95)'
  },
  {
    id: 'forest',
    label: 'Forest',
    emoji: '🌿',
    bgGradient: 'linear-gradient(155deg, #060f0a 0%, #0c2218 50%, #102b1e 100%)',
    cardBorder: 'rgba(45,255,143,0.12)',
    accent: '#2dff8f',
    navBorder: 'rgba(45,255,143,0.15)',
 
    swatchGradient: 'linear-gradient(135deg, #060f0a 0%, #102b1e 100%)',
    topColor: '#060f0a',
    textPrimary: '#f1f5f9', cardBg: 'rgba(15,23,42,0.45)',
    navBg: 'rgba(6,15,10,0.95)'
  },
  {
    id: 'rose',
    label: 'Rose',
    emoji: '🌸',
    bgGradient: 'linear-gradient(155deg, #0e0810 0%, #2a0f22 50%, #1e0c28 100%)',
    cardBorder: 'rgba(255,106,170,0.13)',
    accent: '#ff6aaa',
    navBorder: 'rgba(255,106,170,0.18)',
    
    swatchGradient: 'linear-gradient(135deg, #0e0810 0%, #1e0c28 100%)',
    topColor: '#0e0810',
    textPrimary: '#f1f5f9', cardBg: 'rgba(15,23,42,0.45)',
    navBg: 'rgba(14,8,16,0.95)'
  },
  {
    id: 'ember',
    label: 'Ember',
    emoji: '🔥',
    bgGradient: 'linear-gradient(155deg, #100808 0%, #2a1010 50%, #301818 100%)',
    cardBorder: 'rgba(255,122,64,0.15)',
    accent: '#ff7a40',
    navBorder: 'rgba(255,122,64,0.18)',
    
    swatchGradient: 'linear-gradient(135deg, #100808 0%, #301818 100%)',
    topColor: '#100808',
    textPrimary: '#f1f5f9', cardBg: 'rgba(15,23,42,0.45)',
    navBg: 'rgba(16,8,8,0.95)',
  },

  {
    id: 'stone',
    label: 'Stone',
    emoji: '🪨',
    bgGradient: 'linear-gradient(145deg, #f0f0f0 0%, #e4e4e4 50%, #d8d8d8 100%)',
    cardBorder: 'rgba(0,0,0,0.1)',
    cardBg: 'rgba(255,255,255,0.7)',
    accent: '#111111',
    navBorder: 'rgba(0,0,0,0.08)',
    navBg: 'rgba(240,240,240,0.95)',
    swatchGradient: 'linear-gradient(135deg, #e4e4e4 0%, #d8d8d8 100%)',
    topColor: '#f0f0f0',
    textPrimary: '#111111',
  }
];

export function getSavedTheme(): ThemeId {
  const stored = localStorage.getItem('bb-theme') as ThemeId | null;
  return stored && THEMES.find(t => t.id === stored) ? stored : 'teal';
}

export function applyTheme(id: ThemeId) {
  const theme = THEMES.find(t => t.id === id) ?? THEMES[0];
  const root = document.documentElement;
  root.style.setProperty('--bg-gradient', theme.bgGradient);
  root.style.setProperty('--card-border', theme.cardBorder);
  root.style.setProperty('--accent', theme.accent);
  root.style.setProperty('--nav-border', theme.navBorder);
  root.style.setProperty('--text-primary', theme.textPrimary);
  root.style.setProperty('--card-bg', theme.cardBg);
  localStorage.setItem('bb-theme', id);
  root.style.setProperty('--top-color', theme.topColor);
  root.style.setProperty('--nav-bg', theme.navBg);
  // Fix iOS status bar white strip
  root.style.background = theme.topColor;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.topColor);
  document.body.classList.remove('theme-teal','theme-forest','theme-rose','theme-ember','theme-stone');
  document.body.classList.add(`theme-${id}`);  
}

export const QUOTES = [
  'Champions train, losers complain!',
  'Every session makes you better!',
  'Smash it like you mean it!',
  'Show up. Play hard. Repeat.',
  'The court is calling!',
  "Good players practice until they get it right. Great players can't get it wrong.",
  'Sweat now, shine later!',
  'One more rally, one more win!',
  'Badminton is life!',
  'Play like a champion today!',
];
