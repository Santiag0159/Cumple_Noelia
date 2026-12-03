import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createInitialPartyState } from './src/data/partySeed.ts';
import {
  getStorageStatus,
  initPartyStore,
  persistAdminCredential,
  scheduleStatePersist,
  type StoredAdminCredential,
} from './src/db/partyStore.ts';
import { validateImageDataUrl } from './src/utils/imageOptimizer.ts';
import {
  calculateReactionPoints,
  calculateTriviaPoints,
  computeWheelSpinRotation,
  resolveAvatarColor,
  validateGuestName,
  validateMissionInput,
  validatePhotoUpload,
  validateWishInput,
} from './src/utils/partyLogic.ts';
import type { AvatarPaletteKey, PartyState, WsServerEvent } from './src/types/party.ts';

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
let duelGoTimeout: ReturnType<typeof setTimeout> | null = null;
let triviaRevealTimeout: ReturnType<typeof setTimeout> | null = null;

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

function addGuestPoints(
  guestId: string,
  category: 'trivia' | 'challenges' | 'icebreakers' | 'photos',
  points: number,
) {
  const guest = state.guests.find((g) => g.id === guestId);
  if (!guest || points === 0) return;
  guest.score = Math.max(0, guest.score + points);
  guest.scoreBreakdown[category] = Math.max(0, guest.scoreBreakdown[category] + points);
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

// --- REST API Routes ---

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
  const { id, name, relation, avatarColor, funFact } = req.body as {
    id?: string;
    name?: string;
    relation?: string;
    avatarColor?: AvatarPaletteKey;
    funFact?: string;
  };
  const check = validateGuestName(name || '');
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  const cleanName = (name || '').trim();
  const cleanRelation = (relation || 'Invitado').trim().slice(0, 40) || 'Invitado';
  const cleanFact = (funFact || '').trim().slice(0, 90);
  const safeColor = resolveAvatarColor(avatarColor, state.guests.length);

  let guest = id ? state.guests.find((g) => g.id === id) : undefined;
  if (!guest) {
    // Check if an identical case-insensitive name exists for quick reconnection from same person
    guest = state.guests.find((g) => g.name.toLowerCase() === cleanName.toLowerCase());
  }

  if (guest) {
    guest.name = cleanName;
    guest.relation = cleanRelation;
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
    relation: cleanRelation,
    avatarColor: safeColor,
    funFact: cleanFact,
    score: 0,
    scoreBreakdown: { trivia: 0, challenges: 0, icebreakers: 0, photos: 0 },
    joinedAt: Date.now(),
    online: true,
  };
  state.guests.push(newGuest);
  syncAll(`${newGuest.name} se unió a la fiesta`, newGuest.name);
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

// --- Trivia Endpoints ---

function startTriviaQuestionAt(index: number) {
  if (triviaRevealTimeout) {
    clearTimeout(triviaRevealTimeout);
    triviaRevealTimeout = null;
  }
  if (index >= state.trivia.questionIds.length) {
    state.trivia.phase = 'FINISHED';
    state.trivia.questionStartedAt = null;
    syncAll('¡Trivia finalizada! Mira el podio en vivo');
    return;
  }
  state.trivia.phase = 'QUESTION';
  state.trivia.currentQuestionIndex = index;
  state.trivia.questionStartedAt = Date.now();
  state.trivia.answers = {};
  const durationMs = state.trivia.durationSec * 1000;
  triviaRevealTimeout = setTimeout(() => {
    if (state.trivia.phase === 'QUESTION' && state.trivia.currentQuestionIndex === index) {
      state.trivia.phase = 'REVEAL';
      syncAll();
    }
  }, durationMs + 500);
  syncAll();
}

app.post('/api/trivia/start', (_req, res) => {
  state.trivia.questionIds = state.questions.map((q) => q.id);
  startTriviaQuestionAt(0);
  res.json({ trivia: state.trivia, state });
});

app.post('/api/trivia/next', (_req, res) => {
  if (state.trivia.phase === 'LOBBY' || state.trivia.phase === 'FINISHED') {
    state.trivia.questionIds = state.questions.map((q) => q.id);
    startTriviaQuestionAt(0);
  } else {
    startTriviaQuestionAt(state.trivia.currentQuestionIndex + 1);
  }
  res.json({ trivia: state.trivia, state });
});

app.post('/api/trivia/reveal', (_req, res) => {
  if (triviaRevealTimeout) {
    clearTimeout(triviaRevealTimeout);
    triviaRevealTimeout = null;
  }
  if (state.trivia.phase === 'QUESTION') {
    state.trivia.phase = 'REVEAL';
    syncAll();
  }
  res.json({ trivia: state.trivia, state });
});

app.post('/api/trivia/answer', (req, res) => {
  const { guestId, optionIndex } = req.body as { guestId?: string; optionIndex?: number };
  if (!guestId || typeof optionIndex !== 'number') {
    res.status(400).json({ error: 'Datos de respuesta incompletos.' });
    return;
  }
  const guest = state.guests.find((g) => g.id === guestId);
  if (!guest) {
    res.status(404).json({ error: 'Únete primero con tu nombre para sumar puntos.' });
    return;
  }
  if (state.trivia.phase !== 'QUESTION' || !state.trivia.questionStartedAt) {
    res.status(400).json({ error: 'Esta pregunta ya cerró.' });
    return;
  }
  if (state.trivia.answers[guestId]) {
    res.json({ alreadyAnswered: true, answer: state.trivia.answers[guestId], state });
    return;
  }

  const currentQId = state.trivia.questionIds[state.trivia.currentQuestionIndex];
  const question = state.questions.find((q) => q.id === currentQId);
  if (!question) {
    res.status(404).json({ error: 'Pregunta no encontrada.' });
    return;
  }

  const now = Date.now();
  const elapsedMs = now - state.trivia.questionStartedAt;
  const durationMs = state.trivia.durationSec * 1000;
  const isCorrect = optionIndex === question.correctIndex;
  const pointsEarned = calculateTriviaPoints(question.points, elapsedMs, durationMs, isCorrect);

  state.trivia.answers[guestId] = {
    guestId,
    optionIndex,
    answeredAt: now,
    isCorrect,
    pointsEarned,
  };

  if (pointsEarned > 0) {
    addGuestPoints(guestId, 'trivia', pointsEarned);
  }

  syncAll();
  res.json({ answer: state.trivia.answers[guestId], state });
});

app.post('/api/trivia/add-question', requireAdmin, (req, res) => {
  const { category, question, options, correctIndex, points } = req.body as {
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
  const newQ = {
    id: `q-custom-${Date.now()}`,
    category: (category || `Sobre ${state.config.honoreeName}`).trim().slice(0, 32),
    question: question.trim().slice(0, 180),
    options: options.map((o) => o.trim().slice(0, 80)) as [string, string, string, string],
    correctIndex: typeof correctIndex === 'number' && correctIndex >= 0 && correctIndex < 4 ? correctIndex : 0,
    points: typeof points === 'number' ? Math.max(50, Math.min(300, points)) : 120,
  };
  state.questions.unshift(newQ);
  state.trivia.questionIds = state.questions.map((q) => q.id);
  syncAll(`Nueva pregunta agregada: "${newQ.category}"`);
  res.json({ question: newQ, state });
});

app.delete('/api/trivia/questions/:id', requireAdmin, (req, res) => {
  if (state.questions.length <= 1) {
    res.status(400).json({ error: 'Debe quedar al menos 1 pregunta en la trivia.' });
    return;
  }
  const idx = state.questions.findIndex((q) => q.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Pregunta no encontrada.' });
    return;
  }
  state.questions.splice(idx, 1);
  state.trivia.questionIds = state.questions.map((q) => q.id);
  if (state.trivia.currentQuestionIndex >= state.trivia.questionIds.length) {
    state.trivia.currentQuestionIndex = 0;
    state.trivia.phase = 'LOBBY';
    state.trivia.questionStartedAt = null;
  }
  syncAll('Pregunta eliminada del banco');
  res.json({ state });
});

// --- Wheel of Challenges Endpoints ---

app.post('/api/wheel/spin', (req, res) => {
  const { guestId } = req.body as { guestId?: string };
  if (state.wheelChallenges.length === 0) {
    res.status(400).json({ error: 'No hay retos en la ruleta.' });
    return;
  }
  const targetIndex = Math.floor(Math.random() * state.wheelChallenges.length);
  const selected = state.wheelChallenges[targetIndex];
  const nextRotation = computeWheelSpinRotation(
    state.wheel.targetRotation,
    targetIndex,
    state.wheelChallenges.length,
    5,
  );
  const guest = guestId ? state.guests.find((g) => g.id === guestId) : undefined;

  state.wheel = {
    isSpinning: true,
    selectedChallengeId: selected.id,
    targetRotation: nextRotation,
    activeGuestId: guest?.id || null,
    activeGuestName: guest?.name || null,
    completedBy: [],
    lastUpdatedAt: Date.now(),
  };

  syncAll();

  setTimeout(() => {
    if (state.wheel.selectedChallengeId === selected.id && state.wheel.isSpinning) {
      state.wheel.isSpinning = false;
      syncAll(`¡La ruleta cayó en "${selected.title}"!`);
    }
  }, 3800);

  res.json({ wheel: state.wheel, challenge: selected, state });
});

app.post('/api/wheel/complete', (req, res) => {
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
  const challenge = state.wheelChallenges.find((c) => c.id === state.wheel.selectedChallengeId);
  if (!challenge) {
    res.status(400).json({ error: 'Gira la ruleta primero.' });
    return;
  }
  if (state.wheel.completedBy.includes(guestId)) {
    res.json({ alreadyClaimed: true, state });
    return;
  }
  state.wheel.completedBy.push(guestId);
  state.wheel.isSpinning = false;
  addGuestPoints(guestId, 'challenges', challenge.points);
  syncAll(`${guest.name} completó "${challenge.title}" (+${challenge.points} pts)`, guest.name);
  res.json({ pointsEarned: challenge.points, state });
});

app.post('/api/wheel/add-challenge', requireAdmin, (req, res) => {
  const { title, category, prompt, points } = req.body as {
    title?: string;
    category?: string;
    prompt?: string;
    points?: number;
  };
  if (!title || title.trim().length < 3 || !prompt || prompt.trim().length < 6) {
    res.status(400).json({ error: 'Escribe un título y descripción para el reto.' });
    return;
  }
  const palette = ['#E11D48', '#D97706', '#0F766E', '#1D4ED8', '#9333EA', '#047857'];
  const newChallenge = {
    id: `w-${Date.now()}`,
    title: title.trim().slice(0, 28),
    category: (category || 'Personalizado').trim().slice(0, 24),
    prompt: prompt.trim().slice(0, 180),
    points: typeof points === 'number' ? Math.max(25, Math.min(200, points)) : 75,
    color: palette[state.wheelChallenges.length % palette.length],
  };
  state.wheelChallenges.push(newChallenge);
  syncAll(`Nuevo reto añadido a la ruleta: "${newChallenge.title}"`);
  res.json({ challenge: newChallenge, state });
});

app.delete('/api/wheel/challenges/:id', requireAdmin, (req, res) => {
  if (state.wheelChallenges.length <= 2) {
    res.status(400).json({ error: 'La ruleta necesita al menos 2 desafíos.' });
    return;
  }
  const idx = state.wheelChallenges.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Desafío no encontrado.' });
    return;
  }
  state.wheelChallenges.splice(idx, 1);
  if (state.wheel.selectedChallengeId === req.params.id) {
    state.wheel.selectedChallengeId = null;
  }
  syncAll('Desafío eliminado de la ruleta');
  res.json({ state });
});

// --- Icebreaker Missions & Reaction Duel ---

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
  addGuestPoints(guestId, 'icebreakers', mission.points);
  syncAll(`${guest.name} conectó con ${completion.metPersonName} (+${mission.points} pts)`, guest.name);
  res.json({ completion, state });
});

