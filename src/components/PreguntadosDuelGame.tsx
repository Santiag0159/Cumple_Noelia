import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Handshake,
  Lightbulb,
  Lock,
  Maximize2,
  Minimize2,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  DuelCategoryKey,
  DuelQuestion,
  Guest,
  IcebreakerCompletion,
  IcebreakerMission,
  PreguntadosDuelState,
} from '../types/party.ts';
import { useHorizontalFullscreen } from '../hooks/useHorizontalFullscreen.ts';
import { DUEL_WRONG_PENALTY, formatRelativeTimeEs } from '../utils/partyLogic.ts';
import { playAlertGo, playSoftTap, playSuccessChime } from '../utils/soundFx.ts';

interface PreguntadosDuelGameProps {
  duel: PreguntadosDuelState;
  duelQuestions: DuelQuestion[];
  guests: Guest[];
  missions: IcebreakerMission[];
  completions: IcebreakerCompletion[];
  currentGuest: Guest | null;
  isAdmin: boolean;
  onRequireJoin: () => void;
  onRequireAdmin: () => void;
  onStartDuel: (mode?: 'next' | 'new_match') => Promise<void>;
  onAnswerDuel: (optionIndex: number) => Promise<{ correct: boolean }>;
  onRevealDuel: () => Promise<void>;
  onFinishMatch: () => Promise<void>;
  onAddDuelQuestion: (payload: {
    category: DuelCategoryKey;
    question: string;
    options: [string, string, string, string];
    correctIndex: number;
  }) => Promise<void>;
  onDeleteDuelQuestion: (questionId: string) => Promise<void>;
  onCompleteMission: (payload: {
    missionId: string;
    metPersonName: string;
    note?: string;
  }) => Promise<void>;
  onAddMission: (payload: {
    title: string;
    description: string;
    points: number;
  }) => Promise<void>;
  onUpdateMission: (
    id: string,
    payload: { title: string; description: string; points: number },
  ) => Promise<void>;
  onDeleteMission: (id: string) => Promise<void>;
}

