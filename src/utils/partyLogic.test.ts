import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMAL_FAIL_PENALTY,
  AVATAR_PALETTE_KEYS,
  DUEL_MATCH_LENGTH,
  DUEL_WRONG_PENALTY,
  GENDER_OPTIONS,
  HORSE_RACE_TARGET_TAPS,
  ROULETTE_ADMIN_MAX_CHOSEN,
  ROULETTE_MIRACLE_DENOMINATOR,
  ROULETTE_WHEEL_NUMBERS,
  balanceQuestionBankOptions,
  calculateAnimalPoints,
  calculateDuelWinPoints,
  calculateQuizStopDelta,
  calculateReactionPoints,
  calculateTriviaPoints,
  computeHorseProgressPct,
  computeWheelSpinRotation,
  deductGuestStake,
  formatRelativeTimeEs,
  getGenderLabel,
  getGenderRoomLabel,
  getNextThemePreference,
  getRoulettePocketColor,
  getSegmentIndexAtRotation,
  rankGuests,
  rankPhotos,
  resolveAvatarColor,
  resolveEffectiveTheme,
  resolveGuestGender,
  resolveRouletteOutcome,
  sanitizeRouletteChosenNumbers,
  shuffleQuestionOptions,
  validateGuestName,
  validateMissionInput,
  validatePhotoUpload,
  validateWishInput,
} from './partyLogic.ts';
import {
  DEFAULT_DUEL_QUESTIONS,
  DEFAULT_QUIZ_QUESTIONS,
  createInitialPartyState,
  migratePartyState,
} from '../data/partySeed.ts';
import {
  calculateScaledDimensions,
  estimateDataUrlBytes,
  formatBytesCompact,
  validateImageDataUrl,
} from './imageOptimizer.ts';
import type { Guest, PartyPhoto } from '../types/party.ts';

test('gender helpers only expose hombre and mujer options', () => {
  assert.deepEqual(
    GENDER_OPTIONS.map((o) => o.key),
    ['hombre', 'mujer'],
  );
  assert.equal(resolveGuestGender('hombre'), 'hombre');
  assert.equal(resolveGuestGender('mujer'), 'mujer');
  assert.equal(resolveGuestGender('wewencha'), 'hombre');
  assert.equal(resolveGuestGender('otro'), 'hombre');

  assert.equal(getGenderLabel('hombre'), 'Hombre');
  assert.equal(getGenderLabel('mujer'), 'Mujer');
  assert.equal(getGenderRoomLabel('hombre'), 'Sala Hombres');
  assert.equal(getGenderRoomLabel('mujer'), 'Sala Mujeres');
});

test('calculateQuizStopDelta rewards fast STOP when correct and deducts when wrong', () => {
  assert.equal(calculateQuizStopDelta(120, 0, 10000, true, true), 162);
  assert.equal(calculateQuizStopDelta(120, 5000, 10000, true, true), 141);
  assert.equal(calculateQuizStopDelta(120, 2000, 10000, false, true), -60);
  assert.equal(calculateQuizStopDelta(120, 10000, 10000, true, false), 78);
  assert.equal(calculateQuizStopDelta(120, 10000, 10000, false, false), 0);
});

test('calculateAnimalPoints scales by remaining questions out of 10 and fail penalty is 40', () => {
  assert.equal(calculateAnimalPoints(0, 10), 140);
  assert.equal(calculateAnimalPoints(5, 10), 100);
  assert.equal(calculateAnimalPoints(10, 10), 60);
  assert.equal(ANIMAL_FAIL_PENALTY, 40);
});

test('calculateDuelWinPoints awards base + speed bonus and flash match length is 15', () => {
  assert.equal(calculateDuelWinPoints(100, 1200), 130);
  assert.equal(calculateDuelWinPoints(100, 3500), 115);
  assert.equal(calculateDuelWinPoints(100, 7500), 100);
  assert.equal(DUEL_WRONG_PENALTY, 25);
  assert.equal(DUEL_MATCH_LENGTH, 15);
});

test('migratePartyState upgrades legacy guest records and expands banks cleanly', () => {
  const migrated = migratePartyState({
    guests: [
      {
        id: 'g-old',
        name: 'Santi M',
        gender: 'wewencha' as unknown as Guest['gender'],
        relation: 'Me da wewencha',
        avatarColor: 'rose',
        funFact: '',
        score: 50,
        scoreBreakdown: { trivia: 50, challenges: 0, icebreakers: 0, photos: 0 },
        joinedAt: 1,
        online: true,
      },
    ],
  });
  assert.equal(migrated.guests[0].gender, 'hombre');
  assert.equal(migrated.genderQuizzes.hombre.durationSec, 10);
  assert.equal(migrated.preguntadosDuel.totalQuestions, 15);
  assert.ok(migrated.animalCards.length >= 16);
  assert.equal(migrated.duelQuestions.length, 240);
  assert.ok(
    migrated.genderQuizzes.hombre.questionIds.every((id) =>
      migrated.questions.some((q) => q.id === id && q.targetGender === 'hombre'),
    ),
  );
  assert.ok(
    migrated.genderQuizzes.mujer.questionIds.every((id) =>
      migrated.questions.some((q) => q.id === id && q.targetGender === 'mujer'),
    ),
  );
});