app.post('/api/duel/start', (_req, res) => {
  if (duelGoTimeout) {
    clearTimeout(duelGoTimeout);
    duelGoTimeout = null;
  }
  const nextRound = state.reactionDuel.roundId + 1;
  state.reactionDuel = {
    phase: 'WAITING',
    goAt: null,
    roundId: nextRound,
    winners: [],
  };
  syncAll('¡Duelo Relámpago iniciado! Preparen sus dedos...');

  const delayMs = 1700 + Math.floor(Math.random() * 1600);
  duelGoTimeout = setTimeout(() => {
    if (state.reactionDuel.roundId === nextRound && state.reactionDuel.phase === 'WAITING') {
      state.reactionDuel.phase = 'GO';
      state.reactionDuel.goAt = Date.now();
      syncAll();
    }
  }, delayMs);

  res.json({ reactionDuel: state.reactionDuel, state });
});

app.post('/api/duel/tap', (req, res) => {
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
  if (state.reactionDuel.phase !== 'GO' || !state.reactionDuel.goAt) {
    res.status(400).json({ error: '¡Aún no es momento de pulsar! Espera la señal verde.' });
    return;
  }
  if (state.reactionDuel.winners.some((w) => w.guestId === guestId)) {
    res.json({ alreadyTapped: true, state });
    return;
  }

  const reactionMs = Math.max(40, Date.now() - state.reactionDuel.goAt);
  const rankIdx = state.reactionDuel.winners.length;
  const pointsEarned = calculateReactionPoints(rankIdx);

  state.reactionDuel.winners.push({
    guestId,
    guestName: guest.name,
    reactionMs,
    pointsEarned,
  });
  addGuestPoints(guestId, 'challenges', pointsEarned);

  if (state.reactionDuel.winners.length >= Math.min(3, Math.max(1, state.guests.length))) {
    state.reactionDuel.phase = 'RESULTS';
  }
  syncAll(`${guest.name} reaccionó en ${reactionMs} ms (+${pointsEarned} pts)`, guest.name);
  res.json({ reactionMs, pointsEarned, state });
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
    addGuestPoints(authorId, 'icebreakers', 25);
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
    addGuestPoints(uploaderId, 'photos', 30);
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
      addGuestPoints(photo.uploaderId, 'photos', -15);
    }
  } else {
    photo.votedBy.push(actor);
    photo.votes += 1;
    if (photo.uploaderId) {
      addGuestPoints(photo.uploaderId, 'photos', 15);
    }
  }
  syncAll();
  res.json({ photo, state });
});

