export type ClashBossKind = 'math' | 'word';

export interface MathQuestion {
  catCount: number;
  monsterCount: number;
  operator: '+' | '-';
  answer: number;
  choices: number[];
}

export interface WordPuzzleDef {
  word: string;
  hint: string;
  decoyLetters: string[];
  accent: string;
  svg: string;
}

export interface WordTile {
  id: number;
  letter: string;
  used: boolean;
}

export interface WordChallenge {
  word: string;
  hint: string;
  accent: string;
  svg: string;
  tiles: WordTile[];
  /** Each slot stores the tile id placed there, or null if open. */
  slots: Array<number | null>;
}

export type ClashStatus = 'active' | 'won' | 'lost';

export interface ClashQteState {
  bossId: number;
  bossName: string;
  kind: ClashBossKind;
  duration: number;
  timeRemaining: number;
  status: ClashStatus;
  attempts: number;
  wrongCount: number;
  /** Tug-of-war visual meter: -1 (monster winning) to +1 (Mega Zord winning) */
  pushBalance: number;
  lastFeedback: string;
  lastFeedbackKind: 'neutral' | 'wrong' | 'win' | 'timeout';
  feedbackTimer: number;
  math: MathQuestion | null;
  word: WordChallenge | null;
}

export interface ClashActionResult {
  outcome: 'none' | 'placed' | 'removed' | 'wrong' | 'win' | 'timeout';
  bossDamage: number;
  zordDamage: number;
  message: string;
  destroysBoss?: boolean;
  breaksMegaZord?: boolean;
}

export interface ClashBossHitResolution {
  nextHp: number;
  actualDamage: number;
  shouldTriggerClash: boolean;
  justReachedThreshold: boolean;
}

export const CLASH_TRIGGER_HP = 10;
export const CLASH_DURATION_SEC = 60;
export const CLASH_WIN_BOSS_DAMAGE = 220;
export const CLASH_WRONG_ZORD_DAMAGE = 35;
export const CLASH_TIMEOUT_ZORD_DAMAGE = 145;

/**
 * Resolves a regular Mega Zord hit against a Giant Math/Word Monster.
 * Monsters take normal damage down to 10 HP, never dying before the 10-HP
 * Finisher Strength Lock timed event triggers.
 */
export function computeClashBossHit(
  currentHp: number,
  incomingDamage: number
): ClashBossHitResolution {
  const safeHp = Math.max(0, currentHp);
  const safeDmg = Math.max(0, incomingDamage);

  if (safeHp <= CLASH_TRIGGER_HP) {
    return {
      nextHp: safeHp,
      actualDamage: 0,
      shouldTriggerClash: true,
      justReachedThreshold: false,
    };
  }

  const rawNext = safeHp - safeDmg;
  if (rawNext <= CLASH_TRIGGER_HP) {
    return {
      nextHp: CLASH_TRIGGER_HP,
      actualDamage: safeHp - CLASH_TRIGGER_HP,
      shouldTriggerClash: true,
      justReachedThreshold: true,
    };
  }

  return {
    nextHp: rawNext,
    actualDamage: safeDmg,
    shouldTriggerClash: false,
    justReachedThreshold: false,
  };
}

/**
 * Contact/grapple Strength Lock timed event only triggers once the Giant Monster
 * has been weakened down to 10 HP (and is off cooldown).
 */
export function shouldTriggerClashOnContact(bossHp: number, lockCooldown: number): boolean {
  return bossHp <= CLASH_TRIGGER_HP && lockCooldown <= 0;
}

