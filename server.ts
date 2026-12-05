import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createDefaultGenderQuizRoom, createDefaultHorseRaceState, createInitialPartyState } from './src/data/partySeed.ts';
import {
  getStorageStatus,
  initPartyStore,
  persistAdminCredential,
  persistPrivateMessages,
  scheduleStatePersist,
  type StoredAdminCredential,
} from './src/db/partyStore.ts';
import { validateImageDataUrl } from './src/utils/imageOptimizer.ts';
import {
  ANIMAL_FAIL_PENALTY,
  DUEL_MATCH_LENGTH,
  DUEL_WRONG_PENALTY,
  HORSE_NAMES,
  HORSE_RACE_RUNNER_UP_POINTS,
  HORSE_RACE_WIN_POINTS,
  ROULETTE_ADMIN_MAX_CHOSEN,
  ROULETTE_MAX_CHOSEN,
  ROULETTE_MIN_BET,
  ROULETTE_MIRACLE_DENOMINATOR,
  ROULETTE_WIN_MULTIPLIER,
  balanceQuestionBankOptions,
  calculateAnimalPoints,
  calculateDuelWinPoints,
  calculateQuizStopDelta,
  computeHorseProgressPct,
  createShuffledSlotBag,
  deductGuestStake,
  getGenderLabel,
  getGenderRoomLabel,
  resolveAvatarColor,
  resolveGuestGender,
  resolveRouletteOutcome,
  sanitizeRouletteChosenNumbers,
  shuffleQuestionOptions,
  validateGuestName,
  validateMissionInput,
  validatePhotoUpload,
  validateWishInput,
} from './src/utils/partyLogic.ts';
import type {
  AnimalGameMode,
  AvatarPaletteKey,
  DuelCategoryKey,
  GenderKey,
  PartyState,
  PrivateMessage,
  RouletteSpinRecord,
  WsServerEvent,
} from './src/types/party.ts';

const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const adminSessions = new Map<string, number>();
let claimedAdmin: StoredAdminCredential | null = null;

function getConfiguredEnvPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function createStoredAdminRecord(password: string): StoredAdminCredential {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash, claimedAt: Date.now() };
}

function verifyPasswordAgainstEnv(candidate: string, envPass: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(envPass).digest();
  return crypto.timingSafeEqual(a, b);
}

function verifyPasswordAgainstStored(candidate: string, stored: StoredAdminCredential): boolean {
  const derived = crypto.scryptSync(candidate, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function extractBearerToken(req: express.Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

function isValidAdminToken(token: string | null): boolean {
  if (!token) return false;
  const expiresAt = adminSessions.get(token);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

function issueAdminToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  if (!isValidAdminToken(token)) {
    res.status(401).json({ error: 'Acceso restringido. Inicia sesión como administrador.' });
    return;
  }
  next();
}

let state: PartyState = createInitialPartyState();
let privateMessages: PrivateMessage[] = [];
const quizTimers: Partial<Record<GenderKey, ReturnType<typeof setTimeout>>> = {};
let duelSpinTimeout: ReturnType<typeof setTimeout> | null = null;
let duelNextTimeout: ReturnType<typeof setTimeout> | null = null;
let duelSlotBag: number[] = createShuffledSlotBag();

function clearGenderQuizTimer(gender: GenderKey) {
  const existing = quizTimers[gender];
  if (existing) {
    clearTimeout(existing);
    delete quizTimers[gender];
  }
}

function clearDuelTimers() {
  if (duelSpinTimeout) {
    clearTimeout(duelSpinTimeout);
    duelSpinTimeout = null;
  }
  if (duelNextTimeout) {
    clearTimeout(duelNextTimeout);
    duelNextTimeout = null;
  }
}

function getQuestionIdsForGender(gender: GenderKey): string[] {
  return state.questions.filter((q) => q.targetGender === gender).map((q) => q.id);
}

function shuffleQuizRoomOptions(gender: GenderKey) {
  const targetOnes = state.questions.filter((q) => q.targetGender === gender);
  const balanced = balanceQuestionBankOptions(targetOnes);
  const byId = new Map(balanced.map((q) => [q.id, q]));
  state.questions = state.questions.map((q) => byId.get(q.id) || q);
}

function schedulePersist() {
  scheduleStatePersist(state);
}

const app = express();
app.use(express.json({ limit: '8mb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcast(event: WsServerEvent) {
  const data = JSON.stringify(event);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  }
}

function syncAll(toastMessage?: string, actor?: string) {
  schedulePersist();
  broadcast({ type: 'state:sync', payload: state });
  if (toastMessage) {
    broadcast({ type: 'toast', payload: { message: toastMessage, actor } });
  }
}

function adjustGuestPoints(
  guestId: string,
  category: 'trivia' | 'challenges' | 'icebreakers' | 'photos',
  delta: number,
) {
  const guest = state.guests.find((g) => g.id === guestId);
  if (!guest || delta === 0) return;
  guest.score = Math.max(0, guest.score + delta);
  guest.scoreBreakdown[category] = Math.max(0, guest.scoreBreakdown[category] + delta);
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'state:sync', payload: state } satisfies WsServerEvent));
});

// --- Admin Auth Endpoints ---

app.get('/api/admin/status', (req, res) => {
  const envPass = getConfiguredEnvPassword();
  const mode = envPass ? 'env' : claimedAdmin ? 'claimed' : 'claim';
  const isAdmin = isValidAdminToken(extractBearerToken(req));
  res.json({ mode, isAdmin });
});

app.post('/api/admin/claim', async (req, res) => {
  const envPass = getConfiguredEnvPassword();
  if (envPass) {
    res.status(403).json({ error: 'La contraseña de administrador ya está definida en el servidor.' });
    return;
  }
  if (claimedAdmin) {
    res.status(409).json({ error: 'La contraseña de administrador ya fue configurada. Inicia sesión.' });
    return;
  }
  const { password } = req.body as { password?: string };
  const clean = typeof password === 'string' ? password.trim() : '';
  if (clean.length < 6 || clean.length > 64) {
    res.status(400).json({ error: 'La contraseña debe tener entre 6 y 64 caracteres.' });
    return;
  }
  try {
    const record = createStoredAdminRecord(clean);
    await persistAdminCredential(record);
    claimedAdmin = record;
    const token = issueAdminToken();
    res.json({ token, mode: 'claimed', isAdmin: true });
  } catch (err) {
    console.error('Failed to store admin credential:', err);
    res.status(500).json({ error: 'No se pudo guardar la contraseña de administrador.' });
  }
});

app.post('/api/admin/login', (req, res) => {
  const { password } = req.body as { password?: string };
  const candidate = typeof password === 'string' ? password.trim() : '';
  if (!candidate) {
    res.status(400).json({ error: 'Ingresa la contraseña de administrador.' });
    return;
  }
  const envPass = getConfiguredEnvPassword();
  if (envPass) {
    if (!verifyPasswordAgainstEnv(candidate, envPass)) {
      res.status(401).json({ error: 'Contraseña incorrecta.' });
      return;
    }
    const token = issueAdminToken();
    res.json({ token, mode: 'env', isAdmin: true });
    return;
  }
  if (!claimedAdmin) {
    res.status(400).json({ error: 'Configura primero la contraseña de administrador.' });
    return;
  }
  if (!verifyPasswordAgainstStored(candidate, claimedAdmin)) {
    res.status(401).json({ error: 'Contraseña incorrecta.' });
    return;
  }
  const token = issueAdminToken();
  res.json({ token, mode: 'claimed', isAdmin: true });
});