test('duel bank has exactly 40 verified unique questions per category (240 total) and quiz bank has 10+10 cross-gender questions', () => {
  const categories = ['Canciones', 'Historia', 'Cultura General', 'Cine y Series', 'Ciencia', 'Deportes'] as const;
  assert.equal(DEFAULT_DUEL_QUESTIONS.length, 240);
  const seenPrompts = new Set<string>();

  for (const cat of categories) {
    const inCat = DEFAULT_DUEL_QUESTIONS.filter((q) => q.category === cat);
    assert.equal(inCat.length, 40, `Expected 40 questions in ${cat}, got ${inCat.length}`);
  }

  for (const dq of DEFAULT_DUEL_QUESTIONS) {
    assert.ok(dq.question.trim().length >= 10, `Short question: ${dq.id}`);
    assert.ok(dq.correctIndex >= 0 && dq.correctIndex <= 3, `Invalid correctIndex: ${dq.id}`);
    assert.equal(dq.options.length, 4, `Expected 4 options on ${dq.id}`);
    const uniqueOpts = new Set(dq.options.map((o) => o.trim().toLowerCase()));
    assert.equal(uniqueOpts.size, 4, `Duplicate or empty option on ${dq.id}`);
    const normalizedQ = dq.question.trim().toLowerCase();
    assert.equal(seenPrompts.has(normalizedQ), false, `Duplicate duel prompt: ${dq.id}`);
    seenPrompts.add(normalizedQ);
  }

  const maleQs = DEFAULT_QUIZ_QUESTIONS.filter((q) => q.targetGender === 'hombre');
  const femaleQs = DEFAULT_QUIZ_QUESTIONS.filter((q) => q.targetGender === 'mujer');
  assert.equal(maleQs.length, 10);
  assert.equal(femaleQs.length, 10);
  for (const q of DEFAULT_QUIZ_QUESTIONS) {
    assert.equal(q.options.length, 4);
    assert.ok(q.correctIndex >= 0 && q.correctIndex <= 3);
    assert.equal(new Set(q.options.map((o) => o.trim().toLowerCase())).size, 4);
  }
});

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
      gender: 'mujer',
      relation: 'Mujer',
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
      gender: 'hombre',
      relation: 'Hombre',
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
      gender: 'mujer',
      relation: 'Mujer',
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

  assert.equal(getNextThemePreference('system', false), 'dark');
  assert.equal(getNextThemePreference('dark', false), 'system');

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

test('shuffleQuestionOptions preserves correct answer text and respects target slot', () => {
  const sample = DEFAULT_QUIZ_QUESTIONS[0];
  const expectedCorrectText = sample.options[sample.correctIndex];
  for (let slot = 0; slot < 4; slot++) {
    const shuffled = shuffleQuestionOptions(sample, slot);
    assert.equal(shuffled.options.length, 4);
    assert.equal(shuffled.correctIndex, slot);
    assert.equal(shuffled.options[shuffled.correctIndex], expectedCorrectText);
    assert.deepEqual([...shuffled.options].sort(), [...sample.options].sort());
  }
});

test('balanceQuestionBankOptions and initial seed distribute A/B/C/D equally', () => {
  const balancedDuels = balanceQuestionBankOptions(DEFAULT_DUEL_QUESTIONS);
  const duelCounts = [0, 0, 0, 0];
  balancedDuels.forEach((q, idx) => {
    duelCounts[q.correctIndex] += 1;
    assert.equal(
      q.options[q.correctIndex],
      DEFAULT_DUEL_QUESTIONS[idx].options[DEFAULT_DUEL_QUESTIONS[idx].correctIndex],
    );
  });
  assert.deepEqual(duelCounts, [60, 60, 60, 60]);

  const initial = createInitialPartyState();
  const maleCounts = [0, 0, 0, 0];
  const femaleCounts = [0, 0, 0, 0];
  for (const q of initial.questions) {
    if (q.targetGender === 'hombre') maleCounts[q.correctIndex] += 1;
    if (q.targetGender === 'mujer') femaleCounts[q.correctIndex] += 1;
  }
  assert.ok(Math.max(...maleCounts) - Math.min(...maleCounts) <= 1, `Unbalanced male quiz: ${maleCounts}`);
  assert.ok(Math.max(...femaleCounts) - Math.min(...femaleCounts) <= 1, `Unbalanced female quiz: ${femaleCounts}`);

  const initialDuelCounts = [0, 0, 0, 0];
  for (const dq of initial.duelQuestions) {
    initialDuelCounts[dq.correctIndex] += 1;
  }
  assert.deepEqual(initialDuelCounts, [60, 60, 60, 60]);
});

