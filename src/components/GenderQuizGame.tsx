import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Hand,
  Lightbulb,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { GenderKey, GenderQuizRoomState, Guest, TriviaQuestion } from '../types/party.ts';
import { useHorizontalFullscreen } from '../hooks/useHorizontalFullscreen.ts';
import { GENDER_OPTIONS, getGenderRoomLabel } from '../utils/partyLogic.ts';
import { playAlertGo, playSoftTap, playSuccessChime } from '../utils/soundFx.ts';

interface GenderQuizGameProps {
  genderQuizzes: Record<GenderKey, GenderQuizRoomState>;
  questions: TriviaQuestion[];
  guests: Guest[];
  currentGuest: Guest | null;
  honoreeName: string;
  isAdmin: boolean;
  onRequireJoin: () => void;
  onRequireAdmin: () => void;
  onStart: (gender: GenderKey) => Promise<void>;
  onNext: (gender: GenderKey) => Promise<void>;
  onSelectOption: (optionIndex: number) => Promise<void>;
  onSkip: () => Promise<void>;
  onStop: () => Promise<unknown>;
  onAddQuestion: (payload: {
    targetGender: GenderKey;
    category: string;
    question: string;
    options: [string, string, string, string];
    correctIndex: number;
  }) => Promise<void>;
  onDeleteQuestion: (questionId: string) => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const GenderQuizGame: React.FC<GenderQuizGameProps> = ({
  genderQuizzes,
  questions,
  guests,
  currentGuest,
  honoreeName,
  isAdmin,
  onRequireJoin,
  onRequireAdmin,
  onStart,
  onNext,
  onSelectOption,
  onSkip,
  onStop,
  onAddQuestion,
  onDeleteQuestion,
}) => {
  const [viewedGender, setViewedGender] = useState<GenderKey>(currentGuest?.gender || 'hombre');
  const [secondsLeft, setSecondsLeft] = useState<number>(10);
  const [showBank, setShowBank] = useState(false);
  const [bankTargetGender, setBankTargetGender] = useState<GenderKey>(
    currentGuest?.gender || 'hombre',
  );
  const [newCategory, setNewCategory] = useState('Maquillaje');
  const [newQuestion, setNewQuestion] = useState('');
  const [newOpts, setNewOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [newCorrectIdx, setNewCorrectIdx] = useState(0);
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [bankError, setBankError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showMaximizeTip, setShowMaximizeTip] = useState(true);
  const {
    stageRef,
    isMaximized,
    forceCssHorizontal,
    horizontalStyle,
    toggleMaximize,
  } = useHorizontalFullscreen();

  useEffect(() => {
    if (currentGuest?.gender) {
      setViewedGender(currentGuest.gender);
      setBankTargetGender(currentGuest.gender);
    }
  }, [currentGuest?.gender]);

  useEffect(() => {
    if (!isAdmin) setShowBank(false);
  }, [isAdmin]);

  const room = genderQuizzes[viewedGender] || genderQuizzes.hombre;
  const isMyGenderRoom = currentGuest?.gender === viewedGender;
  const roomGuests = guests.filter((g) => g.gender === viewedGender);
  const roomQuestions = questions.filter((q) => q.targetGender === viewedGender);
  const bankQuestions = questions.filter((q) => q.targetGender === bankTargetGender);

  useEffect(() => {
    if (room.phase !== 'QUESTION' || !room.questionStartedAt) {
      setSecondsLeft(room.durationSec);
      return;
    }
    const tick = () => {
      const elapsed = (Date.now() - (room.questionStartedAt || Date.now())) / 1000;
      const rem = Math.max(0, Math.ceil(room.durationSec - elapsed));
      setSecondsLeft(rem);
    };
    tick();
    const id = setInterval(tick, 150);
    return () => clearInterval(id);
  }, [room.phase, room.questionStartedAt, room.durationSec]);

  useEffect(() => {
    if (room.phase === 'STOP_REVEAL' && room.stoppedBy) {
      if (room.stoppedBy.isCorrect) {
        playSuccessChime();
      } else {
        playAlertGo();
      }
    }
  }, [room.phase, room.stoppedBy]);

  const currentQuestionId = room.questionIds[room.currentQuestionIndex];
  const currentQuestion =
    roomQuestions.find((q) => q.id === currentQuestionId) || roomQuestions[0] || questions[0];
  const mySelection = currentGuest ? room.selections[currentGuest.id] : undefined;
  const hasSkipped = currentGuest ? room.skippedBy.includes(currentGuest.id) : false;

  const handleSelectOption = async (idx: number) => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    if (!isMyGenderRoom) {
      setViewedGender(currentGuest.gender);
      return;
    }
    if (room.phase !== 'QUESTION') return;
    setActionError(null);
    playSoftTap();
    try {
      await onSelectOption(idx);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo marcar tu opción.');
    }
  };

  const handleStopPress = async () => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    if (!isMyGenderRoom) {
      setViewedGender(currentGuest.gender);
      return;
    }
    if (typeof mySelection !== 'number') {
      setActionError('Selecciona primero una opción (A-D) antes de apretar STOP.');
      return;
    }
    setActionError(null);
    try {
      await onStop();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo ejecutar STOP.');
    }
  };