app.post('/api/admin/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    adminSessions.delete(token);
  }
  res.json({ ok: true });
});

// --- Health & State Routes ---

app.get('/api/health', (_req, res) => {
  const status = getStorageStatus();
  res.json({
    ok: true,
    storage: status.storage,
    connected: status.connected,
    guestsCount: state.guests.length,
    photosCount: state.photos.length,
  });
});

app.get('/api/state', (_req, res) => {
  res.json(state);
});

app.post('/api/join', (req, res) => {
  const { id, name, gender, avatarColor, funFact } = req.body as {
    id?: string;
    name?: string;
    gender?: GenderKey;
    avatarColor?: AvatarPaletteKey;
    funFact?: string;
  };
  const check = validateGuestName(name || '');
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  const cleanName = (name || '').trim();
  const safeGender = resolveGuestGender(gender);
  const genderLabel = getGenderLabel(safeGender);
  const cleanFact = (funFact || '').trim().slice(0, 90);
  const safeColor = resolveAvatarColor(avatarColor, state.guests.length);

  let guest = id ? state.guests.find((g) => g.id === id) : undefined;
  if (!guest) {
    guest = state.guests.find((g) => g.name.toLowerCase() === cleanName.toLowerCase());
  }

  if (guest) {
    guest.name = cleanName;
    guest.gender = safeGender;
    guest.relation = genderLabel;
    guest.avatarColor = safeColor;
    if (cleanFact) guest.funFact = cleanFact;
    guest.online = true;
    syncAll();
    res.json({ guest, state });
    return;
  }

  const newGuest = {
    id: id && id.trim() ? id.trim() : `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    gender: safeGender,
    relation: genderLabel,
    avatarColor: safeColor,
    funFact: cleanFact,
    score: 0,
    scoreBreakdown: { trivia: 0, challenges: 0, icebreakers: 0, photos: 0 },
    joinedAt: Date.now(),
    online: true,
  };
  state.guests.push(newGuest);
  syncAll(`${newGuest.name} se unió (${genderLabel})`, newGuest.name);
  res.json({ guest: newGuest, state });
});

app.post('/api/config', requireAdmin, (req, res) => {
  const { honoreeName, partyTitle, welcomeNote } = req.body as {
    honoreeName?: string;
    partyTitle?: string;
    welcomeNote?: string;
  };
  if (honoreeName && honoreeName.trim().length >= 2) {
    state.config.honoreeName = honoreeName.trim().slice(0, 32);
  }
  if (partyTitle && partyTitle.trim().length >= 3) {
    state.config.partyTitle = partyTitle.trim().slice(0, 60);
  }
  if (welcomeNote && welcomeNote.trim().length >= 5) {
    state.config.welcomeNote = welcomeNote.trim().slice(0, 220);
  }
  syncAll('Detalles de la fiesta actualizados');
  res.json({ config: state.config, state });
});

// --- Same-Gender 10s STOP Quiz Endpoints ---

function resolveTimeoutForGenderQuiz(gender: GenderKey, questionIndex: number) {
  const room = state.genderQuizzes[gender];
  if (room.phase !== 'QUESTION' || room.currentQuestionIndex !== questionIndex) return;
  const qId = room.questionIds[questionIndex];
  const question = state.questions.find((q) => q.id === qId);
  if (question) {
    for (const [gId, optIdx] of Object.entries(room.selections)) {
      const isCorrect = optIdx === question.correctIndex;
      const pts = calculateQuizStopDelta(
        question.points,
        room.durationSec * 1000,
        room.durationSec * 1000,
        isCorrect,
        false,
      );
      if (pts > 0) {
        adjustGuestPoints(gId, 'trivia', pts);
      }
    }
  }
  room.phase = 'STOP_REVEAL';
  room.stoppedBy = null;
  syncAll(`Tiempo cumplido en ${getGenderRoomLabel(gender)}`);
}

function startGenderQuizQuestionAt(gender: GenderKey, index: number) {
  clearGenderQuizTimer(gender);
  const room = state.genderQuizzes[gender];
  if (index >= room.questionIds.length) {
    room.phase = 'FINISHED';
    room.questionStartedAt = null;
    room.stoppedBy = null;
    syncAll(`¡Quiz terminado en ${getGenderRoomLabel(gender)}!`);
    return;
  }
  room.phase = 'QUESTION';
  room.currentQuestionIndex = index;
  room.questionStartedAt = Date.now();
  room.selections = {};
  room.skippedBy = [];
  room.stoppedBy = null;

  const durationMs = room.durationSec * 1000;
  quizTimers[gender] = setTimeout(() => {
    resolveTimeoutForGenderQuiz(gender, index);
  }, durationMs + 300);

  syncAll();
}

app.post('/api/quiz/start', (req, res) => {
  const gender = resolveGuestGender((req.body as { gender?: GenderKey }).gender);
  const room = state.genderQuizzes[gender];
  const ids = getQuestionIdsForGender(gender);
  if (ids.length === 0) {
    res.status(400).json({ error: `No hay preguntas cargadas para ${getGenderRoomLabel(gender)}.` });
    return;
  }
  shuffleQuizRoomOptions(gender);
  room.questionIds = ids;
  startGenderQuizQuestionAt(gender, 0);
  res.json({ room: state.genderQuizzes[gender], state });
});

app.post('/api/quiz/next', (req, res) => {
  const gender = resolveGuestGender((req.body as { gender?: GenderKey }).gender);
  const room = state.genderQuizzes[gender];
  if (room.phase === 'LOBBY' || room.phase === 'FINISHED') {
    const ids = getQuestionIdsForGender(gender);
    if (ids.length === 0) {
      res.status(400).json({ error: `No hay preguntas cargadas para ${getGenderRoomLabel(gender)}.` });
      return;
    }
    shuffleQuizRoomOptions(gender);
    room.questionIds = ids;
    startGenderQuizQuestionAt(gender, 0);
  } else {
    startGenderQuizQuestionAt(gender, room.currentQuestionIndex + 1);
  }
  res.json({ room: state.genderQuizzes[gender], state });
});

app.post('/api/quiz/select', (req, res) => {
  const { guestId, optionIndex } = req.body as { guestId?: string; optionIndex?: number };
  if (!guestId || typeof optionIndex !== 'number' || optionIndex < 0 || optionIndex > 3) {
    res.status(400).json({ error: 'Opción inválida.' });
    return;
  }
  const guest = state.guests.find((g) => g.id === guestId);
  if (!guest) {
    res.status(404).json({ error: 'Únete primero con tu nombre y género.' });
    return;
  }
  const room = state.genderQuizzes[guest.gender];
  if (room.phase !== 'QUESTION') {
    res.status(400).json({ error: 'La ronda no está activa en tu sala.' });
    return;
  }
  // Allow player to change option freely (and un-skip if they pick an option)
  room.selections[guestId] = optionIndex;
  room.skippedBy = room.skippedBy.filter((id) => id !== guestId);
  syncAll();
  res.json({ room, state });
});

app.post('/api/quiz/skip', (req, res) => {
  const { guestId } = req.body as { guestId?: string };
  if (!guestId) {
    res.status(400).json({ error: 'Falta tu identificador.' });
    return;
  }
  const guest = state.guests.find((g) => g.id === guestId);
  if (!guest) {
    res.status(404).json({ error: 'Únete primero con tu nombre y género.' });
    return;
  }
  const room = state.genderQuizzes[guest.gender];
  if (room.phase !== 'QUESTION') {
    res.status(400).json({ error: 'No hay pregunta activa para saltear.' });
    return;
  }
  delete room.selections[guestId];
  if (!room.skippedBy.includes(guestId)) {
    room.skippedBy.push(guestId);
  }

  const sameGenderGuests = state.guests.filter((g) => g.gender === guest.gender);
  const everyoneSkipped =
    sameGenderGuests.length <= 1 ||
    sameGenderGuests.every((g) => room.skippedBy.includes(g.id));

  if (everyoneSkipped) {
    startGenderQuizQuestionAt(guest.gender, room.currentQuestionIndex + 1);
  } else {
    syncAll(`${guest.name} salteó la pregunta en ${getGenderRoomLabel(guest.gender)}`, guest.name);
  }
  res.json({ room: state.genderQuizzes[guest.gender], state });
});

app.post('/api/quiz/stop', (req, res) => {
  const { guestId } = req.body as { guestId?: string };
  if (!guestId) {
    res.status(400).json({ error: 'Únete primero para usar STOP.' });
    return;
  }
  const guest = state.guests.find((g) => g.id === guestId);
  if (!guest) {
    res.status(404).json({ error: 'Invitado no encontrado.' });
    return;
  }
  const room = state.genderQuizzes[guest.gender];
  if (room.phase !== 'QUESTION' || !room.questionStartedAt) {
    res.status(400).json({ error: 'La pregunta ya fue detenida o finalizó.' });
    return;
  }
  const selectedIdx = room.selections[guestId];
  if (typeof selectedIdx !== 'number') {
    res.status(400).json({ error: 'Elige una opción (A-D) antes de presionar STOP.' });
    return;
  }

  const qId = room.questionIds[room.currentQuestionIndex];
  const question = state.questions.find((q) => q.id === qId);
  if (!question) {
    res.status(404).json({ error: 'Pregunta no encontrada.' });
    return;
  }

  clearGenderQuizTimer(guest.gender);

  const now = Date.now();
  const elapsedMs = now - room.questionStartedAt;
  const durationMs = room.durationSec * 1000;
  const isCorrect = selectedIdx === question.correctIndex;
  const pointsDelta = calculateQuizStopDelta(question.points, elapsedMs, durationMs, isCorrect, true);

  adjustGuestPoints(guestId, 'trivia', pointsDelta);

  room.phase = 'STOP_REVEAL';
  room.stoppedBy = {
    guestId,
    guestName: guest.name,
    optionIndex: selectedIdx,
    isCorrect,
    pointsDelta,
    stoppedAt: now,
  };

  const label = getGenderRoomLabel(guest.gender);
  const toast = isCorrect
    ? `¡STOP de ${guest.name} (${label})! Respuesta CORRECTA (+${pointsDelta} pts)`
    : `¡STOP de ${guest.name} (${label})! Respuesta INCORRECTA (${pointsDelta} pts)`;

  syncAll(toast, guest.name);
  res.json({ room, stoppedBy: room.stoppedBy, state });
});

app.post('/api/trivia/add-question', requireAdmin, (req, res) => {
  const { targetGender, category, question, options, correctIndex, points } = req.body as {
    targetGender?: GenderKey;
    category?: string;
    question?: string;
    options?: [string, string, string, string];
    correctIndex?: number;
    points?: number;
  };
  if (
    !question ||
    question.trim().length < 5 ||
    !Array.isArray(options) ||
    options.length !== 4 ||
    options.some((o) => !o || !o.trim())
  ) {
    res.status(400).json({ error: 'Completa la pregunta y las 4 opciones.' });
    return;
  }
  const safeGender = resolveGuestGender(targetGender);
  const newQ = {
    id: `q-custom-${Date.now()}`,
    targetGender: safeGender,
    category: (category || 'Cultura').trim().slice(0, 32),
    question: question.trim().slice(0, 180),
    options: options.map((o) => o.trim().slice(0, 80)) as [string, string, string, string],
    correctIndex: typeof correctIndex === 'number' && correctIndex >= 0 && correctIndex < 4 ? correctIndex : 0,
    points: typeof points === 'number' ? Math.max(60, Math.min(300, points)) : 120,
  };
  state.questions.unshift(newQ);
  state.genderQuizzes[safeGender].questionIds = getQuestionIdsForGender(safeGender);
  syncAll(`Nueva pregunta para ${getGenderRoomLabel(safeGender)}: "${newQ.category}"`);
  res.json({ question: newQ, state });
});

app.delete('/api/trivia/questions/:id', requireAdmin, (req, res) => {
  const idx = state.questions.findIndex((q) => q.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Pregunta no encontrada.' });
    return;
  }
  const targetGender = state.questions[idx].targetGender;
  const sameGenderCount = state.questions.filter((q) => q.targetGender === targetGender).length;
  if (sameGenderCount <= 1) {
    res.status(400).json({
      error: `Debe quedar al menos 1 pregunta en ${getGenderRoomLabel(targetGender)}.`,
    });
    return;
  }
  state.questions.splice(idx, 1);
  const room = state.genderQuizzes[targetGender];
  room.questionIds = getQuestionIdsForGender(targetGender);
  if (room.currentQuestionIndex >= room.questionIds.length) {
    clearGenderQuizTimer(targetGender);
    room.currentQuestionIndex = 0;
    room.phase = 'LOBBY';
    room.questionStartedAt = null;
  }
  syncAll('Pregunta eliminada del banco');
  res.json({ state });
});

// --- Adivina qué Animal Soy Endpoints ---

function pickRandomAnimalId(excludeId: string | null): string {
  const pool = state.animalCards;
  if (pool.length === 0) return '';
  const candidates = pool.length > 1 && excludeId ? pool.filter((c) => c.id !== excludeId) : pool;
  return candidates[Math.floor(Math.random() * candidates.length)].id;
}

app.post('/api/animals/start', (req, res) => {
  const { guestId, mode } = req.body as { guestId?: string; mode?: AnimalGameMode };
  if (state.animalCards.length === 0) {
    res.status(400).json({ error: 'No hay animales disponibles en el mazo.' });
    return;
  }
  const guest = guestId ? state.guests.find((g) => g.id === guestId) : undefined;
  const safeMode: AnimalGameMode = mode === 'reverse' ? 'reverse' : 'forehead';
  const nextAnimalId = pickRandomAnimalId(state.animalGame.currentAnimalId);

  state.animalGame = {
    mode: safeMode,
    phase: 'PLAYING',
    activeGuestId: guest?.id || null,
    activeGuestName: guest?.name || null,
    currentAnimalId: nextAnimalId,
    questionsUsed: 0,
    maxQuestions: 10,
    lastAnswerYesNo: null,
    pointsEarned: 0,
    roundId: state.animalGame.roundId + 1,
  };
  syncAll(
    guest
      ? `${guest.name} inició Adivina el Animal (${safeMode === 'reverse' ? 'Al revés' : 'En la frente'})`
      : 'Nueva ronda de Adivina el Animal',
    guest?.name,
  );
  res.json({ animalGame: state.animalGame, state });
});

app.post('/api/animals/question', (req, res) => {
  const { answer } = req.body as { answer?: 'yes' | 'no' };
  if (state.animalGame.phase !== 'PLAYING') {
    res.status(400).json({ error: 'Inicia una ronda primero.' });
    return;
  }
  const nextCount = Math.min(state.animalGame.maxQuestions, state.animalGame.questionsUsed + 1);
  state.animalGame.questionsUsed = nextCount;
  state.animalGame.lastAnswerYesNo = answer === 'no' ? 'no' : 'yes';
  if (nextCount >= state.animalGame.maxQuestions) {
    state.animalGame.phase = 'OUT_OF_QUESTIONS';
  }
  syncAll();
  res.json({ animalGame: state.animalGame, state });
});

app.post('/api/animals/win', (req, res) => {
  const { guestId } = req.body as { guestId?: string };
  if (state.animalGame.phase !== 'PLAYING' && state.animalGame.phase !== 'OUT_OF_QUESTIONS') {
    res.status(400).json({ error: 'No hay una ronda activa para reclamar.' });
    return;
  }
  const targetGuestId = guestId || state.animalGame.activeGuestId;
  const guest = targetGuestId ? state.guests.find((g) => g.id === targetGuestId) : undefined;
  const card = state.animalCards.find((c) => c.id === state.animalGame.currentAnimalId);
  const pts = calculateAnimalPoints(state.animalGame.questionsUsed, state.animalGame.maxQuestions);

  state.animalGame.phase = 'WON';
  state.animalGame.pointsEarned = pts;

  if (guest) {
    adjustGuestPoints(guest.id, 'challenges', pts);
    syncAll(
      `¡${guest.name} adivinó ${card ? `${card.emoji} ${card.name}` : 'el animal'} en ${state.animalGame.questionsUsed} ${state.animalGame.questionsUsed === 1 ? 'pregunta' : 'preguntas'}! (+${pts} pts)`,
      guest.name,
    );
  } else {
    syncAll(`¡Animal adivinado: ${card ? `${card.emoji} ${card.name}` : ''}!`);
  }
  res.json({ animalGame: state.animalGame, pointsEarned: pts, state });
});

app.post('/api/animals/fail', (req, res) => {
  const { guestId } = req.body as { guestId?: string };
  if (state.animalGame.phase !== 'PLAYING' && state.animalGame.phase !== 'OUT_OF_QUESTIONS') {
    res.status(400).json({ error: 'No hay una ronda activa para cerrar.' });
    return;
  }
  const targetGuestId = guestId || state.animalGame.activeGuestId;
  const guest = targetGuestId ? state.guests.find((g) => g.id === targetGuestId) : undefined;
  const card = state.animalCards.find((c) => c.id === state.animalGame.currentAnimalId);

  state.animalGame.phase = 'LOST';
  state.animalGame.pointsEarned = -ANIMAL_FAIL_PENALTY;

  if (guest) {
    adjustGuestPoints(guest.id, 'challenges', -ANIMAL_FAIL_PENALTY);
    syncAll(
      `${guest.name} no adivinó ${card ? `${card.emoji} ${card.name}` : 'el animal'} (-${ANIMAL_FAIL_PENALTY} pts)`,
      guest.name,
    );
  } else {
    syncAll(`No adivinado · Era ${card ? `${card.emoji} ${card.name}` : 'el animal'}`);
  }
  res.json({ animalGame: state.animalGame, pointsDelta: -ANIMAL_FAIL_PENALTY, state });
});

app.post('/api/animals/skip', (_req, res) => {
  if (state.animalCards.length === 0) {
    res.status(400).json({ error: 'No hay animales en el banco.' });
    return;
  }
  const nextId = pickRandomAnimalId(state.animalGame.currentAnimalId);
  state.animalGame.currentAnimalId = nextId;
  state.animalGame.phase = 'PLAYING';
  state.animalGame.questionsUsed = 0;
  state.animalGame.lastAnswerYesNo = null;
  state.animalGame.pointsEarned = 0;
  state.animalGame.roundId += 1;
  syncAll();
  res.json({ animalGame: state.animalGame, state });
});

app.post('/api/animals/add-card', requireAdmin, (req, res) => {
  const { name, emoji, hint } = req.body as { name?: string; emoji?: string; hint?: string };
  const cleanName = (name || '').trim().slice(0, 28);
  const cleanHint = (hint || '').trim().slice(0, 90);
  const cleanEmoji = (emoji || '🐾').trim().slice(0, 8) || '🐾';
  if (cleanName.length < 2 || cleanHint.length < 4) {
    res.status(400).json({ error: 'Escribe el nombre del animal y una pista breve.' });
    return;
  }
  const card = {
    id: `an-${Date.now()}`,
    name: cleanName,
    emoji: cleanEmoji,
    hint: cleanHint,
  };
  state.animalCards.unshift(card);
  syncAll(`Animal añadido al mazo: ${card.emoji} ${card.name}`);
  res.json({ card, state });
});

app.delete('/api/animals/cards/:id', requireAdmin, (req, res) => {
  if (state.animalCards.length <= 3) {
    res.status(400).json({ error: 'Deben quedar al menos 3 animales en el mazo.' });
    return;
  }
  const idx = state.animalCards.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Animal no encontrado.' });
    return;
  }
  state.animalCards.splice(idx, 1);
  syncAll('Animal eliminado del mazo');
  res.json({ state });
});

// --- Duelo Preguntados (15 Flash Random Questions via WebSocket) ---

function startNextDuelQuestion(forceNewMatch = false) {
  clearDuelTimers();
  const duel = state.preguntadosDuel;
  const shouldStartNewMatch =
    forceNewMatch ||
    duel.phase === 'IDLE' ||
    duel.phase === 'MATCH_OVER' ||
    duel.questionNumber >= DUEL_MATCH_LENGTH;

  const nextMatchNumber = shouldStartNewMatch
    ? duel.matchNumber + 1
    : Math.max(1, duel.matchNumber);
  const nextQuestionNumber = shouldStartNewMatch ? 1 : duel.questionNumber + 1;
  const prevUsed = shouldStartNewMatch ? [] : duel.usedQuestionIds;
  const prevScores = shouldStartNewMatch ? {} : { ...duel.matchScores };

  // Always sample randomly across all categories, avoiding repeats within the 15-question match
  let candidates = state.duelQuestions.filter((q) => !prevUsed.includes(q.id));
  if (candidates.length === 0) {
    candidates =
      state.duelQuestions.length > 1 && duel.currentQuestionId
        ? state.duelQuestions.filter((q) => q.id !== duel.currentQuestionId)
        : state.duelQuestions;
  }
  const drawn = candidates[Math.floor(Math.random() * candidates.length)];
  if (shouldStartNewMatch) {
    duelSlotBag = createShuffledSlotBag();
  } else if (duelSlotBag.length === 0) {
    duelSlotBag = createShuffledSlotBag();
  }
  const targetSlot = duelSlotBag.pop()!;
  const shuffled = shuffleQuestionOptions(drawn, targetSlot);
  const qIdx = state.duelQuestions.findIndex((q) => q.id === drawn.id);
  if (qIdx >= 0) {
    state.duelQuestions[qIdx] = shuffled;
  }
  const selected = shuffled;

  const nextRound = duel.roundId + 1;
  state.preguntadosDuel = {
    phase: 'SPINNING',
    roundId: nextRound,
    matchNumber: nextMatchNumber,
    questionNumber: nextQuestionNumber,
    totalQuestions: DUEL_MATCH_LENGTH,
    usedQuestionIds: [...prevUsed, selected.id],
    matchScores: prevScores,
    currentQuestionId: selected.id,
    startedAt: null,
    wrongAttempts: {},
    winner: null,
  };
  syncAll();

  duelSpinTimeout = setTimeout(() => {
    if (state.preguntadosDuel.roundId === nextRound && state.preguntadosDuel.phase === 'SPINNING') {
      state.preguntadosDuel.phase = 'LIVE';
      state.preguntadosDuel.startedAt = Date.now();
      syncAll(`⚡ Flash ${nextQuestionNumber}/${DUEL_MATCH_LENGTH} · ${selected.category}`);
    }
  }, 650);
}

app.post('/api/duel/start', (req, res) => {
  const { mode } = (req.body || {}) as { mode?: 'next' | 'new_match' };
  if (state.duelQuestions.length === 0) {
    res.status(400).json({ error: 'No hay preguntas en el Duelo Preguntados.' });
    return;
  }
  startNextDuelQuestion(mode === 'new_match');
  res.json({ preguntadosDuel: state.preguntadosDuel, state });
});

app.post('/api/duel/answer', (req, res) => {
  const { guestId, optionIndex } = req.body as { guestId?: string; optionIndex?: number };
  if (!guestId || typeof optionIndex !== 'number' || optionIndex < 0 || optionIndex > 3) {
    res.status(400).json({ error: 'Respuesta incompleta.' });
    return;
  }
  const guest = state.guests.find((g) => g.id === guestId);
  if (!guest) {
    res.status(404).json({ error: 'Únete primero con tu nombre.' });
    return;
  }
  if (state.preguntadosDuel.phase !== 'LIVE' || !state.preguntadosDuel.startedAt) {
    res.status(400).json({ error: 'Este duelo ya terminó o aún está girando.' });
    return;
  }
  if (state.preguntadosDuel.wrongAttempts[guestId] !== undefined) {
    res.status(400).json({ error: 'Ya fallaste esta ronda. Espera al siguiente duelo.' });
    return;
  }

  const question = state.duelQuestions.find((q) => q.id === state.preguntadosDuel.currentQuestionId);
  if (!question) {
    res.status(404).json({ error: 'Pregunta de duelo no encontrada.' });
    return;
  }

  const isCorrect = optionIndex === question.correctIndex;
  if (isCorrect) {
    const roundAtWin = state.preguntadosDuel.roundId;
    const reactionMs = Math.max(80, Date.now() - state.preguntadosDuel.startedAt);
    const pts = calculateDuelWinPoints(question.points, reactionMs);
    adjustGuestPoints(guestId, 'challenges', pts);
    state.preguntadosDuel.matchScores[guestId] =
      (state.preguntadosDuel.matchScores[guestId] || 0) + pts;
    state.preguntadosDuel.phase = 'ROUND_WON';
    state.preguntadosDuel.winner = {
      guestId,
      guestName: guest.name,
      reactionMs,
      pointsEarned: pts,
      optionIndex,
    };

    syncAll(
      `🏆 ${guest.name} ganó Flash ${state.preguntadosDuel.questionNumber}/${state.preguntadosDuel.totalQuestions} (${(reactionMs / 1000).toFixed(1)}s, +${pts} pts)`,
      guest.name,
    );

    duelNextTimeout = setTimeout(() => {
      if (
        state.preguntadosDuel.roundId === roundAtWin &&
        state.preguntadosDuel.phase === 'ROUND_WON'
      ) {
        if (state.preguntadosDuel.questionNumber >= state.preguntadosDuel.totalQuestions) {
          state.preguntadosDuel.phase = 'MATCH_OVER';
          syncAll('🎉 ¡Partida Flash de 15 preguntas completada!');
        } else {
          startNextDuelQuestion(false);
        }
      }
    }, 3200);

    res.json({ correct: true, pointsEarned: pts, state });
    return;
  }

  // Wrong answer: deduct penalty globally and for this match, lock out guest for this flash question
  state.preguntadosDuel.wrongAttempts[guestId] = optionIndex;
  adjustGuestPoints(guestId, 'challenges', -DUEL_WRONG_PENALTY);
  state.preguntadosDuel.matchScores[guestId] =
    (state.preguntadosDuel.matchScores[guestId] || 0) - DUEL_WRONG_PENALTY;
  syncAll(
    `${guest.name} falló en el duelo (-${DUEL_WRONG_PENALTY} pts) · ¡Sigue abierto!`,
    guest.name,
  );
  res.json({ correct: false, penalty: DUEL_WRONG_PENALTY, state });
});

app.post('/api/duel/reveal', (_req, res) => {
  clearDuelTimers();
  if (state.preguntadosDuel.phase === 'LIVE' || state.preguntadosDuel.phase === 'SPINNING') {
    const roundAtReveal = state.preguntadosDuel.roundId;
    state.preguntadosDuel.phase = 'ROUND_WON';
    state.preguntadosDuel.winner = null;
    syncAll('Respuesta revelada en Duelo Flash');

    duelNextTimeout = setTimeout(() => {
      if (
        state.preguntadosDuel.roundId === roundAtReveal &&
        state.preguntadosDuel.phase === 'ROUND_WON'
      ) {
        if (state.preguntadosDuel.questionNumber >= state.preguntadosDuel.totalQuestions) {
          state.preguntadosDuel.phase = 'MATCH_OVER';
          syncAll('🎉 ¡Partida Flash de 15 preguntas completada!');
        } else {
          startNextDuelQuestion(false);
        }
      }
    }, 3200);
  }
  res.json({ preguntadosDuel: state.preguntadosDuel, state });
});

app.post('/api/duel/finish-match', (_req, res) => {
  clearDuelTimers();
  if (state.preguntadosDuel.phase !== 'IDLE') {
    state.preguntadosDuel.phase = 'MATCH_OVER';
    syncAll('Podio final del Duelo Flash');
  }
  res.json({ preguntadosDuel: state.preguntadosDuel, state });
});

app.post('/api/duel/add-question', requireAdmin, (req, res) => {
  const { category, question, options, correctIndex } = req.body as {
    category?: DuelCategoryKey;
    question?: string;
    options?: [string, string, string, string];
    correctIndex?: number;
  };
  const allowedCats: DuelCategoryKey[] = [
    'Canciones',
    'Historia',
    'Cultura General',
    'Cine y Series',
    'Ciencia',
    'Deportes',
  ];
  const safeCategory: DuelCategoryKey =
    category && allowedCats.includes(category) ? category : 'Cultura General';
  if (
    !question ||
    question.trim().length < 5 ||
    !Array.isArray(options) ||
    options.length !== 4 ||
    options.some((o) => !o || !o.trim())
  ) {
    res.status(400).json({ error: 'Completa la pregunta de duelo y sus 4 opciones.' });
    return;
  }
  const newDq = {
    id: `dq-${Date.now()}`,
    category: safeCategory,
    question: question.trim().slice(0, 180),
    options: options.map((o) => o.trim().slice(0, 80)) as [string, string, string, string],
    correctIndex: typeof correctIndex === 'number' && correctIndex >= 0 && correctIndex < 4 ? correctIndex : 0,
    points: 100,
  };
  state.duelQuestions.unshift(newDq);
  syncAll(`Nueva pregunta de Duelo (${safeCategory})`);
  res.json({ question: newDq, state });
});

app.delete('/api/duel/questions/:id', requireAdmin, (req, res) => {
  if (state.duelQuestions.length <= 2) {
    res.status(400).json({ error: 'Debe quedar al menos 2 preguntas en el duelo.' });
    return;
  }
  const idx = state.duelQuestions.findIndex((q) => q.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Pregunta de duelo no encontrada.' });
    return;
  }
  state.duelQuestions.splice(idx, 1);
  if (state.preguntadosDuel.currentQuestionId === req.params.id) {
    state.preguntadosDuel.currentQuestionId = null;
    state.preguntadosDuel.phase = 'IDLE';
  }
  syncAll('Pregunta eliminada del duelo');
  res.json({ state });
});

// --- Icebreaker Missions Endpoints ---

app.post('/api/icebreaker/missions', requireAdmin, (req, res) => {
  const { title, description, points } = req.body as {
    title?: string;
    description?: string;
    points?: number;
  };
  const parsedPts = typeof points === 'number' ? points : 45;
  const check = validateMissionInput(title || '', description || '', parsedPts);
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  const mission = {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title: (title || '').trim().slice(0, 40),
    description: (description || '').trim().slice(0, 160),
    points: Math.round(parsedPts),
  };
  state.icebreakerMissions.push(mission);
  syncAll(`Nueva misión social: "${mission.title}"`);
  res.json({ mission, state });
});

app.put('/api/icebreaker/missions/:id', requireAdmin, (req, res) => {
  const mission = state.icebreakerMissions.find((m) => m.id === req.params.id);
  if (!mission) {
    res.status(404).json({ error: 'Misión no encontrada.' });
    return;
  }
  const { title, description, points } = req.body as {
    title?: string;
    description?: string;
    points?: number;
  };
  const nextTitle = title ?? mission.title;
  const nextDesc = description ?? mission.description;
  const nextPts = typeof points === 'number' ? points : mission.points;
  const check = validateMissionInput(nextTitle, nextDesc, nextPts);
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  mission.title = nextTitle.trim().slice(0, 40);
  mission.description = nextDesc.trim().slice(0, 160);
  mission.points = Math.round(nextPts);
  syncAll(`Misión actualizada: "${mission.title}"`);
  res.json({ mission, state });
});

app.delete('/api/icebreaker/missions/:id', requireAdmin, (req, res) => {
  const idx = state.icebreakerMissions.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Misión no encontrada.' });
    return;
  }
  state.icebreakerMissions.splice(idx, 1);
  syncAll('Misión social eliminada');
  res.json({ state });
});

app.post('/api/icebreaker/complete', (req, res) => {
  const { guestId, missionId, metPersonName, note } = req.body as {
    guestId?: string;
    missionId?: string;
    metPersonName?: string;
    note?: string;
  };
  if (!guestId || !missionId) {
    res.status(400).json({ error: 'Faltan datos de la misión.' });
    return;
  }
  const guest = state.guests.find((g) => g.id === guestId);
  if (!guest) {
    res.status(404).json({ error: 'Únete primero con tu nombre.' });
    return;
  }
  const mission = state.icebreakerMissions.find((m) => m.id === missionId);
  if (!mission) {
    res.status(404).json({ error: 'Misión no encontrada.' });
    return;
  }
  const cleanMet = (metPersonName || '').trim();
  if (cleanMet.length < 2) {
    res.status(400).json({ error: 'Escribe el nombre de la persona que conociste.' });
    return;
  }
  const alreadyDone = state.icebreakerCompletions.some(
    (c) => c.guestId === guestId && c.missionId === missionId,
  );
  if (alreadyDone) {
    res.status(400).json({ error: 'Ya completaste esta misión rompehielos.' });
    return;
  }

  const completion = {
    id: `ic-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    missionId,
    guestId,
    guestName: guest.name,
    metPersonName: cleanMet.slice(0, 32),
    note: (note || '').trim().slice(0, 140),
    createdAt: Date.now(),
  };
  state.icebreakerCompletions.unshift(completion);
  adjustGuestPoints(guestId, 'icebreakers', mission.points);
  syncAll(`${guest.name} conectó con ${completion.metPersonName} (+${mission.points} pts)`, guest.name);
  res.json({ completion, state });
});

