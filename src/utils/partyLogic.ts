import type { AvatarPaletteKey, GenderKey, Guest, PartyPhoto } from '../types/party.ts';

export type ThemePreference = 'system' | 'light' | 'dark';

export const GENDER_OPTIONS: Array<{ key: GenderKey; label: string; roomLabel: string }> = [
  { key: 'hombre', label: 'Hombre', roomLabel: 'Sala Hombres' },
  { key: 'mujer', label: 'Mujer', roomLabel: 'Sala Mujeres' },
];

export function resolveGuestGender(candidate: unknown): GenderKey {
  if (candidate === 'mujer') {
    return 'mujer';
  }
  return 'hombre';
}

export function getGenderLabel(gender: GenderKey): string {
  return gender === 'mujer' ? 'Mujer' : 'Hombre';
}

export function getGenderRoomLabel(gender: GenderKey): string {
  return gender === 'mujer' ? 'Sala Mujeres' : 'Sala Hombres';
}

export function resolveEffectiveTheme(
  preference: ThemePreference,
  systemIsDark: boolean,
): 'light' | 'dark' {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';
  return systemIsDark ? 'dark' : 'light';
}

export function getNextThemePreference(
  current: ThemePreference,
  systemIsDark: boolean,
): ThemePreference {
  if (current === 'system') {
    return systemIsDark ? 'light' : 'dark';
  }
  if ((current === 'dark' && !systemIsDark) || (current === 'light' && systemIsDark)) {
    return 'system';
  }
  return current === 'dark' ? 'light' : 'dark';
}

export const AVATAR_PALETTE_KEYS: AvatarPaletteKey[] = [
  'rose',
  'coral',
  'amber',
  'gold',
  'emerald',
  'teal',
  'cyan',
  'cobalt',
  'indigo',
  'plum',
  'fuchsia',
  'slate',
];

export function resolveAvatarColor(candidate: unknown, fallbackIndex = 0): AvatarPaletteKey {
  if (typeof candidate === 'string' && AVATAR_PALETTE_KEYS.includes(candidate as AvatarPaletteKey)) {
    return candidate as AvatarPaletteKey;
  }
  return AVATAR_PALETTE_KEYS[
    ((fallbackIndex % AVATAR_PALETTE_KEYS.length) + AVATAR_PALETTE_KEYS.length) %
      AVATAR_PALETTE_KEYS.length
  ];
}

/**
 * Computes points delta for the 10-second gender quiz.
 * Pressing STOP carries high reward when correct (+120..+160) and a deduction (-60) when wrong.
 * Normal timeout awards base (+80) when correct and 0 when wrong.
 */
export function calculateQuizStopDelta(
  basePoints: number,
  elapsedMs: number,
  durationMs: number,
  isCorrect: boolean,
  isStopPress = true,
): number {
  const safeBase = Math.max(40, Math.round(basePoints));
  if (isStopPress) {
    if (!isCorrect) {
      return -Math.round(safeBase * 0.5);
    }
    const clampedElapsed = Math.max(0, Math.min(elapsedMs, Math.max(1, durationMs)));
    const remainingRatio = durationMs > 0 ? 1 - clampedElapsed / durationMs : 0;
    const speedBonus = Math.round(safeBase * 0.35 * remainingRatio);
    return safeBase + speedBonus;
  }
  return isCorrect ? Math.round(safeBase * 0.65) : 0;
}

export function calculateTriviaPoints(
  basePoints: number,
  elapsedMs: number,
  durationMs: number,
  isCorrect: boolean,
): number {
  if (!isCorrect) {
    return 0;
  }
  const safeBase = Math.max(10, Math.round(basePoints));
  if (durationMs <= 0) {
    return safeBase;
  }
  const clampedElapsed = Math.max(0, Math.min(elapsedMs, durationMs));
  const remainingRatio = 1 - clampedElapsed / durationMs;
  const speedBonus = Math.round(safeBase * 0.5 * remainingRatio);
  return safeBase + speedBonus;
}