export function createCatHeadSvg(size = 44): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M12 26 L8 7 L26 16 Z" fill="#ff9f2e" stroke="#12141e" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M14 23 L12 12 L22 17 Z" fill="#ffb8c9"/>
    <path d="M52 26 L56 7 L38 16 Z" fill="#ff9f2e" stroke="#12141e" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M50 23 L52 12 L42 17 Z" fill="#ffb8c9"/>
    <ellipse cx="32" cy="36" rx="23" ry="20" fill="#ffb43b" stroke="#12141e" stroke-width="3.5"/>
    <path d="M25 18 L28 24 L32 17 L36 24 L39 18" fill="none" stroke="#d96b14" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="23" cy="35" rx="4.2" ry="4.8" fill="#12141e"/>
    <ellipse cx="41" cy="35" rx="4.2" ry="4.8" fill="#12141e"/>
    <circle cx="24.5" cy="33.5" r="1.6" fill="#ffffff"/>
    <circle cx="42.5" cy="33.5" r="1.6" fill="#ffffff"/>
    <polygon points="32,39 28.5,43 35.5,43" fill="#ff6b9d" stroke="#12141e" stroke-width="2" stroke-linejoin="round"/>
    <path d="M26 46 Q32 51 38 46" fill="none" stroke="#12141e" stroke-width="2.8" stroke-linecap="round"/>
    <line x1="7" y1="36" x2="17" y2="38" stroke="#12141e" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="7" y1="42" x2="17" y2="42" stroke="#12141e" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="57" y1="36" x2="47" y2="38" stroke="#12141e" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="57" y1="42" x2="47" y2="42" stroke="#12141e" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
}