// --- Wishes / Guestbook Endpoints ---

app.post('/api/wishes', (req, res) => {
  const { authorId, authorName, relation, message } = req.body as {
    authorId?: string;
    authorName?: string;
    relation?: string;
    message?: string;
  };
  const check = validateWishInput(authorName || '', message || '');
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  const cleanAuthor = (authorName || '').trim().slice(0, 32);
  const cleanRelation = (relation || 'Invitado').trim().slice(0, 40) || 'Invitado';
  const cleanMessage = (message || '').trim().slice(0, 320);

  const wish = {
    id: `wish-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    authorId: authorId || 'anon',
    authorName: cleanAuthor,
    relation: cleanRelation,
    message: cleanMessage,
    hearts: 0,
    heartedBy: [],
    createdAt: Date.now(),
  };
  state.wishes.unshift(wish);
  if (authorId) {
    adjustGuestPoints(authorId, 'icebreakers', 25);
  }
  syncAll(`${cleanAuthor} dejó una felicitación para ${state.config.honoreeName}`, cleanAuthor);
  res.json({ wish, state });
});

app.post('/api/wishes/:id/heart', (req, res) => {
  const { guestId } = req.body as { guestId?: string };
  const wish = state.wishes.find((w) => w.id === req.params.id);
  if (!wish) {
    res.status(404).json({ error: 'Mensaje no encontrado.' });
    return;
  }
  const actor = guestId || 'guest-local';
  const idx = wish.heartedBy.indexOf(actor);
  if (idx >= 0) {
    wish.heartedBy.splice(idx, 1);
    wish.hearts = Math.max(0, wish.hearts - 1);
  } else {
    wish.heartedBy.push(actor);
    wish.hearts += 1;
  }
  syncAll();
  res.json({ wish, state });
});

// --- Photo Gallery & Voting Endpoints ---

app.post('/api/photos', (req, res) => {
  const { uploaderId, uploaderName, caption, imageUrl } = req.body as {
    uploaderId?: string;
    uploaderName?: string;
    caption?: string;
    imageUrl?: string;
  };
  const check = validatePhotoUpload(caption || '', imageUrl || '');
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  const cleanUrl = (imageUrl || '').trim();
  const imageCheck = validateImageDataUrl(cleanUrl);
  if (!imageCheck.valid) {
    res.status(400).json({ error: imageCheck.error || 'Formato de imagen no permitido.' });
    return;
  }
  const photo = {
    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    uploaderId: uploaderId || 'anon',
    uploaderName: (uploaderName || 'Invitado').trim().slice(0, 32),
    caption: (caption || '').trim().slice(0, 140),
    imageUrl: cleanUrl,
    votes: 0,
    votedBy: [],
    createdAt: Date.now(),
  };
  state.photos.unshift(photo);
  if (uploaderId) {
    adjustGuestPoints(uploaderId, 'photos', 30);
  }
  syncAll(`${photo.uploaderName} subió una nueva foto a la galería`, photo.uploaderName);
  res.json({ photo, state });
});

app.post('/api/photos/:id/vote', (req, res) => {
  const { guestId } = req.body as { guestId?: string };
  const photo = state.photos.find((p) => p.id === req.params.id);
  if (!photo) {
    res.status(404).json({ error: 'Foto no encontrada.' });
    return;
  }
  const actor = guestId || 'guest-local';
  const idx = photo.votedBy.indexOf(actor);
  if (idx >= 0) {
    photo.votedBy.splice(idx, 1);
    photo.votes = Math.max(0, photo.votes - 1);
    if (photo.uploaderId) {
      adjustGuestPoints(photo.uploaderId, 'photos', -15);
    }
  } else {
    photo.votedBy.push(actor);
    photo.votes += 1;
    if (photo.uploaderId) {
      adjustGuestPoints(photo.uploaderId, 'photos', 15);
    }
  }
  syncAll();
  res.json({ photo, state });
});

// --- Timba: Carreras de Caballos & Ruleta (1 en 10.000 millones) ---

app.post('/api/timba/race/join', (req, res) => {
  const { guestId } = req.body as { guestId?: string };
  if (!guestId) {
    res.status(400).json({ error: 'Únete primero con tu nombre.' });
    return;
  }
  const guest = state.guests.find((g) => g.id === guestId);
  if (!guest) {
    res.status(404).json({ error: 'Invitado no encontrado.' });
    return;
  }
  if (state.horseRace.phase === 'FINISHED') {
    state.horseRace = createDefaultHorseRaceState(state.horseRace.raceId + 1);
  }
  if (state.horseRace.phase === 'RACING') {
    res.status(400).json({ error: 'La carrera ya largó. Espera a que termine esta ronda.' });
    return;
  }
  const existing = state.horseRace.entries.find((e) => e.guestId === guestId);
  if (!existing) {
    const lane = state.horseRace.entries.length + 1;
    const horseName = HORSE_NAMES[(lane - 1) % HORSE_NAMES.length];
    state.horseRace.entries.push({
      guestId: guest.id,
      guestName: guest.name,
      horseName,
      lane,
      avatarColor: guest.avatarColor,
      taps: 0,
      progressPct: 0,
      finishedAt: null,
    });
    syncAll(`🏇 ${guest.name} anotó a "${horseName}" en el carril #${lane}`);
  }
  res.json({ horseRace: state.horseRace, state });
});