/**
 * Awards points in "Adivina qué Animal Soy" based on how few of the 10 questions were used.
 */
export function calculateAnimalPoints(questionsUsed: number, maxQuestions = 10): number {
  const clampedUsed = Math.max(0, Math.min(questionsUsed, maxQuestions));
  const remaining = maxQuestions - clampedUsed;
  return 60 + remaining * 8;
}

/**
 * Preguntados-style live duel scoring: first correct answer wins high points; wrong guesses get penalized.
 */
export function calculateDuelWinPoints(basePoints = 100, reactionMs = 3000): number {
  const safeBase = Math.max(50, Math.round(basePoints));
  const speedBonus = reactionMs <= 2500 ? 30 : reactionMs <= 5000 ? 15 : 0;
  return safeBase + speedBonus;
}

export const ANIMAL_FAIL_PENALTY = 40;
export const DUEL_WRONG_PENALTY = 25;
export const DUEL_MATCH_LENGTH = 15;

export function createShuffledSlotBag(rng: () => number = Math.random): number[] {
  const bag = [0, 1, 2, 3];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

export function shuffleQuestionOptions<
  T extends { options: [string, string, string, string]; correctIndex: number },
>(question: T, targetCorrectIndex?: number, rng: () => number = Math.random): T {
  const safeCorrect =
    question.correctIndex >= 0 && question.correctIndex < 4 ? question.correctIndex : 0;
  const correctText = question.options[safeCorrect];
  const wrongTexts = question.options.filter((_, idx) => idx !== safeCorrect);

  for (let i = wrongTexts.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [wrongTexts[i], wrongTexts[j]] = [wrongTexts[j], wrongTexts[i]];
  }

  const nextCorrectIndex =
    typeof targetCorrectIndex === 'number' && targetCorrectIndex >= 0 && targetCorrectIndex < 4
      ? targetCorrectIndex
      : Math.floor(rng() * 4);

  const nextOptions = ['', '', '', ''] as [string, string, string, string];
  let wrongCursor = 0;
  for (let slot = 0; slot < 4; slot++) {
    if (slot === nextCorrectIndex) {
      nextOptions[slot] = correctText;
    } else {
      nextOptions[slot] = wrongTexts[wrongCursor++];
    }
  }

  return {
    ...question,
    options: nextOptions,
    correctIndex: nextCorrectIndex,
  };
}

export function balanceQuestionBankOptions<
  T extends { options: [string, string, string, string]; correctIndex: number },
>(questions: T[], rng: () => number = Math.random): T[] {
  let bag: number[] = [];
  return questions.map((question) => {
    if (bag.length === 0) {
      bag = createShuffledSlotBag(rng);
    }
    const targetSlot = bag.pop()!;
    return shuffleQuestionOptions(question, targetSlot, rng);
  });
}

export function rankGuests(guests: Guest[]): Guest[] {
  return [...guests].sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const aActive =
      a.scoreBreakdown.trivia + a.scoreBreakdown.challenges + a.scoreBreakdown.icebreakers;
    const bActive =
      b.scoreBreakdown.trivia + b.scoreBreakdown.challenges + b.scoreBreakdown.icebreakers;
    if (bActive !== aActive) {
      return bActive - aActive;
    }
    return a.joinedAt - b.joinedAt;
  });
}

export function rankPhotos(photos: PartyPhoto[]): PartyPhoto[] {
  return [...photos].sort((a, b) => {
    if (b.votes !== a.votes) {
      return b.votes - a.votes;
    }
    return b.createdAt - a.createdAt;
  });
}

