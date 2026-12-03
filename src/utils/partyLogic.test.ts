import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AVATAR_PALETTE_KEYS,
  calculateReactionPoints,
  calculateTriviaPoints,
  computeWheelSpinRotation,
  formatRelativeTimeEs,
  getNextThemePreference,
  getSegmentIndexAtRotation,
  rankGuests,
  rankPhotos,
  resolveAvatarColor,
  resolveEffectiveTheme,
  validateGuestName,
  validateMissionInput,
  validatePhotoUpload,
  validateWishInput,
} from './partyLogic.ts';
import {
  calculateScaledDimensions,
  estimateDataUrlBytes,
  formatBytesCompact,
  validateImageDataUrl,
} from './imageOptimizer.ts';
import type { Guest, PartyPhoto } from '../types/party.ts';

test('calculateTriviaPoints awards base + speed bonus for fast correct answers and 0 for wrong', () => {
  assert.equal(calculateTriviaPoints(100, 0, 20000, true), 150);
  assert.equal(calculateTriviaPoints(100, 10000, 20000, true), 125);
  assert.equal(calculateTriviaPoints(100, 20000, 20000, true), 100);
  assert.equal(calculateTriviaPoints(100, 1000, 20000, false), 0);
});

test('rankGuests sorts by score descending with deterministic tie-breakers', () => {
  const guests: Guest[] = [
    {
      id: 'g1',
      name: 'Ana',
      relation: 'Uni',
      avatarColor: 'rose',
      funFact: '',
      score: 150,
      scoreBreakdown: { trivia: 50, challenges: 50, icebreakers: 0, photos: 50 },
      joinedAt: 100,
      online: true,
    },
    {
      id: 'g2',
      name: 'Luis',
      relation: 'Trabajo',
      avatarColor: 'cobalt',
      funFact: '',
      score: 200,
      scoreBreakdown: { trivia: 100, challenges: 100, icebreakers: 0, photos: 0 },
      joinedAt: 200,
      online: true,
    },
    {
      id: 'g3',
      name: 'Marta',
      relation: 'Familia',
      avatarColor: 'amber',
      funFact: '',
      score: 150,
      scoreBreakdown: { trivia: 100, challenges: 50, icebreakers: 0, photos: 0 },
      joinedAt: 300,
      online: true,
    },
  ];
  const ranked = rankGuests(guests);
  assert.deepEqual(
    ranked.map((g) => g.id),
    ['g2', 'g3', 'g1'],
  );
});

test('rankPhotos orders by votes descending then newest', () => {
  const photos: PartyPhoto[] = [
    { id: 'p1', uploaderId: 'g1', uploaderName: 'Ana', caption: 'A', imageUrl: 'x', votes: 3, votedBy: [], createdAt: 100 },
    { id: 'p2', uploaderId: 'g2', uploaderName: 'Luis', caption: 'B', imageUrl: 'y', votes: 5, votedBy: [], createdAt: 50 },
    { id: 'p3', uploaderId: 'g3', uploaderName: 'Marta', caption: 'C', imageUrl: 'z', votes: 3, votedBy: [], createdAt: 200 },
  ];
  assert.deepEqual(
    rankPhotos(photos).map((p) => p.id),
    ['p2', 'p3', 'p1'],
  );
});

test('computeWheelSpinRotation always lands squarely on targetIndex', () => {
  const total = 8;
  let rot = 0;
  for (let target = 0; target < total; target++) {
    rot = computeWheelSpinRotation(rot, target, total, 4);
    const landed = getSegmentIndexAtRotation(rot, total);
    assert.equal(landed, target);
  }
});

test('calculateReactionPoints awards tiered podium points', () => {
  assert.equal(calculateReactionPoints(0), 80);
  assert.equal(calculateReactionPoints(1), 50);
  assert.equal(calculateReactionPoints(2), 30);
  assert.equal(calculateReactionPoints(3), 15);
});

test('formatRelativeTimeEs formats Spanish labels', () => {
  const now = 1_000_000;
  assert.equal(formatRelativeTimeEs(now - 10_000, now), 'Ahora mismo');
  assert.equal(formatRelativeTimeEs(now - 120_000, now), 'Hace 2 min');
  assert.equal(formatRelativeTimeEs(now - 7_200_000, now), 'Hace 2 h');
});

test('validation helpers reject empty/short inputs and accept valid ones', () => {
  assert.equal(validateGuestName(' ').valid, false);
  assert.equal(validateGuestName('Carlos').valid, true);
  assert.equal(validateWishInput('Carlos', 'Hi').valid, false);
  assert.equal(validateWishInput('Carlos', '¡Feliz cumpleaños Noelia!').valid, true);
  assert.equal(validatePhotoUpload('Brindis', '').valid, false);
  assert.equal(validatePhotoUpload('Brindis', '/img.jpg').valid, true);
  assert.equal(validateMissionInput('Ab', 'Descripción válida', 50).valid, false);
  assert.equal(validateMissionInput('Misión válida', 'Conoce a alguien nuevo en la fiesta', 50).valid, true);
  assert.equal(AVATAR_PALETTE_KEYS.length, 12);
  assert.equal(resolveAvatarColor('fuchsia', 0), 'fuchsia');
  assert.equal(resolveAvatarColor('invalid-color', 1), 'coral');
});

test('theme helpers follow system preference and toggle cleanly', () => {
  assert.equal(resolveEffectiveTheme('system', true), 'dark');
  assert.equal(resolveEffectiveTheme('system', false), 'light');
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveTheme('light', true), 'light');

  // Light OS: system (light) -> dark -> system (light)
  assert.equal(getNextThemePreference('system', false), 'dark');
  assert.equal(getNextThemePreference('dark', false), 'system');

  // Dark OS: system (dark) -> light -> system (dark)
  assert.equal(getNextThemePreference('system', true), 'light');
  assert.equal(getNextThemePreference('light', true), 'system');
});

test('image optimizer preserves aspect ratio and avoids upscaling small photos', () => {
  assert.deepEqual(calculateScaledDimensions(4000, 3000, 1440), { width: 1440, height: 1080 });
  assert.deepEqual(calculateScaledDimensions(2160, 3840, 1440), { width: 810, height: 1440 });
  assert.deepEqual(calculateScaledDimensions(800, 600, 1440), { width: 800, height: 600 });
});

test('image optimizer estimates decoded bytes and enforces MIME and size limits', () => {
  const sampleBase64 = Buffer.from('hello-noelia-party-photo').toString('base64');
  const webpUrl = `data:image/webp;base64,${sampleBase64}`;
  assert.equal(estimateDataUrlBytes(webpUrl), 24);
  assert.equal(formatBytesCompact(204_800), '200 KB');

  assert.equal(validateImageDataUrl(webpUrl).valid, true);
  assert.equal(validateImageDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=').valid, false);
  assert.equal(validateImageDataUrl('https://evil.example/photo.jpg').valid, false);
  assert.equal(validateImageDataUrl(webpUrl, 10).valid, false);
});