app.post('/api/timba/race/start', (_req, res) => {
  if (state.horseRace.entries.length === 0) {
    res.status(400).json({ error: 'Anota al menos 1 caballo antes de largar.' });
    return;
  }
  state.horseRace.phase = 'RACING';
  state.horseRace.startedAt = Date.now();
  state.horseRace.winner = null;
  for (const entry of state.horseRace.entries) {
    entry.taps = 0;
    entry.progressPct = 0;
    entry.finishedAt = null;
  }
  syncAll('🏇 ¡LARGARON! ¡Toca rápido la pantalla para ganar!');
  res.json({ horseRace: state.horseRace, state });
});

app.post('/api/timba/race/tap', (req, res) => {
  const { guestId, taps } = req.body as { guestId?: string; taps?: number };
  if (!guestId) {
    res.status(400).json({ error: 'Únete primero con tu nombre.' });
    return;
  }
  if (state.horseRace.phase !== 'RACING') {
    res.json({ horseRace: state.horseRace, state });
    return;
  }
  const entry = state.horseRace.entries.find((e) => e.guestId === guestId);
  if (!entry) {
    res.status(400).json({ error: 'No estás anotado en esta carrera.' });
    return;
  }
  const safeDelta = Math.max(1, Math.min(8, Math.round(Number(taps) || 1)));
  entry.taps = Math.min(state.horseRace.targetTaps, entry.taps + safeDelta);
  entry.progressPct = computeHorseProgressPct(entry.taps, state.horseRace.targetTaps);

  if (entry.taps >= state.horseRace.targetTaps) {
    const now = Date.now();
    entry.finishedAt = now;
    const durationMs = Math.max(400, now - (state.horseRace.startedAt || now));
    state.horseRace.phase = 'FINISHED';
    state.horseRace.winner = {
      guestId: entry.guestId,
      guestName: entry.guestName,
      horseName: entry.horseName,
      durationMs,
      pointsEarned: HORSE_RACE_WIN_POINTS,
    };

    adjustGuestPoints(entry.guestId, 'challenges', HORSE_RACE_WIN_POINTS);

    const others = state.horseRace.entries
      .filter((e) => e.guestId !== entry.guestId)
      .sort((a, b) => b.taps - a.taps);
    if (others.length > 0 && others[0].taps > 0) {
      adjustGuestPoints(others[0].guestId, 'challenges', HORSE_RACE_RUNNER_UP_POINTS);
    }

    syncAll(
      `🏆 ¡${entry.guestName} (${entry.horseName}) ganó la carrera en ${(durationMs / 1000).toFixed(1)}s! (+${HORSE_RACE_WIN_POINTS} pts)`,
      entry.guestName,
    );
  } else {
    syncAll();
  }

  res.json({ horseRace: state.horseRace, state });
});