export function createMonsterHeadSvg(size = 44): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M16 20 L8 6 L24 14 Z" fill="#a8ff3e" stroke="#12141e" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M48 20 L56 6 L40 14 Z" fill="#a8ff3e" stroke="#12141e" stroke-width="3.5" stroke-linejoin="round"/>
    <rect x="10" y="16" width="44" height="39" rx="14" fill="#7c3aed" stroke="#12141e" stroke-width="3.5"/>
    <rect x="16" y="23" width="32" height="14" rx="6" fill="#16122b" stroke="#12141e" stroke-width="2.5"/>
    <circle cx="25" cy="30" r="4.5" fill="#a8ff3e"/>
    <circle cx="39" cy="30" r="4.5" fill="#a8ff3e"/>
    <circle cx="25" cy="30" r="2" fill="#12141e"/>
    <circle cx="39" cy="30" r="2" fill="#12141e"/>
    <path d="M20 44 L25 48 L30 44 L34 48 L39 44 L44 48" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="32" cy="14" r="4" fill="#38e8ff" stroke="#12141e" stroke-width="2.5"/>
  </svg>`;
}

export const WORD_PUZZLES: WordPuzzleDef[] = [
  {
    word: 'CAT',
    hint: 'A furry friend that says meow',
    decoyLetters: ['B', 'O'],
    accent: '#ff9f2e',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#fff4d6"/>
      <path d="M26 50 L20 16 L48 34 Z" fill="#ff9f2e" stroke="#12141e" stroke-width="4" stroke-linejoin="round"/>
      <path d="M94 50 L100 16 L72 34 Z" fill="#ff9f2e" stroke="#12141e" stroke-width="4" stroke-linejoin="round"/>
      <path d="M30 45 L26 25 L43 36 Z" fill="#ffb8c9"/>
      <path d="M90 45 L94 25 L77 36 Z" fill="#ffb8c9"/>
      <ellipse cx="60" cy="68" rx="38" ry="34" fill="#ffb43b" stroke="#12141e" stroke-width="4.5"/>
      <circle cx="46" cy="64" r="6" fill="#12141e"/><circle cx="74" cy="64" r="6" fill="#12141e"/>
      <circle cx="48" cy="62" r="2.2" fill="#fff"/><circle cx="76" cy="62" r="2.2" fill="#fff"/>
      <polygon points="60,72 54,79 66,79" fill="#ff6b9d" stroke="#12141e" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M50 84 Q60 92 70 84" fill="none" stroke="#12141e" stroke-width="3.5" stroke-linecap="round"/>
      <line x1="12" y1="68" x2="32" y2="71" stroke="#12141e" stroke-width="3" stroke-linecap="round"/>
      <line x1="12" y1="78" x2="32" y2="77" stroke="#12141e" stroke-width="3" stroke-linecap="round"/>
      <line x1="108" y1="68" x2="88" y2="71" stroke="#12141e" stroke-width="3" stroke-linecap="round"/>
      <line x1="108" y1="78" x2="88" y2="77" stroke="#12141e" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
  },
  {
    word: 'DOG',
    hint: 'A happy puppy that barks',
    decoyLetters: ['P', 'A'],
    accent: '#c97b3e',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#e8f5ff"/>
      <ellipse cx="26" cy="58" rx="14" ry="26" transform="rotate(14 26 58)" fill="#8c4e24" stroke="#12141e" stroke-width="4"/>
      <ellipse cx="94" cy="58" rx="14" ry="26" transform="rotate(-14 94 58)" fill="#8c4e24" stroke="#12141e" stroke-width="4"/>
      <ellipse cx="60" cy="62" rx="34" ry="33" fill="#d68c4a" stroke="#12141e" stroke-width="4.5"/>
      <ellipse cx="60" cy="76" rx="19" ry="14" fill="#ffe6c7" stroke="#12141e" stroke-width="3"/>
      <circle cx="46" cy="54" r="5.5" fill="#12141e"/><circle cx="74" cy="54" r="5.5" fill="#12141e"/>
      <circle cx="48" cy="52" r="2" fill="#fff"/><circle cx="76" cy="52" r="2" fill="#fff"/>
      <ellipse cx="60" cy="70" rx="8" ry="6" fill="#12141e"/>
      <path d="M54 83 Q60 95 66 83" fill="#ff5f87" stroke="#12141e" stroke-width="2.5"/>
    </svg>`,
  },
  {
    word: 'SUN',
    hint: 'Bright and warm in the sky',
    decoyLetters: ['T', 'O'],
    accent: '#ffb703',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#74d4ff"/>
      <g stroke="#ff9f1c" stroke-width="7" stroke-linecap="round">
        <line x1="60" y1="12" x2="60" y2="24"/><line x1="60" y1="96" x2="60" y2="108"/>
        <line x1="12" y1="60" x2="24" y2="60"/><line x1="96" y1="60" x2="108" y2="60"/>
        <line x1="25" y1="25" x2="34" y2="34"/><line x1="86" y1="86" x2="95" y2="95"/>
        <line x1="95" y1="25" x2="86" y2="34"/><line x1="34" y1="86" x2="25" y2="95"/>
      </g>
      <circle cx="60" cy="60" r="28" fill="#ffe135" stroke="#12141e" stroke-width="4.5"/>
      <circle cx="50" cy="56" r="4.2" fill="#12141e"/><circle cx="70" cy="56" r="4.2" fill="#12141e"/>
      <path d="M48 68 Q60 79 72 68" fill="none" stroke="#12141e" stroke-width="3.8" stroke-linecap="round"/>
    </svg>`,
  },
  {
    word: 'CAR',
    hint: 'Zooms on four wheels',
    decoyLetters: ['M', 'E'],
    accent: '#ef233c',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#dff4ff"/>
      <rect x="0" y="88" width="120" height="32" fill="#4f5d75"/>
      <path d="M18 76 L26 48 Q30 40 42 40 L76 40 Q88 40 93 50 L102 76 Z" fill="#ff3b4e" stroke="#12141e" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M35 50 L56 50 L56 64 L29 64 Z" fill="#9eeeff" stroke="#12141e" stroke-width="3"/>
      <path d="M62 50 L82 50 L88 64 L62 64 Z" fill="#9eeeff" stroke="#12141e" stroke-width="3"/>
      <rect x="14" y="68" width="92" height="18" rx="7" fill="#ff3b4e" stroke="#12141e" stroke-width="4.5"/>
      <circle cx="34" cy="88" r="13" fill="#222638" stroke="#12141e" stroke-width="4"/>
      <circle cx="34" cy="88" r="5" fill="#d9e4f5"/>
      <circle cx="86" cy="88" r="13" fill="#222638" stroke="#12141e" stroke-width="4"/>
      <circle cx="86" cy="88" r="5" fill="#d9e4f5"/>
      <rect x="96" y="72" width="8" height="7" rx="2" fill="#ffe14d" stroke="#12141e" stroke-width="2"/>
    </svg>`,
  },
  {
    word: 'BUS',
    hint: 'Big yellow ride to school',
    decoyLetters: ['R', 'A'],
    accent: '#ffb703',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#e0f6ff"/>
      <rect x="0" y="90" width="120" height="30" fill="#4b556b"/>
      <rect x="12" y="34" width="96" height="52" rx="10" fill="#ffd22e" stroke="#12141e" stroke-width="4.5"/>
      <rect x="20" y="43" width="18" height="18" rx="3" fill="#8ce8ff" stroke="#12141e" stroke-width="3"/>
      <rect x="44" y="43" width="18" height="18" rx="3" fill="#8ce8ff" stroke="#12141e" stroke-width="3"/>
      <rect x="68" y="43" width="18" height="18" rx="3" fill="#8ce8ff" stroke="#12141e" stroke-width="3"/>
      <rect x="91" y="43" width="11" height="26" rx="2" fill="#8ce8ff" stroke="#12141e" stroke-width="3"/>
      <line x1="14" y1="68" x2="88" y2="68" stroke="#12141e" stroke-width="4"/>
      <circle cx="32" cy="88" r="12" fill="#1e2436" stroke="#12141e" stroke-width="4"/><circle cx="32" cy="88" r="4.5" fill="#fff"/>
      <circle cx="86" cy="88" r="12" fill="#1e2436" stroke="#12141e" stroke-width="4"/><circle cx="86" cy="88" r="4.5" fill="#fff"/>
    </svg>`,
  },
  {
    word: 'HAT',
    hint: 'You wear it on your head',
    decoyLetters: ['S', 'O'],
    accent: '#8338ec',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#f2e9ff"/>
      <ellipse cx="60" cy="82" rx="48" ry="14" fill="#7c3aed" stroke="#12141e" stroke-width="4.5"/>
      <path d="M30 80 L36 32 Q60 22 84 32 L90 80 Z" fill="#9b5de5" stroke="#12141e" stroke-width="4.5" stroke-linejoin="round"/>
      <rect x="31" y="64" width="58" height="12" fill="#ffd22e" stroke="#12141e" stroke-width="3.5"/>
      <polygon points="60,38 64,47 73,47 66,53 69,62 60,56 51,62 54,53 47,47 56,47" fill="#fff" stroke="#12141e" stroke-width="2"/>
    </svg>`,
  },
  {
    word: 'CUP',
    hint: 'Drink warm cocoa from it',
    decoyLetters: ['B', 'A'],
    accent: '#ff4d8d',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#ffeaf3"/>
      <path d="M84 52 Q104 52 104 68 Q104 84 84 84" fill="none" stroke="#ff4d8d" stroke-width="10" stroke-linecap="round"/>
      <path d="M84 52 Q104 52 104 68 Q104 84 84 84" fill="none" stroke="#12141e" stroke-width="4" stroke-linecap="round"/>
      <path d="M24 44 L86 44 L80 94 Q78 102 55 102 Q32 102 30 94 Z" fill="#ff4d8d" stroke="#12141e" stroke-width="4.5" stroke-linejoin="round"/>
      <ellipse cx="55" cy="44" rx="31" ry="8" fill="#ff8fb8" stroke="#12141e" stroke-width="4"/>
      <path d="M44 28 Q40 20 46 14" fill="none" stroke="#a0aec0" stroke-width="4" stroke-linecap="round"/>
      <path d="M62 26 Q58 18 64 12" fill="none" stroke="#a0aec0" stroke-width="4" stroke-linecap="round"/>
    </svg>`,
  },
  {
    word: 'STAR',
    hint: 'Twinkles high in the night sky',
    decoyLetters: ['P'],
    accent: '#ffd22e',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#1d2452"/>
      <circle cx="22" cy="24" r="3" fill="#fff"/><circle cx="96" cy="28" r="3.5" fill="#fff"/><circle cx="98" cy="92" r="2.5" fill="#fff"/>
      <polygon points="60,14 73,43 105,46 80,68 88,99 60,82 32,99 40,68 15,46 47,43" fill="#ffd93b" stroke="#12141e" stroke-width="4.5" stroke-linejoin="round"/>
      <circle cx="51" cy="58" r="4" fill="#12141e"/><circle cx="69" cy="58" r="4" fill="#12141e"/>
      <path d="M51 69 Q60 77 69 69" fill="none" stroke="#12141e" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    word: 'FISH',
    hint: 'Swims in the blue ocean',
    decoyLetters: ['B'],
    accent: '#00b4d8',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#ccf4ff"/>
      <polygon points="84,60 108,36 108,84" fill="#ff7b00" stroke="#12141e" stroke-width="4.5" stroke-linejoin="round"/>
      <ellipse cx="56" cy="60" rx="36" ry="26" fill="#ff9f1c" stroke="#12141e" stroke-width="4.5"/>
      <path d="M48 36 Q58 60 48 84" fill="none" stroke="#ffffff" stroke-width="8"/>
      <path d="M66 40 Q74 60 66 80" fill="none" stroke="#ffffff" stroke-width="6"/>
      <circle cx="34" cy="54" r="6" fill="#fff" stroke="#12141e" stroke-width="3"/>
      <circle cx="33" cy="54" r="2.8" fill="#12141e"/>
      <circle cx="16" cy="36" r="5" fill="#fff" stroke="#00b4d8" stroke-width="2.5"/>
      <circle cx="24" cy="24" r="3.5" fill="#fff" stroke="#00b4d8" stroke-width="2.5"/>
    </svg>`,
  },
  {
    word: 'TREE',
    hint: 'Tall with green leaves',
    decoyLetters: ['A'],
    accent: '#2ec46a',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#dcf7ff"/>
      <rect x="0" y="96" width="120" height="24" fill="#6ee07b"/>
      <rect x="50" y="64" width="20" height="38" rx="4" fill="#8b5a2b" stroke="#12141e" stroke-width="4.5"/>
      <circle cx="60" cy="42" r="26" fill="#2ec46a" stroke="#12141e" stroke-width="4.5"/>
      <circle cx="38" cy="54" r="20" fill="#2ec46a" stroke="#12141e" stroke-width="4.5"/>
      <circle cx="82" cy="54" r="20" fill="#2ec46a" stroke="#12141e" stroke-width="4.5"/>
      <circle cx="48" cy="48" r="5" fill="#ff4255" stroke="#12141e" stroke-width="2"/>
      <circle cx="72" cy="44" r="5" fill="#ff4255" stroke="#12141e" stroke-width="2"/>
      <circle cx="62" cy="60" r="5" fill="#ff4255" stroke="#12141e" stroke-width="2"/>
    </svg>`,
  },
  {
    word: 'MOON',
    hint: 'Glows in the dark night sky',
    decoyLetters: ['S'],
    accent: '#f7d154',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#171f4a"/>
      <circle cx="24" cy="28" r="3" fill="#fff7b2"/><circle cx="94" cy="30" r="4" fill="#fff7b2"/><circle cx="86" cy="94" r="3" fill="#fff7b2"/>
      <path d="M76 22 A38 38 0 1 0 92 86 A29 29 0 1 1 76 22 Z" fill="#ffe66d" stroke="#12141e" stroke-width="4.5" stroke-linejoin="round"/>
      <circle cx="46" cy="54" r="4" fill="#12141e"/>
      <path d="M44 68 Q54 74 62 66" fill="none" stroke="#12141e" stroke-width="3.2" stroke-linecap="round"/>
    </svg>`,
  },
  {
    word: 'BOAT',
    hint: 'Sails across the water',
    decoyLetters: ['C'],
    accent: '#2898ff',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#d9f3ff"/>
      <rect x="0" y="84" width="120" height="36" fill="#2898ff"/>
      <line x1="58" y1="22" x2="58" y2="74" stroke="#12141e" stroke-width="5" stroke-linecap="round"/>
      <polygon points="58,24 94,64 58,64" fill="#ff4d6d" stroke="#12141e" stroke-width="4" stroke-linejoin="round"/>
      <polygon points="54,32 28,64 54,64" fill="#ffffff" stroke="#12141e" stroke-width="4" stroke-linejoin="round"/>
      <path d="M18 72 L102 72 L90 94 L30 94 Z" fill="#f7b801" stroke="#12141e" stroke-width="4.5" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    word: 'CAKE',
    hint: 'Sweet birthday treat with a candle',
    decoyLetters: ['P'],
    accent: '#ff6ba9',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#fff0f6"/>
      <rect x="56" y="24" width="8" height="22" rx="2" fill="#38bdf8" stroke="#12141e" stroke-width="3"/>
      <path d="M60 11 Q67 20 60 26 Q53 20 60 11 Z" fill="#ffbe0b" stroke="#12141e" stroke-width="2.5"/>
      <rect x="22" y="46" width="76" height="52" rx="10" fill="#ffb703" stroke="#12141e" stroke-width="4.5"/>
      <path d="M22 56 Q34 70 46 56 Q58 70 70 56 Q82 70 98 56 L98 46 L22 46 Z" fill="#ff6ba9" stroke="#12141e" stroke-width="4"/>
      <circle cx="40" cy="80" r="4" fill="#ff4d6d"/><circle cx="60" cy="80" r="4" fill="#38bdf8"/><circle cx="80" cy="80" r="4" fill="#2ec46a"/>
    </svg>`,
  },
  {
    word: 'FROG',
    hint: 'Green jumper that says ribbit',
    decoyLetters: ['T'],
    accent: '#28c76f',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#e6ffef"/>
      <circle cx="38" cy="38" r="16" fill="#38d96c" stroke="#12141e" stroke-width="4.5"/>
      <circle cx="82" cy="38" r="16" fill="#38d96c" stroke="#12141e" stroke-width="4.5"/>
      <ellipse cx="60" cy="70" rx="40" ry="30" fill="#38d96c" stroke="#12141e" stroke-width="4.5"/>
      <ellipse cx="60" cy="82" rx="26" ry="14" fill="#b7f7c8"/>
      <circle cx="38" cy="38" r="8" fill="#fff" stroke="#12141e" stroke-width="3"/><circle cx="38" cy="38" r="4" fill="#12141e"/>
      <circle cx="82" cy="38" r="8" fill="#fff" stroke="#12141e" stroke-width="3"/><circle cx="82" cy="38" r="4" fill="#12141e"/>
      <path d="M36 68 Q60 84 84 68" fill="none" stroke="#12141e" stroke-width="4" stroke-linecap="round"/>
    </svg>`,
  },
  {
    word: 'DUCK',
    hint: 'Yellow swimmer that says quack',
    decoyLetters: ['M'],
    accent: '#ffd22e',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#d4f4ff"/>
      <ellipse cx="62" cy="78" rx="34" ry="22" fill="#ffe135" stroke="#12141e" stroke-width="4.5"/>
      <circle cx="46" cy="46" r="22" fill="#ffe135" stroke="#12141e" stroke-width="4.5"/>
      <ellipse cx="22" cy="50" rx="13" ry="7" fill="#ff7b00" stroke="#12141e" stroke-width="4"/>
      <circle cx="40" cy="41" r="4.5" fill="#12141e"/><circle cx="41.5" cy="39.5" r="1.5" fill="#fff"/>
      <path d="M52 74 Q70 68 84 80 Q68 88 52 74 Z" fill="#f7c600" stroke="#12141e" stroke-width="3.5"/>
    </svg>`,
  },
  {
    word: 'BALL',
    hint: 'Bounce and kick it to play',
    decoyLetters: ['R'],
    accent: '#ff4255',
    svg: `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="18" fill="#f0f7ff"/>
      <circle cx="60" cy="60" r="40" fill="#ffffff" stroke="#12141e" stroke-width="4.5"/>
      <path d="M60 20 A40 40 0 0 1 98 48 L60 60 Z" fill="#ff4255" stroke="#12141e" stroke-width="3.5"/>
      <path d="M60 100 A40 40 0 0 1 22 72 L60 60 Z" fill="#2898ff" stroke="#12141e" stroke-width="3.5"/>
      <path d="M60 20 A40 40 0 0 0 22 72 L60 60 Z" fill="#ffd22e" stroke="#12141e" stroke-width="3.5"/>
      <circle cx="60" cy="60" r="11" fill="#ffffff" stroke="#12141e" stroke-width="4"/>
    </svg>`,
  },
];

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function generateMathQuestion(rng: () => number = Math.random): MathQuestion {
  const isAdd = rng() < 0.58;
  let catCount: number;
  let monsterCount: number;
  let answer: number;
  const operator: '+' | '-' = isAdd ? '+' : '-';

  if (isAdd) {
    catCount = 1 + Math.floor(rng() * 6); // 1..6
    monsterCount = 1 + Math.floor(rng() * 6); // 1..6
    answer = catCount + monsterCount;
  } else {
    catCount = 3 + Math.floor(rng() * 6); // 3..8
    monsterCount = 1 + Math.floor(rng() * (catCount - 1)); // 1..catCount-1
    answer = catCount - monsterCount; // >= 1
  }

  const choiceSet = new Set<number>([answer]);
  const offsets = [-3, -2, -1, 1, 2, 3, 4];
  shuffleInPlace(offsets, rng);
  for (const off of offsets) {
    if (choiceSet.size >= 4) break;
    const candidate = answer + off;
    if (candidate >= 1 && candidate <= 15) {
      choiceSet.add(candidate);
    }
  }
  let fallback = 1;
  while (choiceSet.size < 4) {
    if (!choiceSet.has(fallback)) choiceSet.add(fallback);
    fallback++;
  }

  const choices = shuffleInPlace(Array.from(choiceSet), rng);
  return {
    catCount,
    monsterCount,
    operator,
    answer,
    choices,
  };
}

export function generateWordChallenge(
  rng: () => number = Math.random,
  excludeWord?: string
): WordChallenge {
  const pool = excludeWord
    ? WORD_PUZZLES.filter((p) => p.word !== excludeWord)
    : WORD_PUZZLES;
  const def = pool[Math.floor(rng() * pool.length)] ?? WORD_PUZZLES[0];

  const letters = [...def.word.split(''), ...def.decoyLetters.slice(0, 1)];
  let shuffled = shuffleInPlace([...letters], rng);
  // Ensure tiles do not trivially appear in the exact answer order at the start
  let guard = 0;
  while (shuffled.slice(0, def.word.length).join('') === def.word && guard < 8) {
    shuffled = shuffleInPlace([...letters], rng);
    guard++;
  }

  const tiles: WordTile[] = shuffled.map((letter, idx) => ({
    id: idx,
    letter,
    used: false,
  }));

  return {
    word: def.word,
    hint: def.hint,
    accent: def.accent,
    svg: def.svg,
    tiles,
    slots: new Array<number | null>(def.word.length).fill(null),
  };
}

export function createClashQteState(
  kind: ClashBossKind,
  bossId: number,
  bossName: string,
  rng: () => number = Math.random,
  excludeWord?: string
): ClashQteState {
  return {
    bossId,
    bossName,
    kind,
    duration: CLASH_DURATION_SEC,
    timeRemaining: CLASH_DURATION_SEC,
    status: 'active',
    attempts: 0,
    wrongCount: 0,
    pushBalance: 0,
    lastFeedback:
      kind === 'math'
        ? 'SOLVE THE MATH TO OVERPOWER THE MONSTER!'
        : 'CLICK LETTERS TO SPELL THE PICTURE!',
    lastFeedbackKind: 'neutral',
    feedbackTimer: 0,
    math: kind === 'math' ? generateMathQuestion(rng) : null,
    word: kind === 'word' ? generateWordChallenge(rng, excludeWord) : null,
  };
}

export function answerMathClash(state: ClashQteState, choice: number): ClashActionResult {
  if (state.status !== 'active' || state.kind !== 'math' || !state.math) {
    return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
  }

  state.attempts += 1;
  if (choice === state.math.answer) {
    state.status = 'won';
    state.pushBalance = 1;
    state.lastFeedback = `GREAT JOB! ${state.math.catCount} ${state.math.operator} ${state.math.monsterCount} = ${state.math.answer}! MONSTER DESTROYED!`;
    state.lastFeedbackKind = 'win';
    state.feedbackTimer = 1.6;
    return {
      outcome: 'win',
      bossDamage: CLASH_WIN_BOSS_DAMAGE,
      zordDamage: 0,
      message: state.lastFeedback,
      destroysBoss: true,
    };
  }

  state.wrongCount += 1;
  state.pushBalance = Math.max(-0.85, state.pushBalance - 0.35);
  state.lastFeedback = `NOT ${choice}! MEGA ZORD TOOK -${CLASH_WRONG_ZORD_DAMAGE} HP — TRY AGAIN!`;
  state.lastFeedbackKind = 'wrong';
  state.feedbackTimer = 1.4;
  return {
    outcome: 'wrong',
    bossDamage: 0,
    zordDamage: CLASH_WRONG_ZORD_DAMAGE,
    message: state.lastFeedback,
  };
}

export function pickWordTile(state: ClashQteState, tileId: number): ClashActionResult {
  if (state.status !== 'active' || state.kind !== 'word' || !state.word) {
    return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
  }

  const tile = state.word.tiles.find((t) => t.id === tileId);
  if (!tile || tile.used) {
    return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
  }

  const openIdx = state.word.slots.findIndex((s) => s === null);
  if (openIdx === -1) {
    return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
  }

  tile.used = true;
  state.word.slots[openIdx] = tile.id;

  // Check if all slots are now filled
  const allFilled = state.word.slots.every((s) => s !== null);
  if (!allFilled) {
    state.pushBalance = Math.min(0.45, state.pushBalance + 0.12);
    return { outcome: 'placed', bossDamage: 0, zordDamage: 0, message: '' };
  }

  const spelled = state.word.slots
    .map((id) => state.word!.tiles.find((t) => t.id === id)?.letter ?? '')
    .join('');

  state.attempts += 1;
  if (spelled === state.word.word) {
    state.status = 'won';
    state.pushBalance = 1;
    state.lastFeedback = `AWESOME! YOU SPELLED "${state.word.word}"! MONSTER DESTROYED!`;
    state.lastFeedbackKind = 'win';
    state.feedbackTimer = 1.6;
    return {
      outcome: 'win',
      bossDamage: CLASH_WIN_BOSS_DAMAGE,
      zordDamage: 0,
      message: state.lastFeedback,
      destroysBoss: true,
    };
  }

  // Wrong spelling -> Mega Zord takes damage, clear slots, keep going until timer ends!
  state.wrongCount += 1;
  state.pushBalance = Math.max(-0.85, state.pushBalance - 0.35);
  state.lastFeedback = `"${spelled}" IS NOT RIGHT! MEGA ZORD TOOK -${CLASH_WRONG_ZORD_DAMAGE} HP — TRY AGAIN!`;
  state.lastFeedbackKind = 'wrong';
  state.feedbackTimer = 1.5;

  // Release tiles back to the bank for immediate retry
  for (const t of state.word.tiles) t.used = false;
  state.word.slots.fill(null);

  return {
    outcome: 'wrong',
    bossDamage: 0,
    zordDamage: CLASH_WRONG_ZORD_DAMAGE,
    message: state.lastFeedback,
  };
}

export function removeWordSlot(state: ClashQteState, slotIndex: number): ClashActionResult {
  if (state.status !== 'active' || state.kind !== 'word' || !state.word) {
    return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
  }
  if (slotIndex < 0 || slotIndex >= state.word.slots.length) {
    return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
  }
  const tileId = state.word.slots[slotIndex];
  if (tileId === null) {
    return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
  }
  const tile = state.word.tiles.find((t) => t.id === tileId);
  if (tile) tile.used = false;
  state.word.slots[slotIndex] = null;
  return { outcome: 'removed', bossDamage: 0, zordDamage: 0, message: '' };
}

export function clearWordSlots(state: ClashQteState): void {
  if (state.status !== 'active' || state.kind !== 'word' || !state.word) return;
  for (const t of state.word.tiles) t.used = false;
  state.word.slots.fill(null);
}

export function pickWordLetterByChar(state: ClashQteState, char: string): ClashActionResult {
  if (state.status !== 'active' || state.kind !== 'word' || !state.word) {
    return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
  }
  const upper = char.toUpperCase();
  const tile = state.word.tiles.find((t) => !t.used && t.letter === upper);
  if (!tile) return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
  return pickWordTile(state, tile.id);
}

export function backspaceWordSlot(state: ClashQteState): ClashActionResult {
  if (state.status !== 'active' || state.kind !== 'word' || !state.word) {
    return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
  }
  for (let i = state.word.slots.length - 1; i >= 0; i--) {
    if (state.word.slots[i] !== null) {
      return removeWordSlot(state, i);
    }
  }
  return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
}

export function tickClashQte(state: ClashQteState, dt: number): ClashActionResult {
  if (state.feedbackTimer > 0) {
    state.feedbackTimer = Math.max(0, state.feedbackTimer - dt);
  }
  if (state.status !== 'active') {
    return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
  }

  state.timeRemaining = Math.max(0, state.timeRemaining - dt);
  // Subtle tug-of-war drift toward center while struggling
  state.pushBalance *= Math.max(0, 1 - dt * 0.6);

  if (state.timeRemaining <= 0) {
    state.status = 'lost';
    state.pushBalance = -1;
    state.lastFeedback = `TIME UP! ${state.bossName} BLASTED MEGA ZORD APART (-${CLASH_TIMEOUT_ZORD_DAMAGE} HP)!`;
    state.lastFeedbackKind = 'timeout';
    state.feedbackTimer = 2.0;
    return {
      outcome: 'timeout',
      bossDamage: 0,
      zordDamage: CLASH_TIMEOUT_ZORD_DAMAGE,
      message: state.lastFeedback,
      breaksMegaZord: true,
    };
  }

  return { outcome: 'none', bossDamage: 0, zordDamage: 0, message: '' };
}