export function computeWheelSpinRotation(
  currentRotation: number,
  targetIndex: number,
  totalSegments: number,
  extraTurns = 5,
): number {
  if (totalSegments <= 0) {
    return currentRotation;
  }
  const normalizedIdx = ((targetIndex % totalSegments) + totalSegments) % totalSegments;
  const sliceDeg = 360 / totalSegments;
  const targetCenterDeg = (normalizedIdx + 0.5) * sliceDeg;
  const desiredMod = (360 - (targetCenterDeg % 360)) % 360;
  const currentMod = ((currentRotation % 360) + 360) % 360;
  let delta = desiredMod - currentMod;
  if (delta <= 0) {
    delta += 360;
  }
  return currentRotation + extraTurns * 360 + delta;
}

export function getSegmentIndexAtRotation(rotationDeg: number, totalSegments: number): number {
  if (totalSegments <= 0) {
    return 0;
  }
  const sliceDeg = 360 / totalSegments;
  const normalizedRot = ((rotationDeg % 360) + 360) % 360;
  const pointerAngleOnWheel = (360 - normalizedRot) % 360;
  return Math.floor(pointerAngleOnWheel / sliceDeg) % totalSegments;
}

export function calculateReactionPoints(rankIndex: number): number {
  if (rankIndex === 0) return 80;
  if (rankIndex === 1) return 50;
  if (rankIndex === 2) return 30;
  return 15;
}

export function formatRelativeTimeEs(timestamp: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 45) return 'Ahora mismo';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `Hace ${diffDays} d`;
}

export function validateGuestName(name: string): { valid: boolean; error?: string } {
  const trimmed = name.trim();
  if (trimmed.length < 2) {
    return { valid: false, error: 'Escribe al menos 2 caracteres para tu nombre.' };
  }
  if (trimmed.length > 28) {
    return { valid: false, error: 'El nombre no puede superar los 28 caracteres.' };
  }
  return { valid: true };
}

export function validateWishInput(
  authorName: string,
  message: string,
): { valid: boolean; error?: string } {
  if (authorName.trim().length < 2) {
    return { valid: false, error: 'Por favor indica tu nombre o únete primero.' };
  }
  if (message.trim().length < 4) {
    return { valid: false, error: 'Escribe un mensaje de al menos 4 caracteres.' };
  }
  if (message.trim().length > 320) {
    return { valid: false, error: 'El mensaje puede tener máximo 320 caracteres.' };
  }
  return { valid: true };
}

export function validatePhotoUpload(
  caption: string,
  imageUrl: string,
): { valid: boolean; error?: string } {
  if (!imageUrl || imageUrl.trim().length === 0) {
    return { valid: false, error: 'Selecciona o toma una foto primero.' };
  }
  if (caption.trim().length < 2) {
    return { valid: false, error: 'Agrega una breve descripción para tu foto.' };
  }
  return { valid: true };
}

export function validateMissionInput(
  title: string,
  description: string,
  points: number,
): { valid: boolean; error?: string } {
  if (title.trim().length < 3) {
    return { valid: false, error: 'El título de la misión debe tener al menos 3 caracteres.' };
  }
  if (description.trim().length < 6) {
    return { valid: false, error: 'Describe la misión con al menos 6 caracteres.' };
  }
  if (!Number.isFinite(points) || points < 10 || points > 300) {
    return { valid: false, error: 'Los puntos deben estar entre 10 y 300.' };
  }
  return { valid: true };
}

// --- Timba: Carreras de Caballos & Ruleta (1 en 10.000 millones) ---

export const HORSE_RACE_TARGET_TAPS = 35;
export const HORSE_RACE_WIN_POINTS = 120;
export const HORSE_RACE_RUNNER_UP_POINTS = 40;

export const HORSE_NAMES: string[] = [
  'Relámpago',
  'Centella',
  'Tornado',
  'Furia',
  'Cometa',
  'Rayo',
  'Pampero',
  'Ciclón',
  'Trueno',
  'Huracán',
  'Estrella',
  'Veloz',
];

