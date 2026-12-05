export type AvatarPaletteKey =
  | 'rose'
  | 'coral'
  | 'amber'
  | 'gold'
  | 'emerald'
  | 'teal'
  | 'cyan'
  | 'cobalt'
  | 'indigo'
  | 'plum'
  | 'fuchsia'
  | 'slate';

export type GenderKey = 'hombre' | 'mujer';

export interface AdminStatus {
  mode: 'env' | 'claim' | 'claimed';
  isAdmin: boolean;
}

export interface ScoreBreakdown {
  trivia: number;
  challenges: number;
  icebreakers: number;
  photos: number;
}

export interface Guest {
  id: string;
  name: string;
  gender: GenderKey;
  relation: string;
  avatarColor: AvatarPaletteKey;
  funFact: string;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  joinedAt: number;
  online: boolean;
}

export interface TriviaQuestion {
  id: string;
  targetGender: GenderKey;
  category: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  points: number;
}

export interface GenderQuizStopResult {
  guestId: string;
  guestName: string;
  optionIndex: number;
  isCorrect: boolean;
  pointsDelta: number;
  stoppedAt: number;
}

export type GenderQuizPhase = 'LOBBY' | 'QUESTION' | 'STOP_REVEAL' | 'FINISHED';

export interface GenderQuizRoomState {
  gender: GenderKey;
  phase: GenderQuizPhase;
  currentQuestionIndex: number;
  questionStartedAt: number | null;
  durationSec: number;
  selections: Record<string, number>;
  skippedBy: string[];
  stoppedBy: GenderQuizStopResult | null;
  questionIds: string[];
}

export interface AnimalCard {
  id: string;
  name: string;
  emoji: string;
  hint: string;
}

export type AnimalGameMode = 'forehead' | 'reverse';
export type AnimalRoundPhase = 'IDLE' | 'PLAYING' | 'WON' | 'LOST' | 'OUT_OF_QUESTIONS';

export interface AnimalGameState {
  mode: AnimalGameMode;
  phase: AnimalRoundPhase;
  activeGuestId: string | null;
  activeGuestName: string | null;
  currentAnimalId: string | null;
  questionsUsed: number;
  maxQuestions: number;
  lastAnswerYesNo: 'yes' | 'no' | null;
  pointsEarned: number;
  roundId: number;
}

export type DuelCategoryKey =
  | 'Canciones'
  | 'Historia'
  | 'Cultura General'
  | 'Cine y Series'
  | 'Ciencia'
  | 'Deportes';

export interface DuelQuestion {
  id: string;
  category: DuelCategoryKey;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  points: number;
}

export type PreguntadosDuelPhase = 'IDLE' | 'SPINNING' | 'LIVE' | 'ROUND_WON' | 'MATCH_OVER';

export interface PreguntadosDuelState {
  phase: PreguntadosDuelPhase;
  roundId: number;
  matchNumber: number;
  questionNumber: number;
  totalQuestions: number;
  usedQuestionIds: string[];
  matchScores: Record<string, number>;
  currentQuestionId: string | null;
  startedAt: number | null;
  wrongAttempts: Record<string, number>;
  winner: {
    guestId: string;
    guestName: string;
    reactionMs: number;
    pointsEarned: number;
    optionIndex: number;
  } | null;
}

export interface IcebreakerMission {
  id: string;
  title: string;
  description: string;
  points: number;
}

export interface IcebreakerCompletion {
  id: string;
  missionId: string;
  guestId: string;
  guestName: string;
  metPersonName: string;
  note: string;
  createdAt: number;
}

export interface WishMessage {
  id: string;
  authorId: string;
  authorName: string;
  relation: string;
  message: string;
  hearts: number;
  heartedBy: string[];
  createdAt: number;
}

export interface PrivateMessage {
  id: string;
  senderName: string;
  message: string;
  createdAt: number;
}

export interface PartyPhoto {
  id: string;
  uploaderId: string;
  uploaderName: string;
  caption: string;
  imageUrl: string;
  votes: number;
  votedBy: string[];
  createdAt: number;
}

export interface PartyConfig {
  honoreeName: string;
  partyTitle: string;
  welcomeNote: string;
  roomCode: string;
}

export type HorseRacePhase = 'LOBBY' | 'RACING' | 'FINISHED';

export interface HorseRaceEntry {
  guestId: string;
  guestName: string;
  horseName: string;
  lane: number;
  avatarColor: AvatarPaletteKey;
  taps: number;
  progressPct: number;
  finishedAt: number | null;
}

export interface HorseRaceState {
  phase: HorseRacePhase;
  raceId: number;
  targetTaps: number;
  startedAt: number | null;
  entries: HorseRaceEntry[];
  winner: {
    guestId: string;
    guestName: string;
    horseName: string;
    durationMs: number;
    pointsEarned: number;
  } | null;
}

export interface RouletteSpinRecord {
  id: string;
  guestId: string;
  guestName: string;
  chosenNumbers: number[];
  winningNumber: number;
  bet: number;
  won: boolean;
  pointsDelta: number;
  createdAt: number;
}

export interface PartyState {
  config: PartyConfig;
  guests: Guest[];
  questions: TriviaQuestion[];
  genderQuizzes: Record<GenderKey, GenderQuizRoomState>;
  animalCards: AnimalCard[];
  animalGame: AnimalGameState;
  duelQuestions: DuelQuestion[];
  preguntadosDuel: PreguntadosDuelState;
  icebreakerMissions: IcebreakerMission[];
  icebreakerCompletions: IcebreakerCompletion[];
  wishes: WishMessage[];
  photos: PartyPhoto[];
  horseRace: HorseRaceState;
  rouletteHistory: RouletteSpinRecord[];
}

export type WsServerEvent =
  | { type: 'state:sync'; payload: PartyState }
  | { type: 'toast'; payload: { message: string; actor?: string } };