const DUEL_CATEGORIES: Array<{ key: DuelCategoryKey; emoji: string; accent: string }> = [
  { key: 'Canciones', emoji: '🎵', accent: 'text-fuchsia-700 dark:text-fuchsia-400' },
  { key: 'Historia', emoji: '🏛️', accent: 'text-amber-700 dark:text-amber-400' },
  { key: 'Cultura General', emoji: '🌍', accent: 'text-blue-700 dark:text-blue-400' },
  { key: 'Cine y Series', emoji: '🎬', accent: 'text-rose-700 dark:text-rose-400' },
  { key: 'Ciencia', emoji: '🔬', accent: 'text-emerald-700 dark:text-emerald-400' },
  { key: 'Deportes', emoji: '🏆', accent: 'text-orange-700 dark:text-orange-400' },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const PreguntadosDuelGame: React.FC<PreguntadosDuelGameProps> = ({
  duel,
  duelQuestions,
  guests,
  missions,
  completions,
  currentGuest,
  isAdmin,
  onRequireJoin,
  onRequireAdmin,
  onStartDuel,
  onAnswerDuel,
  onRevealDuel,
  onFinishMatch,
  onAddDuelQuestion,
  onDeleteDuelQuestion,
  onCompleteMission,
  onAddMission,
  onUpdateMission,
  onDeleteMission,
}) => {
  const [adminBankCatFilter, setAdminBankCatFilter] = useState<DuelCategoryKey | ''>('');
  const [duelError, setDuelError] = useState<string | null>(null);
  const [showMaximizeTip, setShowMaximizeTip] = useState(true);
  const {
    stageRef,
    isMaximized,
    forceCssHorizontal,
    horizontalStyle,
    toggleMaximize,
  } = useHorizontalFullscreen();

  // Duel Bank Editor
  const [showDuelBank, setShowDuelBank] = useState(false);
  const [dqCategory, setDqCategory] = useState<DuelCategoryKey>('Canciones');
  const [dqText, setDqText] = useState('');
  const [dqOpts, setDqOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [dqCorrect, setDqCorrect] = useState(0);
  const [dqErr, setDqErr] = useState<string | null>(null);

  // Icebreaker Missions State
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);
  const [metPersonName, setMetPersonName] = useState('');
  const [note, setNote] = useState('');
  const [missionError, setMissionError] = useState<string | null>(null);

  const [showMissionBank, setShowMissionBank] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formPoints, setFormPoints] = useState(45);
  const [bankMsg, setBankMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setShowDuelBank(false);
      setShowMissionBank(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (duel.phase === 'LIVE') {
      playAlertGo();
    } else if (duel.phase === 'ROUND_WON' && duel.winner) {
      playSuccessChime();
    }
  }, [duel.phase, duel.roundId, duel.winner]);

  const currentQuestion = duelQuestions.find((q) => q.id === duel.currentQuestionId) || null;
  const currentCatMeta =
    DUEL_CATEGORIES.find((c) => c.key === currentQuestion?.category) || DUEL_CATEGORIES[2];

  const myWrongAttempt = currentGuest ? duel.wrongAttempts[currentGuest.id] : undefined;
  const wrongGuestIds = Object.keys(duel.wrongAttempts);

  const handleAnswer = async (idx: number) => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    if (duel.phase !== 'LIVE' || myWrongAttempt !== undefined) return;
    setDuelError(null);
    try {
      const res = await onAnswerDuel(idx);
      if (res.correct) playSuccessChime();
      else playSoftTap();
    } catch (err) {
      setDuelError(err instanceof Error ? err.message : 'No se pudo enviar tu respuesta.');
    }
  };

  const handleAddDuelQ = async (e: React.FormEvent) => {
    e.preventDefault();
    setDqErr(null);
    try {
      await onAddDuelQuestion({
        category: dqCategory,
        question: dqText,
        options: dqOpts,
        correctIndex: dqCorrect,
      });
      setDqText('');
      setDqOpts(['', '', '', '']);
      playSuccessChime();
    } catch (err) {
      setDqErr(err instanceof Error ? err.message : 'Completa todos los campos.');
    }
  };

  const handleClaimMission = async (e: React.FormEvent, missionId: string) => {
    e.preventDefault();
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    setMissionError(null);
    try {
      await onCompleteMission({ missionId, metPersonName, note });
      setMetPersonName('');
      setNote('');
      setSelectedMissionId(null);
      playSuccessChime();
    } catch (err) {
      setMissionError(err instanceof Error ? err.message : 'Error al guardar misión.');
    }
  };

  const startEditingMission = (mission: IcebreakerMission) => {
    setEditingId(mission.id);
    setFormTitle(mission.title);
    setFormDesc(mission.description);
    setFormPoints(mission.points);
    setBankMsg(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setFormTitle('');
    setFormDesc('');
    setFormPoints(45);
    setBankMsg(null);
  };

  const handleSaveMissionBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setBankMsg(null);
    try {
      if (editingId) {
        await onUpdateMission(editingId, {
          title: formTitle,
          description: formDesc,
          points: formPoints,
        });
        cancelEditing();
      } else {
        await onAddMission({
          title: formTitle,
          description: formDesc,
          points: formPoints,
        });
        setFormTitle('');
        setFormDesc('');
        setFormPoints(45);
      }
      playSuccessChime();
    } catch (err) {
      setBankMsg(err instanceof Error ? err.message : 'Revisa los datos de la misión.');
    }
  };

  const matchStandings = Object.entries(duel.matchScores || {})
    .map(([gId, pts]) => ({
      guestId: gId,
      name: guests.find((g) => g.id === gId)?.name || 'Invitado',
      pts,
    }))
    .sort((a, b) => b.pts - a.pts);

  const filteredBankQuestions = adminBankCatFilter
    ? duelQuestions.filter((q) => q.category === adminBankCatFilter)
    : duelQuestions;

  const isActiveDuel = duel.phase === 'LIVE' || duel.phase === 'ROUND_WON' || duel.phase === 'SPINNING';

  const duelFullscreenClasses = forceCssHorizontal
    ? 'fixed top-0 left-0 z-50 flex flex-col justify-between overflow-y-auto bg-[#FAF8F5] dark:bg-zinc-950 px-5 py-3'
    : 'fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-[#FAF8F5] dark:bg-zinc-950 p-4 sm:p-8 short-landscape:px-5 short-landscape:py-3';

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Sub-section 1: Preguntados-Style 15-Question Flash WebSocket Duel */}
      <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-8 short-landscape:p-3.5 space-y-4 sm:space-y-5 short-landscape:space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-stone-200 dark:border-zinc-800 pb-3 sm:pb-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-400 sm:text-sm">
              <Zap className="h-4 w-4 shrink-0" />
              <span>15 Flash Aleatorias · Todas las categorías</span>
            </div>
            <h3 className="mt-0.5 text-lg font-semibold text-zinc-900 dark:text-zinc-100 sm:text-2xl">
              Duelo Estilo Preguntados
            </h3>
            <p className={`${isActiveDuel ? 'hidden sm:block' : 'block'} mt-0.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400`}>
              Mezcla Canciones, Historia, Cultura General, Cine, Ciencia y Deportes · Si fallas pierdes -{DUEL_WRONG_PENALTY} pts y sigue abierto.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleMaximize}
              className="flex min-h-[40px] sm:min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 sm:px-3.5 text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap transition-colors"
            >
              <Maximize2 className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              <span>Maximizar</span>
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => setShowDuelBank((p) => !p)}
                className={`flex min-h-[40px] sm:min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 sm:px-4 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                  showDuelBank
                    ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                    : 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200'
                }`}
              >
                <BookOpen className="h-4 w-4" />
                <span className="tabular-nums">Preguntas ({duelQuestions.length})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequireAdmin}
                className="flex min-h-[40px] sm:min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 sm:px-4 text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap"
              >
                <Lock className="h-4 w-4" />
                <span className="tabular-nums">Admin ({duelQuestions.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Gentle non-blocking Maximize Screen Suggestion */}
        {showMaximizeTip && !isMaximized && (
          <div
            role="note"
            className="flex items-center justify-between gap-2.5 rounded-xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-100"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Lightbulb className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="leading-snug">
                <strong>Sugerencia:</strong> Maximiza la pantalla para jugar el Duelo en horizontal y ver las 4 opciones más rápido desde tu celular.
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={toggleMaximize}
                className="min-h-[36px] rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap"
              >
                Maximizar
              </button>
              <button
                type="button"
                onClick={() => setShowMaximizeTip(false)}
                aria-label="Ocultar sugerencia de pantalla completa en Duelo"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Admin Duel Bank */}
        {showDuelBank && isAdmin && (
          <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-4 sm:p-5 space-y-5">
            <form onSubmit={handleAddDuelQ} className="space-y-4 border-b border-stone-200 dark:border-zinc-800 pb-5">
              <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Agregar pregunta al Duelo Preguntados
              </h4>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="dq-cat" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Categoría
                  </label>
                  <select
                    id="dq-cat"
                    value={dqCategory}
                    onChange={(e) => setDqCategory(e.target.value as DuelCategoryKey)}
                    className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                  >
                    {DUEL_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.emoji} {c.key}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="dq-text" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Pregunta
                  </label>
                  <input
                    id="dq-text"
                    type="text"
                    value={dqText}
                    onChange={(e) => setDqText(e.target.value)}
                    placeholder="Ej. ¿Qué tema clásico suena en todas las fiestas?"
                    className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {dqOpts.map((val, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDqCorrect(i)}
                      aria-label={`Correcta ${OPTION_LETTERS[i]}`}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                        dqCorrect === i
                          ? 'bg-emerald-600 text-white'
                          : 'border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {OPTION_LETTERS[i]}
                    </button>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => {
                        const next = [...dqOpts] as [string, string, string, string];
                        next[i] = e.target.value;
                        setDqOpts(next);
                      }}
                      placeholder={`Opción ${OPTION_LETTERS[i]}`}
                      className="w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                ))}
              </div>
              {dqErr && <p className="text-sm font-medium text-rose-700 dark:text-rose-400">{dqErr}</p>}
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>Guardar en Duelo</span>
                </button>
              </div>
            </form>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAdminBankCatFilter('')}
                  className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    adminBankCatFilter === ''
                      ? 'bg-zinc-900 dark:bg-rose-600 text-white'
                      : 'border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  Todas ({duelQuestions.length})
                </button>
                {DUEL_CATEGORIES.map((c) => {
                  const catCount = duelQuestions.filter((q) => q.category === c.key).length;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setAdminBankCatFilter(c.key)}
                      className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        adminBankCatFilter === c.key
                          ? 'bg-zinc-900 dark:bg-rose-600 text-white'
                          : 'border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {c.emoji} {c.key} ({catCount})
                    </button>
                  );
                })}
              </div>

              <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {filteredBankQuestions.map((dq) => (
                  <li
                    key={dq.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                        {dq.category} · Correcta: {OPTION_LETTERS[dq.correctIndex]} ({dq.options[dq.correctIndex]})
                      </p>
                      <p className="mt-0.5 text-sm text-zinc-900 dark:text-zinc-100">{dq.question}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteDuelQuestion(dq.id)}
                      aria-label={`Eliminar pregunta de duelo: ${dq.question}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Horizontal Fullscreen-Capable Duel Stage */}
        <div
          ref={stageRef}
          style={horizontalStyle}
          className={isMaximized ? duelFullscreenClasses : 'space-y-4 short-landscape:space-y-2.5'}
        >
          {isMaximized && (
            <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 border-b border-stone-200 dark:border-zinc-800 pb-1.5 mb-1.5 short-landscape:mb-1.5">
              <span className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                <Zap className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Duelo Preguntados · {duel.questionNumber}/{duel.totalQuestions}</span>
              </span>
              <button
                type="button"
                onClick={toggleMaximize}
                aria-label="Salir de Pantalla Completa"
                className="flex min-h-[34px] sm:min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-800 px-3 py-1 text-xs font-semibold text-white hover:bg-zinc-800 whitespace-nowrap"
              >
                <Minimize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>{forceCssHorizontal ? 'Salir' : 'Salir de Pantalla Completa'}</span>
              </button>
            </div>
          )}

          <div
            className={
              isMaximized
                ? 'mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 sm:p-6 space-y-2 sm:space-y-4'
                : 'space-y-4 short-landscape:space-y-2.5'
            }
          >
            {/* Flash Match Progress Bar when active */}
            {duel.phase !== 'IDLE' && duel.phase !== 'MATCH_OVER' && (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums">
                  <span className="text-zinc-800 dark:text-zinc-200">
                    ⚡ Partida Flash #{duel.matchNumber || 1} · Pregunta {duel.questionNumber} de{' '}
                    {duel.totalQuestions}
                  </span>
                  <div className="flex items-center gap-2">
                    {matchStandings[0] && (
                      <span className="text-amber-700 dark:text-amber-400">
                        Líder: {matchStandings[0].name} ({matchStandings[0].pts} pts)
                      </span>
                    )}
                    {!isMaximized && (
                      <button
                        type="button"
                        onClick={toggleMaximize}
                        aria-label="Maximizar pantalla del Duelo"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-zinc-800">
                  <div
                    className="h-full bg-rose-600 transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        (duel.questionNumber / Math.max(1, duel.totalQuestions)) * 100,
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Active Duel Stage (above controls so mobile sees question & options immediately) */}
            {duel.phase === 'SPINNING' && (
              <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-6 sm:p-7 text-center space-y-2">
                <div className="text-4xl animate-bounce" aria-hidden="true">
                  {currentCatMeta.emoji}
                </div>
                <p className="font-display text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                  Pregunta Flash {duel.questionNumber}/{duel.totalQuestions} · Sorteando...
                </p>
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                  Preparen sus dedos para responder primero
                </p>
              </div>
            )}

            {(duel.phase === 'LIVE' || duel.phase === 'ROUND_WON') && currentQuestion && (
              <div className={isMaximized ? 'space-y-2.5 sm:space-y-3.5' : 'space-y-3.5 sm:space-y-4 short-landscape:space-y-2.5'}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-xs sm:text-sm font-bold ${currentCatMeta.accent}`}>
                    {currentCatMeta.emoji} {currentQuestion.category}
                  </span>
                  {wrongGuestIds.length > 0 && duel.phase === 'LIVE' && (
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {wrongGuestIds.length} fallo(s) · ¡Aún nadie gana esta ronda!
                    </span>
                  )}
                </div>

            {duel.phase === 'ROUND_WON' && (
              <div
                role="status"
                aria-live="polite"
                className={`rounded-2xl border-2 p-4 ${
                  duel.winner
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-950 dark:text-emerald-100'
                    : 'border-stone-300 dark:border-zinc-700 bg-stone-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                }`}
              >
                {duel.winner ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Trophy className="h-6 w-6 shrink-0 text-amber-500" />
                      <div>
                        <p className="text-base font-bold sm:text-lg">
                          ¡{duel.winner.guestName} ganó la pregunta {duel.questionNumber}/{duel.totalQuestions} en{' '}
                          {(duel.winner.reactionMs / 1000).toFixed(1)}s!
                        </p>
                        <p className="text-xs opacity-85">
                          {duel.questionNumber >= duel.totalQuestions
                            ? 'Última pregunta completada · Pasando al podio final...'
                            : 'Siguiente pregunta flash en un instante o pulsa Siguiente.'}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-lg font-bold tabular-nums">
                      +{duel.winner.pointsEarned} pts
                    </span>
                  </div>
                ) : (
                  <p className="text-sm font-semibold">
                    Respuesta revelada.{' '}
                    {duel.questionNumber >= duel.totalQuestions
                      ? 'Cerrando partida flash...'
                      : 'Pasando a la siguiente pregunta flash...'}
                  </p>
                )}
              </div>
            )}

            <h4
              className={`font-display font-semibold leading-snug text-zinc-900 dark:text-zinc-100 ${
                isMaximized
                  ? 'text-base sm:text-2xl'
                  : 'text-lg sm:text-2xl short-landscape:text-base'
              }`}
            >
              {currentQuestion.question}
            </h4>

            {!currentGuest && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                <span>Únete con tu nombre para responder primero.</span>
                <button
                  type="button"
                  onClick={onRequireJoin}
                  className="min-h-[36px] rounded-lg bg-amber-700 px-3 py-1 text-xs font-semibold text-white"
                >
                  Unirme Ahora
                </button>
              </div>
            )}

            <div
              className={
                isMaximized
                  ? 'grid grid-cols-2 gap-2 sm:gap-3'
                  : 'grid gap-2 short-landscape:grid-cols-2 sm:grid-cols-2 sm:gap-3'
              }
            >
              {currentQuestion.options.map((opt, idx) => {
                const isCorrect = idx === currentQuestion.correctIndex;
                const isWonReveal = duel.phase === 'ROUND_WON';
                const iMissedThis = myWrongAttempt === idx;

                let cls =
                  'border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 hover:border-zinc-400 dark:hover:border-zinc-600';
                if (isWonReveal) {
                  if (isCorrect) {
                    cls =
                      'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200';
                  } else {
                    cls =
                      'border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-zinc-500 opacity-70';
                  }
                } else if (iMissedThis) {
                  cls =
                    'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={duel.phase !== 'LIVE' || myWrongAttempt !== undefined}
                    onClick={() => handleAnswer(idx)}
                    className={`flex items-center justify-between gap-2 sm:gap-3 rounded-xl border-2 text-left transition-all ${
                      isMaximized
                        ? 'min-h-[44px] sm:min-h-[54px] px-3 py-2'
                        : 'min-h-[48px] sm:min-h-[54px] short-landscape:min-h-[44px] px-3.5 py-2 sm:px-4 sm:py-2.5 short-landscape:px-3 short-landscape:py-1.5'
                    } ${cls}`}
                  >
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                      <span
                        className={`flex shrink-0 items-center justify-center rounded-lg border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 font-mono text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-200 ${
                          isMaximized ? 'h-7 w-7 sm:h-9 sm:w-9' : 'h-8 w-8 sm:h-9 sm:w-9 short-landscape:h-7 short-landscape:w-7'
                        }`}
                      >
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span
                        className={`font-medium leading-snug ${
                          isMaximized ? 'text-xs sm:text-base' : 'text-sm sm:text-base short-landscape:text-xs'
                        }`}
                      >
                        {opt}
                      </span>
                    </div>
                    {isWonReveal && isCorrect && (
                      <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {iMissedThis && (
                      <XCircle className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {myWrongAttempt !== undefined && duel.phase === 'LIVE' && (
              <p className="text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-400">
                Fallaste esta ronda (-{DUEL_WRONG_PENALTY} pts). Espera a que otro jugador gane o salta a la siguiente flash.
              </p>
            )}

            {duelError && (
              <p className="text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-400">{duelError}</p>
            )}

            {duel.phase === 'LIVE' && !isMaximized && (
              <div className="flex justify-end pt-0.5">
                <button
                  type="button"
                  onClick={() => onRevealDuel()}
                  className="min-h-[38px] rounded-xl border border-stone-300 dark:border-zinc-700 px-3.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800"
                >
                  Revelar Respuesta
                </button>
              </div>
            )}
          </div>
        )}

        {/* MATCH OVER Podium (after 15 flash questions) */}
        {duel.phase === 'MATCH_OVER' && (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/25 p-6 text-center space-y-4">
            <Trophy className="mx-auto h-10 w-10 text-amber-500" />
            <div>
              <h4 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                ¡Partida Flash #{duel.matchNumber} Completada!
              </h4>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                Se jugaron las {duel.totalQuestions} preguntas aleatorias de todas las categorías.
              </p>
            </div>
            {matchStandings.length > 0 ? (
              <ul className="mx-auto max-w-md divide-y divide-stone-200 dark:divide-zinc-800 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-left">
                {matchStandings.slice(0, 5).map((entry, idx) => (
                  <li key={entry.guestId} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      #{idx + 1} · {entry.name}
                    </span>
                    <span className="font-mono font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                      {entry.pts >= 0 ? `+${entry.pts}` : entry.pts} pts
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Nadie sumó puntos en esta partida flash.
              </p>
            )}
          </div>
        )}

        {/* Always-Random Launch Controls */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 ${
            duel.phase === 'LIVE' || duel.phase === 'ROUND_WON'
              ? isMaximized
                ? 'border-t border-stone-200 dark:border-zinc-800 pt-2'
                : 'border-t border-stone-200 dark:border-zinc-800 pt-3.5 sm:pt-4 short-landscape:pt-2.5'
              : ''
          }`}
        >
          <p
            className={`text-xs font-medium text-zinc-500 dark:text-zinc-400 ${
              isMaximized && isActiveDuel ? 'hidden' : 'block short-landscape:hidden'
            }`}
          >
            🎲 Modo siempre aleatorio · 6 categorías mezcladas en 15 preguntas flash sin repetir
          </p>

          <div
            className={`flex flex-wrap items-center gap-2 ${
              isMaximized && isActiveDuel ? 'w-full justify-end' : 'w-full sm:w-auto'
            }`}
          >
            {isMaximized && duel.phase === 'LIVE' && (
              <button
                type="button"
                onClick={() => onRevealDuel()}
                className="min-h-[38px] sm:min-h-[44px] rounded-xl border border-stone-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                Revelar
              </button>
            )}
            {duel.phase === 'ROUND_WON' && duel.questionNumber >= duel.totalQuestions ? (
              <button
                type="button"
                onClick={() => {
                  playSoftTap();
                  onFinishMatch();
                }}
                className="flex min-h-[38px] sm:min-h-[46px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-1.5 text-xs sm:text-sm font-bold text-zinc-950 hover:bg-amber-400 whitespace-nowrap"
              >
                <Trophy className="h-4 w-4" />
                <span>Ver Podio Final (15/15)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playSoftTap();
                  setDuelError(null);
                  onStartDuel(
                    duel.phase === 'IDLE' || duel.phase === 'MATCH_OVER' ? 'new_match' : 'next',
                  );
                }}
                disabled={duel.phase === 'SPINNING'}
                className="flex min-h-[38px] sm:min-h-[46px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 sm:px-5 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60 whitespace-nowrap"
              >
                <Play className="h-4 w-4" />
                <span>
                  {duel.phase === 'SPINNING'
                    ? 'Sorteando...'
                    : duel.phase === 'IDLE' || duel.phase === 'MATCH_OVER'
                      ? 'Iniciar Partida Flash (15 preg.)'
                      : duel.phase === 'ROUND_WON'
                        ? `Siguiente Flash (${duel.questionNumber + 1}/${duel.totalQuestions})`
                        : 'Saltar a Siguiente Flash'}
                </span>
              </button>
            )}
            {duel.phase !== 'IDLE' && duel.phase !== 'MATCH_OVER' && (
              <button
                type="button"
                onClick={() => {
                  playSoftTap();
                  setDuelError(null);
                  onStartDuel('new_match');
                }}
                className="min-h-[38px] sm:min-h-[46px] rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 sm:px-4 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                Reiniciar 1/15
              </button>
            )}
          </div>
        </div>

        {duel.phase === 'IDLE' && (
          <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-5 sm:p-7 text-center space-y-2">
            <Sparkles className="mx-auto h-7 w-7 sm:h-8 sm:w-8 text-rose-600 dark:text-rose-400" />
            <h4 className="font-display text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
              Partida Flash de 15 Preguntas Aleatorias
            </h4>
            <p className="mx-auto max-w-md text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              Todos reciben cada pregunta al mismo instante por WebSocket de un banco verificado de {duelQuestions.length} preguntas. ¡El primero en acertar suma +100 a +130 pts!
            </p>
          </div>
        )}
          </div>
        </div>
      </div>

      {/* Sub-section 2: Refreshed Social Icebreaker Missions */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-zinc-800 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-rose-700 dark:text-rose-400 sm:text-sm">
              <Handshake className="h-4 w-4" />
              <span>Para conocerse mejor</span>
            </div>
            <h3 className="mt-1 text-xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-2xl">
              Misiones Sociales Rompehielos
            </h3>
          </div>
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setShowMissionBank((prev) => !prev)}
              className={`flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                showMissionBank
                  ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                  : 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span className="tabular-nums">Editar Misiones ({missions.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequireAdmin}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap transition-colors"
            >
              <Lock className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
              <span className="tabular-nums">Admin · Misiones ({missions.length})</span>
            </button>
          )}
        </div>

        {showMissionBank && isAdmin && (
          <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900 p-4 sm:p-6 space-y-6">
            <form
              onSubmit={handleSaveMissionBank}
              className="space-y-4 border-b border-stone-200 dark:border-zinc-800 pb-5"
            >
              <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {editingId ? 'Cambiar misión social' : 'Crear nueva misión social'}
              </h4>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="m-title" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Título de la misión
                  </label>
                  <input
                    id="m-title"
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Ej. Encuentra a un fan de Linkin Park"
                    className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label htmlFor="m-pts" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Puntos
                  </label>
                  <input
                    id="m-pts"
                    type="number"
                    min={10}
                    max={300}
                    step={5}
                    value={formPoints}
                    onChange={(e) => setFormPoints(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm font-mono text-zinc-900 dark:text-zinc-100 tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="m-desc" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Descripción para los invitados
                </label>
                <input
                  id="m-desc"
                  type="text"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Explica cómo cumplir esta misión..."
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>
              {bankMsg && <p className="text-sm font-medium text-rose-700 dark:text-rose-400">{bankMsg}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                {editingId && (
                  <button
                    type="button"
                    onClick={cancelEditing}
                    className="min-h-[44px] rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-rose-600 px-5 py-2 text-sm font-semibold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>{editingId ? 'Guardar Cambios' : 'Agregar Misión'}</span>
                </button>
              </div>
            </form>

            <ul className="space-y-2">
              {missions.map((m) => (
                <li
                  key={m.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">{m.title}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-rose-700 dark:text-rose-400 tabular-nums">
                        +{m.points} pts
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{m.description}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditingMission(m)}
                      aria-label={`Editar misión: ${m.title}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMission(m.id)}
                      aria-label={`Eliminar misión: ${m.title}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          {missions.map((mission) => {
            const done = currentGuest
              ? completions.some((c) => c.guestId === currentGuest.id && c.missionId === mission.id)
              : false;
            const isExpanded = selectedMissionId === mission.id;

            return (
              <div
                key={mission.id}
                className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-semibold text-rose-700 dark:text-rose-400">Misión Social</span>
                    <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      +{mission.points} pts
                    </span>
                  </div>
                  <h4 className="mt-1.5 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                    {mission.title}
                  </h4>
                  <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {mission.description}
                  </p>
                </div>

                {done ? (
                  <div className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
                    <Check className="h-4 w-4" />
                    <span>Misión completada</span>
                  </div>
                ) : isExpanded ? (
                  <form
                    onSubmit={(e) => handleClaimMission(e, mission.id)}
                    className="space-y-3 border-t border-stone-200 dark:border-zinc-800 pt-3"
                  >
                    <div>
                      <label htmlFor={`met-${mission.id}`} className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        ¿A quién conociste?
                      </label>
                      <input
                        id={`met-${mission.id}`}
                        type="text"
                        value={metPersonName}
                        onChange={(e) => setMetPersonName(e.target.value)}
                        placeholder="Ej: Santi M, Noe G..."
                        className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label htmlFor={`note-${mission.id}`} className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        ¿Qué descubrieron? (opcional)
                      </label>
                      <input
                        id={`note-${mission.id}`}
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Ej. Misma banda favorita"
                        className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    {missionError && <p className="text-xs text-rose-700 dark:text-rose-400">{missionError}</p>}
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMissionId(null);
                          setMissionError(null);
                        }}
                        className="min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="min-h-[40px] rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Registrar
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentGuest) {
                        onRequireJoin();
                        return;
                      }
                      setSelectedMissionId(mission.id);
                      setMissionError(null);
                    }}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-stone-100 dark:hover:bg-zinc-800"
                  >
                    <Users className="h-4 w-4" />
                    <span>Completar Misión</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {completions.length > 0 && (
          <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Conexiones recientes entre invitados
            </h4>
            <ul className="mt-3 divide-y divide-stone-100 dark:divide-zinc-800">
              {completions.slice(0, 5).map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div className="text-zinc-800 dark:text-zinc-200">
                    <span className="font-semibold">{item.guestName}</span> conoció a{' '}
                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                      {item.metPersonName}
                    </span>
                    {item.note ? (
                      <span className="text-zinc-600 dark:text-zinc-400"> — {item.note}</span>
                    ) : null}
                  </div>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {formatRelativeTimeEs(item.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
