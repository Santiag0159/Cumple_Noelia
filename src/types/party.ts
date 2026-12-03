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
  category: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  points: number;
}

export interface TriviaAnswerRecord {
  guestId: string;
  optionIndex: number;
  answeredAt: number;
  isCorrect: boolean;
  pointsEarned: number;
}

export type TriviaPhase = 'LOBBY' | 'QUESTION' | 'REVEAL' | 'FINISHED';

export interface TriviaState {
  phase: TriviaPhase;
  currentQuestionIndex: number;
  questionStartedAt: number | null;
  durationSec: number;
  answers: Record<string, TriviaAnswerRecord>;
  questionIds: string[];
}

export interface WheelChallenge {
  id: string;
  title: string;
  category: string;
  prompt: string;
  points: number;
  color: string;
}

export interface WheelSpinState {
  isSpinning: boolean;
  selectedChallengeId: string | null;
  targetRotation: number;
  activeGuestId: string | null;
  activeGuestName: string | null;
  completedBy: string[];
  lastUpdatedAt: number;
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

export type DuelPhase = 'IDLE' | 'WAITING' | 'GO' | 'RESULTS';

export interface DuelWinner {
  guestId: string;
  guestName: string;
  reactionMs: number;
  pointsEarned: number;
}

export interface ReactionDuelState {
  phase: DuelPhase;
  goAt: number | null;
  roundId: number;
  winners: DuelWinner[];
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

export interface PartyState {
  config: PartyConfig;
  guests: Guest[];
  questions: TriviaQuestion[];
  trivia: TriviaState;
  wheelChallenges: WheelChallenge[];
  wheel: WheelSpinState;
  icebreakerMissions: IcebreakerMission[];
  icebreakerCompletions: IcebreakerCompletion[];
  reactionDuel: ReactionDuelState;
  wishes: WishMessage[];
  photos: PartyPhoto[];
}

export type WsServerEvent =
  | { type: 'state:sync'; payload: PartyState }
  | { type: 'toast'; payload: { message: string; actor?: string } };