// --- Host Backup & Reset Endpoints ---

app.get('/api/export', requireAdmin, (_req, res) => {
  res.setHeader('Content-Disposition', `attachment; filename="fiesta-${state.config.roomCode.toLowerCase()}.json"`);
  res.json(state);
});

app.post('/api/host/reset-party', requireAdmin, (_req, res) => {
  state.guests = [];
  state.wishes = [];
  state.photos = [];
  state.icebreakerCompletions = [];
  state.trivia = {
    phase: 'LOBBY',
    currentQuestionIndex: 0,
    questionStartedAt: null,
    durationSec: state.trivia.durationSec,
    answers: {},
    questionIds: state.questions.map((q) => q.id),
  };
  state.wheel = {
    isSpinning: false,
    selectedChallengeId: null,
    targetRotation: 0,
    activeGuestId: null,
    activeGuestName: null,
    completedBy: [],
    lastUpdatedAt: Date.now(),
  };
  state.reactionDuel = {
    phase: 'IDLE',
    goAt: null,
    roundId: 0,
    winners: [],
  };
  syncAll('Fiesta reiniciada en cero (banco de juegos conservado)');
  res.json({ state });
});

// --- Vite Dev / Static Prod Middleware ---

async function startServer() {
  const loaded = await initPartyStore();
  state = loaded.state;
  claimedAdmin = loaded.adminCredential;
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