app.post('/api/timba/race/reset', (_req, res) => {
  state.horseRace = createDefaultHorseRaceState(state.horseRace.raceId + 1);
  syncAll('Pista lista para una nueva Carrera de Caballos');
  res.json({ horseRace: state.horseRace, state });
});

app.post('/api/timba/roulette/spin', (req, res) => {
  const { guestId, chosenNumbers, bet, adminFavorChosen } = req.body as {
    guestId?: string;
    chosenNumbers?: number[];
    bet?: number;
    adminFavorChosen?: boolean;
  };
  if (!guestId) {
    res.status(400).json({ error: 'Únete primero con tu nombre.' });
    return;
  }
  const guest = state.guests.find((g) => g.id === guestId);
  if (!guest) {
    res.status(404).json({ error: 'Invitado no encontrado.' });
    return;
  }

  const isAdmin = isValidAdminToken(extractBearerToken(req));
  const maxChosen = isAdmin ? ROULETTE_ADMIN_MAX_CHOSEN : ROULETTE_MAX_CHOSEN;
  const useAdminPrivilege = isAdmin && adminFavorChosen !== false;

  const cleanChosen = sanitizeRouletteChosenNumbers(chosenNumbers, maxChosen);
  if (cleanChosen.length === 0) {
    res.status(400).json({ error: 'Elige al menos 1 número (del 0 al 36) para girar.' });
    return;
  }
  if (guest.score < ROULETTE_MIN_BET) {
    res.status(400).json({
      error: `Necesitas al menos ${ROULETTE_MIN_BET} pts ganados para girar la ruleta.`,
    });
    return;
  }
  const safeBet = Math.round(Number(bet));
  if (!Number.isFinite(safeBet) || safeBet < ROULETTE_MIN_BET || safeBet > guest.score) {
    res.status(400).json({
      error: `Elige entre ${ROULETTE_MIN_BET} y ${guest.score} pts para jugar.`,
    });
    return;
  }

  // Exact 1 in 10,000,000,000 miracle probability for guests; authenticated Admin retains selection privilege
  const miracleRoll = crypto.randomInt(0, ROULETTE_MIRACLE_DENOMINATOR);
  const outcome = resolveRouletteOutcome(
    cleanChosen,
    miracleRoll,
    () => crypto.randomInt(0, 1_000_000) / 1_000_000,
    { adminFavorChosen: useAdminPrivilege, maxChosen },
  );

  const pointsDelta = outcome.won ? safeBet * ROULETTE_WIN_MULTIPLIER : -safeBet;
  if (outcome.won) {
    adjustGuestPoints(guest.id, 'challenges', pointsDelta);
  } else {
    deductGuestStake(guest, safeBet);
  }

  const record: RouletteSpinRecord = {
    id: `rlt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    guestId: guest.id,
    guestName: guest.name,
    chosenNumbers: cleanChosen,
    winningNumber: outcome.winningNumber,
    bet: safeBet,
    won: outcome.won,
    pointsDelta,
    createdAt: Date.now(),
  };
  state.rouletteHistory.unshift(record);
  if (state.rouletteHistory.length > 15) {
    state.rouletteHistory = state.rouletteHistory.slice(0, 15);
  }

  schedulePersist();
  const toastMsg = outcome.won
    ? useAdminPrivilege
      ? `🎡 Ruleta: ${guest.name} acertó el ${outcome.winningNumber} y sumó +${pointsDelta} pts`
      : `🤯 ¡MILAGRO (1 en 10.000M)! ${guest.name} acertó el ${outcome.winningNumber} y ganó +${pointsDelta} pts`
    : `🎡 Ruleta: ${guest.name} jugó ${safeBet} pts al ${cleanChosen.join(', ')} y salió el ${outcome.winningNumber}`;

  setTimeout(() => {
    broadcast({ type: 'state:sync', payload: state });
    broadcast({ type: 'toast', payload: { message: toastMsg, actor: guest.name } });
  }, 3300);

  res.json({
    winningNumber: outcome.winningNumber,
    won: outcome.won,
    pointsDelta,
    record,
    state,
  });
});

// --- Confidential Admin-Only Affection Messages ---

app.post('/api/private-messages', async (req, res) => {
  const { senderName, message } = req.body as {
    senderName?: string;
    message?: string;
  };
  const check = validateWishInput(senderName || '', message || '');
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  const cleanSender = (senderName || '').trim().slice(0, 32);
  const cleanMessage = (message || '').trim().slice(0, 600);
  const entry: PrivateMessage = {
    id: `priv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    senderName: cleanSender,
    message: cleanMessage,
    createdAt: Date.now(),
  };
  privateMessages.unshift(entry);
  try {
    await persistPrivateMessages(privateMessages);
    res.json({ ok: true, id: entry.id });
  } catch (err) {
    console.error('Failed to persist private message:', err);
    res.status(500).json({ error: 'No pudimos guardar tu mensaje confidencial.' });
  }
});