  const handleSkipPress = async () => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    if (!isMyGenderRoom) {
      setViewedGender(currentGuest.gender);
      return;
    }
    setActionError(null);
    playSoftTap();
    try {
      await onSkip();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo saltear la pregunta.');
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    try {
      await onAddQuestion({
        targetGender: bankTargetGender,
        category: newCategory,
        question: newQuestion,
        options: newOpts,
        correctIndex: newCorrectIdx,
      });
      setNewQuestion('');
      setNewOpts(['', '', '', '']);
      playSuccessChime();
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : 'Verifica todos los campos.');
    }
  };

  const handleDelete = async (id: string) => {
    setBankError(null);
    try {
      await onDeleteQuestion(id);
      playSoftTap();
    } catch (err) {
      setBankError(err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  };

  const progressPct =
    room.phase === 'QUESTION'
      ? Math.max(0, Math.min(100, (secondsLeft / room.durationSec) * 100))
      : 0;

  const isLiveRound = room.phase === 'QUESTION' || room.phase === 'STOP_REVEAL';

  const stageClasses = forceCssHorizontal
    ? 'fixed top-0 left-0 z-50 flex flex-col justify-between overflow-y-auto bg-[#FAF8F5] dark:bg-zinc-950 px-5 py-3'
    : isMaximized
      ? 'fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-[#FAF8F5] dark:bg-zinc-950 p-4 sm:p-8 short-landscape:px-5 short-landscape:py-3'
      : 'rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-8 short-landscape:p-3.5 space-y-4 sm:space-y-5 short-landscape:space-y-2.5';

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header + Admin Bank Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-stone-200 dark:border-zinc-800 pb-3 sm:pb-4">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 sm:text-2xl">
            Quiz Cruzado por Género (10s · STOP)
          </h3>
          <p className={`${isLiveRound ? 'hidden sm:block' : 'block'} mt-0.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400`}>
            Hombres responden sobre temas femeninos y Mujeres sobre temas masculinos · Cambia, saltea o grita STOP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleMaximize}
            className="flex min-h-[40px] sm:min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 sm:px-3.5 text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap transition-colors"
          >
            <Maximize2 className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            <span>Maximizar</span>
          </button>

          {isAdmin ? (
            <button
              type="button"
              onClick={() => setShowBank((prev) => !prev)}
              className={`flex min-h-[40px] sm:min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 sm:px-4 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                showBank
                  ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                  : 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span className="tabular-nums">Banco ({questions.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequireAdmin}
              className="flex min-h-[40px] sm:min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 sm:px-4 text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap transition-colors"
            >
              <Lock className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
              <span className="tabular-nums">Admin ({questions.length})</span>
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
              <strong>Sugerencia:</strong> Maximiza la pantalla para jugar en horizontal y ver cada pregunta y las 4 opciones más cómodo desde tu celular.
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
              aria-label="Ocultar sugerencia de pantalla completa"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Gender Room Switcher (2 Rooms — compact grid on mobile) */}
      <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
        {GENDER_OPTIONS.map((opt) => {
          const isSelected = viewedGender === opt.key;
          const isOwn = currentGuest?.gender === opt.key;
          const count = guests.filter((g) => g.gender === opt.key).length;
          const rState = genderQuizzes[opt.key];
          const topicHint =
            opt.key === 'hombre' ? 'Temas femeninos' : 'Temas masculinos';
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                setViewedGender(opt.key);
                setBankTargetGender(opt.key);
                setActionError(null);
              }}
              className={`flex min-h-[50px] sm:min-h-[58px] items-center justify-between gap-1.5 sm:gap-2 rounded-xl border-2 px-3 py-2 sm:px-4 sm:py-2.5 text-left transition-colors ${
                isSelected
                  ? 'border-rose-600 bg-rose-50/70 dark:bg-rose-950/35 text-zinc-950 dark:text-white'
                  : 'border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1 text-xs sm:text-sm font-semibold">
                  <span className="truncate">{opt.roomLabel}</span>
                  {isOwn && (
                    <span className="text-[11px] sm:text-xs font-medium text-rose-700 dark:text-rose-400">
                      (Tu sala)
                    </span>
                  )}
                </div>
                <p className="text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {topicHint}
                  <span className="hidden sm:inline">
                    {' · '}
                    {rState?.phase === 'QUESTION'
                      ? 'En vivo ahora'
                      : rState?.phase === 'STOP_REVEAL'
                        ? 'Resultado en pantalla'
                        : 'Lista para jugar'}
                  </span>
                </p>
              </div>
              <span className="flex items-center gap-1 font-mono text-xs font-semibold text-zinc-700 dark:text-zinc-300 tabular-nums shrink-0">
                <Users className="h-3.5 w-3.5" />
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Admin Question Bank Editor */}
      {showBank && isAdmin && (
        <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900 p-4 sm:p-6 space-y-6">
          <form
            onSubmit={handleAddSubmit}
            className="space-y-4 border-b border-stone-200 dark:border-zinc-800 pb-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Agregar nueva pregunta
              </h4>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-200/80 dark:bg-zinc-800 p-1">
                {GENDER_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setBankTargetGender(opt.key);
                      setNewCategory(opt.key === 'hombre' ? 'Maquillaje' : 'Fútbol');
                    }}
                    className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      bankTargetGender === opt.key
                        ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {opt.roomLabel}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {bankTargetGender === 'hombre'
                ? 'Editando preguntas para Hombres (sobre temas femeninos).'
                : 'Editando preguntas para Mujeres (sobre temas masculinos).'}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="q-cat"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Categoría
                </label>
                <input
                  id="q-cat"
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="q-text"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Pregunta
                </label>
                <input
                  id="q-text"
                  type="text"
                  value={newQuestion}
                  onChange={(e) => setNewQuestion(e.target.value)}
                  placeholder={
                    bankTargetGender === 'hombre'
                      ? 'Ej. ¿Para qué sirve el contorno en maquillaje?'
                      : `Ej. ¿Cuántos jugadores tiene un equipo de fútbol en cancha? (fiesta de ${honoreeName})`
                  }
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {newOpts.map((optVal, i) => (
                <div key={i} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewCorrectIdx(i)}
                    aria-label={`Marcar opción ${OPTION_LETTERS[i]} como correcta`}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                      newCorrectIdx === i
                        ? 'bg-emerald-600 text-white'
                        : 'border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {OPTION_LETTERS[i]}
                  </button>
                  <input
                    type="text"
                    value={optVal}
                    onChange={(e) => {
                      const next = [...newOpts] as [string, string, string, string];
                      next[i] = e.target.value;
                      setNewOpts(next);
                    }}
                    placeholder={`Opción ${OPTION_LETTERS[i]}`}
                    className="w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />
                </div>
              ))}
            </div>
            {formMsg && (
              <p className="text-sm font-medium text-rose-700 dark:text-rose-400">{formMsg}</p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Toca la letra (A-D) en verde para marcar la respuesta correcta
              </span>
              <button
                type="submit"
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 dark:hover:bg-rose-700"
              >
                <Plus className="h-4 w-4" />
                <span>Guardar en {getGenderRoomLabel(bankTargetGender)}</span>
              </button>
            </div>
          </form>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Preguntas en {getGenderRoomLabel(bankTargetGender)} ({bankQuestions.length})
              </h4>
              {bankError && (
                <span className="text-xs font-medium text-rose-700 dark:text-rose-400">
                  {bankError}
                </span>
              )}
            </div>
            <ul className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {bankQuestions.map((q, idx) => (
                <li
                  key={q.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                        #{idx + 1}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-rose-700 dark:text-rose-400">{q.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        Correcta: {OPTION_LETTERS[q.correctIndex]} ({q.options[q.correctIndex]})
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {q.question}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(q.id)}
                    aria-label={`Eliminar pregunta: ${q.question}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-rose-300 dark:hover:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Spectator Notice when viewing another gender room */}
      {currentGuest && !isMyGenderRoom && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-950 dark:text-amber-200">
          <span>
            Estás mirando en modo espectador. Tu sala asignada es{' '}
            <strong>{getGenderRoomLabel(currentGuest.gender)}</strong>.
          </span>
          <button
            type="button"
            onClick={() => setViewedGender(currentGuest.gender)}
            className="min-h-[38px] rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
          >
            Ir a mi sala
          </button>
        </div>
      )}

      {/* Stage Wrapper (Supports Horizontal Maximize / Fullscreen for comfortable reading) */}
      <div
        ref={stageRef}
        style={horizontalStyle}
        className={isMaximized ? stageClasses : undefined}
      >
        {isMaximized && (
          <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 border-b border-stone-200 dark:border-zinc-800 pb-2 mb-2.5 short-landscape:mb-2">
            <span className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {getGenderRoomLabel(viewedGender)} · Quiz 10s
            </span>
            <button
              type="button"
              onClick={toggleMaximize}
              aria-label="Salir de Pantalla Completa"
              className="flex min-h-[36px] sm:min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 whitespace-nowrap"
            >
              <Minimize2 className="h-4 w-4" />
              <span>{forceCssHorizontal ? 'Salir' : 'Salir de Pantalla Completa'}</span>
            </button>
          </div>
        )}

        <div className={isMaximized ? 'mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center' : ''}>
          {/* Lobby */}
          {room.phase === 'LOBBY' && (
            <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-center sm:p-8 space-y-4">
              <p className="text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-400 tabular-nums">
                {getGenderRoomLabel(viewedGender)} · {roomGuests.length}{' '}
                {roomGuests.length === 1 ? 'jugador' : 'jugadores'} · {roomQuestions.length} preguntas (
                {viewedGender === 'hombre' ? 'temas femeninos' : 'temas masculinos'})
              </p>
              <h4 className="font-display text-xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-3xl">
                10 segundos por ronda · STOP para ganar o perder puntos
              </h4>
              <p className="mx-auto max-w-xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
                Elige una opción, cámbiala si dudas o aprieta <strong>Saltear</strong>. Quien apriete{' '}
                <strong>¡STOP!</strong> congela la ronda para todos: si acierta suma hasta +162 pts, si falla se le descuentan -60 pts.
              </p>
              <div className="pt-2 flex flex-col sm:flex-row justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playSoftTap();
                    onStart(viewedGender);
                  }}
                  className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-base font-semibold text-white hover:bg-rose-700"
                >
                  <Play className="h-5 w-5" />
                  <span>Iniciar Quiz en {getGenderRoomLabel(viewedGender)}</span>
                </button>
                {!isMaximized && (
                  <button
                    type="button"
                    onClick={toggleMaximize}
                    className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 px-5 py-3 text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800"
                  >
                    <Maximize2 className="h-4 w-4" />
                    <span>Maximizar Pantalla</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Active Question or STOP Reveal */}
          {(room.phase === 'QUESTION' || room.phase === 'STOP_REVEAL') && currentQuestion && (
            <div
              className={`rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 ${
                isMaximized
                  ? 'p-3.5 sm:p-6 space-y-2.5 sm:space-y-4'
                  : 'p-4 sm:p-8 short-landscape:p-3.5 space-y-3.5 sm:space-y-5 short-landscape:space-y-2.5'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs text-zinc-600 dark:text-zinc-400 sm:text-sm">
                  <span className="font-semibold text-rose-700 dark:text-rose-400">
                    {getGenderRoomLabel(viewedGender)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{currentQuestion.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums font-mono">
                    {room.currentQuestionIndex + 1}/{room.questionIds.length}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {!isMaximized && (
                    <button
                      type="button"
                      onClick={toggleMaximize}
                      aria-label="Maximizar pantalla para ver mejor la pregunta"
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>
                  )}
                  <div
                    className={`flex items-center gap-1 font-mono text-base sm:text-lg font-bold tabular-nums ${
                      room.phase === 'QUESTION' && secondsLeft <= 3
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-zinc-900 dark:text-zinc-100'
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    <span>{room.phase === 'QUESTION' ? `${secondsLeft}s` : 'STOP'}</span>
                  </div>
                </div>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-zinc-800">
                <div
                  className={`h-full transition-all duration-150 ${
                    secondsLeft <= 3 && room.phase === 'QUESTION' ? 'bg-rose-600' : 'bg-zinc-900 dark:bg-rose-500'
                  }`}
                  style={{ width: `${room.phase === 'QUESTION' ? progressPct : 100}%` }}
                />
              </div>

              {/* Broadcasted STOP Result Banner visible to everyone */}
              {room.phase === 'STOP_REVEAL' && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-2xl border-2 p-3.5 sm:p-5 ${
                    room.stoppedBy
                      ? room.stoppedBy.isCorrect
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-950 dark:text-emerald-100'
                        : 'border-rose-500 bg-rose-50 dark:bg-rose-950/45 text-rose-950 dark:text-rose-100'
                      : 'border-stone-300 dark:border-zinc-700 bg-stone-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  {room.stoppedBy ? (
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5">
                        {room.stoppedBy.isCorrect ? (
                          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <XCircle className="h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" />
                        )}
                        <div>
                          <p className="text-sm font-bold sm:text-lg">
                            ¡STOP de {room.stoppedBy.guestName}!{' '}
                            {room.stoppedBy.isCorrect ? '¡CORRECTA!' : '¡INCORRECTA!'}
                          </p>
                          <p className="text-xs opacity-90 sm:text-sm">
                            Opción {OPTION_LETTERS[room.stoppedBy.optionIndex]}:{' '}
                            “{currentQuestion.options[room.stoppedBy.optionIndex]}”
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-lg sm:text-xl font-bold tabular-nums">
                        {room.stoppedBy.pointsDelta > 0
                          ? `+${room.stoppedBy.pointsDelta} pts`
                          : `${room.stoppedBy.pointsDelta} pts`}
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs sm:text-base font-semibold">
                      Se acabaron los 10 segundos. Nadie apretó STOP. La correcta está en verde.
                    </p>
                  )}
                </div>
              )}

              <h4
                className={`font-display font-semibold leading-snug text-zinc-900 dark:text-zinc-100 ${
                  isMaximized
                    ? 'text-base sm:text-2xl'
                    : 'text-lg sm:text-3xl short-landscape:text-base'
                }`}
              >
                {currentQuestion.question}
              </h4>

              {!currentGuest && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                  <span>Ingresa tu nombre y género para competir.</span>
                  <button
                    type="button"
                    onClick={onRequireJoin}
                    className="min-h-[36px] rounded-lg bg-amber-700 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap"
                  >
                    Unirme Ahora
                  </button>
                </div>
              )}

              {/* Options Grid — 2x2 horizontal when maximized or rotated, 1-col in portrait */}
              <div
                className={
                  isMaximized
                    ? 'grid grid-cols-2 gap-2 sm:gap-3'
                    : 'grid gap-2 short-landscape:grid-cols-2 sm:grid-cols-2 sm:gap-3'
                }
              >
                {currentQuestion.options.map((opt, idx) => {
                  const isSelected = mySelection === idx;
                  const isCorrect = idx === currentQuestion.correctIndex;
                  const isReveal = room.phase === 'STOP_REVEAL';
                  const stopperPickedThis = room.stoppedBy?.optionIndex === idx;

                  let cardClasses =
                    'border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-white dark:hover:bg-zinc-800/80 active:scale-[0.99]';
                  if (isReveal) {
                    if (isCorrect) {
                      cardClasses =
                        'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200';
                    } else if (stopperPickedThis && !isCorrect) {
                      cardClasses =
                        'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-950 dark:text-rose-200';
                    } else {
                      cardClasses =
                        'border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-zinc-500 dark:text-zinc-500 opacity-75';
                    }
                  } else if (isSelected) {
                    cardClasses =
                      'border-zinc-900 dark:border-rose-500 bg-zinc-900 dark:bg-rose-600 text-white';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={room.phase !== 'QUESTION' || (Boolean(currentGuest) && !isMyGenderRoom)}
                      onClick={() => handleSelectOption(idx)}
                      className={`flex items-center justify-between gap-2 sm:gap-3 rounded-xl border-2 text-left transition-all focus-visible:outline-2 focus-visible:outline-rose-600 ${
                        isMaximized
                          ? 'min-h-[44px] sm:min-h-[54px] px-3 py-2'
                          : 'min-h-[50px] sm:min-h-[60px] short-landscape:min-h-[44px] px-3.5 py-2.5 sm:px-4 sm:py-3.5 short-landscape:px-3 short-landscape:py-1.5'
                      } ${cardClasses}`}
                    >
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <span
                          className={`flex shrink-0 items-center justify-center rounded-lg font-mono text-xs sm:text-sm font-bold ${
                            isMaximized ? 'h-7 w-7 sm:h-9 sm:w-9' : 'h-8 w-8 sm:h-9 sm:w-9 short-landscape:h-7 short-landscape:w-7'
                          } ${
                            isSelected && !isReveal
                              ? 'bg-white text-zinc-900'
                              : isReveal && isCorrect
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-stone-200 dark:border-zinc-700'
                          }`}
                        >
                          {OPTION_LETTERS[idx]}
                        </span>
                        <span
                          className={`font-medium leading-snug ${
                            isMaximized
                              ? 'text-xs sm:text-base'
                              : 'text-sm sm:text-base short-landscape:text-xs'
                          }`}
                        >
                          {opt}
                        </span>
                      </div>
                      {isReveal && isCorrect && (
                        <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                      )}
                      {isReveal && stopperPickedThis && !isCorrect && (
                        <XCircle className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-rose-700 dark:text-rose-400" />
                      )}
                    </button>
                  );
                })}
              </div>

              {actionError && (
                <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-400">
                  {actionError}
                </p>
              )}

              {/* Action Bar: Change hint / Skip / STOP or Next */}
              {room.phase === 'QUESTION' ? (
                <div
                  className={`border-t border-stone-200 dark:border-zinc-800 ${
                    isMaximized
                      ? 'space-y-1.5 pt-2'
                      : 'space-y-2.5 short-landscape:space-y-1.5 pt-3 sm:pt-4 short-landscape:pt-2'
                  }`}
                >
                  {isMyGenderRoom && (
                    <p
                      className={`text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400 ${
                        isMaximized ? 'hidden sm:block' : 'block short-landscape:hidden'
                      }`}
                    >
                      {hasSkipped
                        ? 'Salteaste esta pregunta. Elige una opción si quieres volver antes del tiempo.'
                        : typeof mySelection === 'number'
                          ? `Opción ${OPTION_LETTERS[mySelection]} elegida (puedes cambiarla). ¡Aprieta STOP cuando estés seguro!`
                          : 'Elige una opción para habilitar STOP, o saltea si prefieres pasar.'}
                    </p>
                  )}
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={handleSkipPress}
                      disabled={!isMyGenderRoom && Boolean(currentGuest)}
                      className="flex min-h-[44px] sm:min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-50"
                    >
                      <SkipForward className="h-4 w-4" />
                      <span>Saltear</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStopPress}
                      disabled={
                        (Boolean(currentGuest) && !isMyGenderRoom) ||
                        (Boolean(currentGuest) && typeof mySelection !== 'number')
                      }
                      className="flex min-h-[44px] sm:min-h-[48px] flex-[2] items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm sm:text-base font-bold text-white hover:bg-rose-700 disabled:opacity-45"
                    >
                      <Hand className="h-4 w-4 sm:h-5 sm:w-5" />
                      <span>¡STOP!</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end border-t border-stone-200 dark:border-zinc-800 pt-2.5 sm:pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      playSoftTap();
                      onNext(viewedGender);
                    }}
                    className="flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-rose-600 px-6 py-3 text-sm font-semibold text-white hover:bg-zinc-800 dark:hover:bg-rose-700"
                  >
                    <span>
                      {room.currentQuestionIndex + 1 >= room.questionIds.length
                        ? 'Finalizar Quiz'
                        : 'Siguiente Pregunta'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Finished */}
          {room.phase === 'FINISHED' && (
            <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">
                <Trophy className="h-6 w-6" />
              </div>
              <h4 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-3xl">
                ¡Ronda completada en {getGenderRoomLabel(viewedGender)}!
              </h4>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 sm:text-base">
                Los puntos sumados y restados ya aparecen en el Ranking Global en vivo.
              </p>
              <button
                type="button"
                onClick={() => onStart(viewedGender)}
                className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-base font-semibold text-white hover:bg-rose-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Jugar de Nuevo</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