test('horse race progress calculation clamps cleanly from 0 to 100%', () => {
  assert.equal(computeHorseProgressPct(0, HORSE_RACE_TARGET_TAPS), 0);
  assert.equal(computeHorseProgressPct(HORSE_RACE_TARGET_TAPS, HORSE_RACE_TARGET_TAPS), 100);
  assert.equal(computeHorseProgressPct(999, HORSE_RACE_TARGET_TAPS), 100);
  assert.equal(computeHorseProgressPct(-5, HORSE_RACE_TARGET_TAPS), 0);
});

test('roulette wheel covers all 0..36 pockets and enforces 1-in-10-billion miracle rule', () => {
  assert.equal(ROULETTE_WHEEL_NUMBERS.length, 37);
  assert.equal(new Set(ROULETTE_WHEEL_NUMBERS).size, 37);
  assert.equal(ROULETTE_MIRACLE_DENOMINATOR, 10_000_000_000);
  assert.equal(getRoulettePocketColor(0), 'green');
  assert.equal(getRoulettePocketColor(1), 'red');
  assert.equal(getRoulettePocketColor(2), 'black');

  const chosen = [7, 17, 23];
  for (let i = 0; i < 40; i++) {
    const roll = i + 1; // Non-zero rolls: 9,999,999,999 out of 10,000,000,000
    const outcome = resolveRouletteOutcome(chosen, roll);
    assert.equal(outcome.won, false);
    assert.equal(chosen.includes(outcome.winningNumber), false);
    const pocketIdx = ROULETTE_WHEEL_NUMBERS.indexOf(outcome.winningNumber);
    assert.ok(pocketIdx >= 0 && pocketIdx < 37);
    const rot = computeWheelSpinRotation(0, pocketIdx, 37, 5);
    assert.equal(getSegmentIndexAtRotation(rot, 37), pocketIdx);
  }

  // Exact miracle roll === 0 (1 in 10,000,000,000) hits the chosen number
  const miracle = resolveRouletteOutcome(chosen, 0);
  assert.equal(miracle.won, true);
  assert.equal(miracle.winningNumber, 7);
});

test('deductGuestStake reduces total score and breakdown safely without negatives', () => {
  const guest: Guest = {
    id: 'g-bet',
    name: 'Santi M',
    gender: 'hombre',
    relation: 'Hombre',
    avatarColor: 'rose',
    funFact: '',
    score: 120,
    scoreBreakdown: { trivia: 80, challenges: 30, icebreakers: 10, photos: 0 },
    joinedAt: 100,
    online: true,
  };
  deductGuestStake(guest, 50);
  assert.equal(guest.score, 70);
  assert.equal(guest.scoreBreakdown.challenges, 0);
  assert.equal(guest.scoreBreakdown.trivia, 60);
  assert.equal(
    guest.scoreBreakdown.trivia +
      guest.scoreBreakdown.challenges +
      guest.scoreBreakdown.icebreakers +
      guest.scoreBreakdown.photos,
    70,
  );
});

test('admin roulette privileges allow up to 36 chosen numbers and guarantee hit when enabled', () => {
  const manyNumbers = Array.from({ length: 37 }, (_, idx) => idx);
  assert.equal(sanitizeRouletteChosenNumbers(manyNumbers).length, 5);
  assert.equal(
    sanitizeRouletteChosenNumbers(manyNumbers, ROULETTE_ADMIN_MAX_CHOSEN).length,
    ROULETTE_ADMIN_MAX_CHOSEN,
  );

  const chosen = [7, 14, 21];
  const adminOutcome = resolveRouletteOutcome(chosen, 999999, () => 0.4, {
    adminFavorChosen: true,
    maxChosen: ROULETTE_ADMIN_MAX_CHOSEN,
  });
  assert.equal(adminOutcome.won, true);
  assert.ok(chosen.includes(adminOutcome.winningNumber));

  const normalOutcome = resolveRouletteOutcome(chosen, 999999, () => 0.4, {
    adminFavorChosen: false,
    maxChosen: ROULETTE_ADMIN_MAX_CHOSEN,
  });
  assert.equal(normalOutcome.won, false);
  assert.equal(chosen.includes(normalOutcome.winningNumber), false);
});