export function computeHorseProgressPct(
  taps: number,
  targetTaps = HORSE_RACE_TARGET_TAPS,
): number {
  if (targetTaps <= 0) return 100;
  const clamped = Math.max(0, Math.min(taps, targetTaps));
  return Math.round((clamped / targetTaps) * 100);
}

/**
 * Authentic European 37-pocket Roulette wheel order (0 to 36).
 */
export const ROULETTE_WHEEL_NUMBERS: number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

export const ROULETTE_RED_SET = new Set<number>([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export function getRoulettePocketColor(num: number): 'green' | 'red' | 'black' {
  if (num === 0) return 'green';
  return ROULETTE_RED_SET.has(num) ? 'red' : 'black';
}

export const ROULETTE_MIRACLE_DENOMINATOR = 10_000_000_000;
export const ROULETTE_MAX_CHOSEN = 5;
export const ROULETTE_MIN_BET = 10;
export const ROULETTE_WIN_MULTIPLIER = 36;

export const ROULETTE_ADMIN_MAX_CHOSEN = 36;

export function sanitizeRouletteChosenNumbers(
  input: unknown,
  maxChosen: number = ROULETTE_MAX_CHOSEN,
): number[] {
  if (!Array.isArray(input)) return [];
  const cap = Math.max(1, Math.min(37, Math.floor(maxChosen)));
  const seen = new Set<number>();
  for (const val of input) {
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 36) {
      seen.add(val);
      if (seen.size >= cap) break;
    }
  }
  return Array.from(seen);
}

/**
 * Resolves a Roulette spin where landing on any player-chosen number has a 1-in-10,000,000,000 probability,
 * unless an authenticated Admin explicitly uses admin privileges over their selected numbers.
 */
export function resolveRouletteOutcome(
  chosenNumbers: number[],
  miracleRollZeroToTenBillionMinusOne: number,
  rng: () => number = Math.random,
  options?: { adminFavorChosen?: boolean; maxChosen?: number },
): { winningNumber: number; won: boolean } {
  const maxCap = options?.maxChosen ?? ROULETTE_MAX_CHOSEN;
  const uniqueChosen = sanitizeRouletteChosenNumbers(chosenNumbers, maxCap);
  const chosenSet = new Set(uniqueChosen);

  if (options?.adminFavorChosen && uniqueChosen.length > 0) {
    const pickIdx = Math.floor(rng() * uniqueChosen.length) % uniqueChosen.length;
    return {
      winningNumber: uniqueChosen[pickIdx],
      won: true,
    };
  }

  if (uniqueChosen.length > 0 && miracleRollZeroToTenBillionMinusOne === 0) {
    return {
      winningNumber: uniqueChosen[0],
      won: true,
    };
  }

  const unchosen = ROULETTE_WHEEL_NUMBERS.filter((n) => !chosenSet.has(n));
  const pool = unchosen.length > 0 ? unchosen : ROULETTE_WHEEL_NUMBERS;
  const idx = Math.floor(rng() * pool.length) % pool.length;
  return {
    winningNumber: pool[idx],
    won: false,
  };
}

/**
 * Safely deducts staked points from a guest across total score and breakdown buckets
 * without dropping any counter below zero.
 */
export function deductGuestStake(guest: Guest, stake: number): void {
  const toDeduct = Math.max(0, Math.min(guest.score, Math.round(stake)));
  if (toDeduct === 0) return;

  guest.score = Math.max(0, guest.score - toDeduct);
  let remaining = toDeduct;
  const keys: Array<keyof Guest['scoreBreakdown']> = [
    'challenges',
    'trivia',
    'icebreakers',
    'photos',
  ];
  for (const key of keys) {
    if (remaining <= 0) break;
    const avail = Math.max(0, guest.scoreBreakdown[key]);
    const take = Math.min(avail, remaining);
    guest.scoreBreakdown[key] = avail - take;
    remaining -= take;
  }
}
