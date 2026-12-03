import type { AvatarPaletteKey, Guest, PartyPhoto } from '../types/party.ts';

export type ThemePreference = 'system' | 'light' | 'dark';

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
  return AVATAR_PALETTE_KEYS[((fallbackIndex % AVATAR_PALETTE_KEYS.length) + AVATAR_PALETTE_KEYS.length) % AVATAR_PALETTE_KEYS.length];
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

export function rankGuests(guests: Guest[]): Guest[] {
  return [...guests].sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const aActive = a.scoreBreakdown.trivia + a.scoreBreakdown.challenges + a.scoreBreakdown.icebreakers;
    const bActive = b.scoreBreakdown.trivia + b.scoreBreakdown.challenges + b.scoreBreakdown.icebreakers;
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

/**
 * Computes the next cumulative rotation angle (in degrees) so that segment `targetIndex`
 * aligns directly under the top pointer (0 deg) after spinning clockwise.
 */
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
  // Segment i occupies [i * sliceDeg, (i + 1) * sliceDeg] clockwise from 12 o'clock.
  // Rotating the wheel clockwise by R moves point theta to (theta + R) mod 360.
  // To place the center of segment i at 0 deg: (i + 0.5) * sliceDeg + R ≡ 360 (mod 360).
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