app.get('/api/private-messages', requireAdmin, (_req, res) => {
  res.json({ messages: privateMessages });
});

app.delete('/api/private-messages/:id', requireAdmin, async (req, res) => {
  const idx = privateMessages.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Mensaje privado no encontrado.' });
    return;
  }
  privateMessages.splice(idx, 1);
  try {
    await persistPrivateMessages(privateMessages);
    res.json({ ok: true, messages: privateMessages });
  } catch (err) {
    console.error('Failed to update private messages:', err);
    res.status(500).json({ error: 'No se pudo eliminar el mensaje.' });
  }
});

// --- Host Backup & Reset Endpoints ---

app.get('/api/export', requireAdmin, (_req, res) => {
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="fiesta-${state.config.roomCode.toLowerCase()}.json"`,
  );
  res.json({ ...state, privateMessages });
});

app.post('/api/host/reset-party', requireAdmin, async (_req, res) => {
  for (const g of ['hombre', 'mujer'] as GenderKey[]) {
    clearGenderQuizTimer(g);
    state.genderQuizzes[g] = createDefaultGenderQuizRoom(g, getQuestionIdsForGender(g));
  }
  clearDuelTimers();
  state.guests = [];
  state.wishes = [];
  state.photos = [];
  state.icebreakerCompletions = [];
  privateMessages = [];
  await persistPrivateMessages(privateMessages).catch(() => {});
  state.animalGame = {
    mode: 'forehead',
    phase: 'IDLE',
    activeGuestId: null,
    activeGuestName: null,
    currentAnimalId: null,
    questionsUsed: 0,
    maxQuestions: 10,
    lastAnswerYesNo: null,
    pointsEarned: 0,
    roundId: 0,
  };
  state.preguntadosDuel = {
    phase: 'IDLE',
    roundId: 0,
    matchNumber: 0,
    questionNumber: 0,
    totalQuestions: DUEL_MATCH_LENGTH,
    usedQuestionIds: [],
    matchScores: {},
    currentQuestionId: null,
    startedAt: null,
    wrongAttempts: {},
    winner: null,
  };
  state.horseRace = createDefaultHorseRaceState(0);
  state.rouletteHistory = [];
  syncAll('Fiesta reiniciada en cero (bancos de juegos conservados)');
  res.json({ state });
});

// --- Vite Dev / Static Prod Middleware ---

async function startServer() {
  const loaded = await initPartyStore();
  state = loaded.state;
  claimedAdmin = loaded.adminCredential;
  privateMessages = loaded.privateMessages;
  const storageInfo = getStorageStatus();
  console.log(`Persistence ready: mode=${storageInfo.storage}, connected=${storageInfo.connected}`);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Fiesta en Vivo server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Fiesta en Vivo server:', err);
  process.exit(1);
});
