import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import type { Guest, TriviaQuestion, TriviaState } from '../types/party.ts';
import { playSoftTap, playSuccessChime } from '../utils/soundFx.ts';

interface TriviaGameProps {
  trivia: TriviaState;
  questions: TriviaQuestion[];
  guests: Guest[];
  currentGuest: Guest | null;
  honoreeName: string;
  isAdmin: boolean;
  onRequireJoin: () => void;
  onRequireAdmin: () => void;
  onStart: () => Promise<void>;
  onNext: () => Promise<void>;
  onReveal: () => Promise<void>;
  onAnswer: (optionIndex: number) => Promise<void>;
  onAddQuestion: (payload: {
    category: string;
    question: string;
    options: [string, string, string, string];
    correctIndex: number;
  }) => Promise<void>;
  onDeleteQuestion: (questionId: string) => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const TriviaGame: React.FC<TriviaGameProps> = ({
  trivia,
  questions,
  guests,
  currentGuest,
  honoreeName,
  isAdmin,
  onRequireJoin,
  onRequireAdmin,
  onStart,
  onNext,
  onReveal,
  onAnswer,
  onAddQuestion,
  onDeleteQuestion,
}) => {
  const [secondsLeft, setSecondsLeft] = useState<number>(trivia.durationSec);
  const [showBank, setShowBank] = useState(false);
  const [newCategory, setNewCategory] = useState(`Sobre ${honoreeName}`);
  const [newQuestion, setNewQuestion] = useState('');
  const [newOpts, setNewOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [newCorrectIdx, setNewCorrectIdx] = useState(0);
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [bankError, setBankError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) setShowBank(false);
  }, [isAdmin]);

  useEffect(() => {
    if (trivia.phase !== 'QUESTION' || !trivia.questionStartedAt) {
      setSecondsLeft(trivia.durationSec);
      return;
    }
    const tick = () => {
      const elapsed = (Date.now() - (trivia.questionStartedAt || Date.now())) / 1000;
      const rem = Math.max(0, Math.ceil(trivia.durationSec - elapsed));
      setSecondsLeft(rem);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [trivia.phase, trivia.questionStartedAt, trivia.durationSec]);

  const currentQuestionId = trivia.questionIds[trivia.currentQuestionIndex];
  const currentQuestion = questions.find((q) => q.id === currentQuestionId) || questions[0];
  const myAnswer = currentGuest ? trivia.answers[currentGuest.id] : undefined;
  const totalAnswers = Object.keys(trivia.answers).length;

  const handleSelectOption = async (idx: number) => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    if (trivia.phase !== 'QUESTION' || myAnswer) return;
    setActionError(null);
    try {
      await onAnswer(idx);
      if (currentQuestion && idx === currentQuestion.correctIndex) {
        playSuccessChime();
      } else {
        playSoftTap();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo enviar tu respuesta.');
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    try {
      await onAddQuestion({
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
    trivia.phase === 'QUESTION'
      ? Math.max(0, Math.min(100, (secondsLeft / trivia.durationSec) * 100))
      : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-zinc-800 pb-4">
        <div>
          <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-2xl">
            Trivia en Vivo
          </h3>
          <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
            Cultura general y preguntas sobre {honoreeName} · Rápido suma más
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setShowBank((prev) => !prev)}
              className={`flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                showBank
                  ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                  : 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span className="tabular-nums">Banco de Preguntas ({questions.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequireAdmin}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap transition-colors"
            >
              <Lock className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
              <span className="tabular-nums">Admin · Preguntas ({questions.length})</span>
            </button>
          )}
          {trivia.phase === 'LOBBY' || trivia.phase === 'FINISHED' ? (
            <button
              type="button"
              onClick={() => {
                playSoftTap();
                onStart();
              }}
              className="flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              <span>{trivia.phase === 'FINISHED' ? 'Jugar de Nuevo' : 'Iniciar Trivia'}</span>
            </button>
          ) : null}
        </div>
      </div>

      {showBank && isAdmin && (
        <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900 p-4 sm:p-6 space-y-6">
          <form
            onSubmit={handleAddSubmit}
            className="space-y-4 border-b border-stone-200 dark:border-zinc-800 pb-6"
          >
            <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Agregar nueva pregunta al banco
            </h4>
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
                  placeholder={`Ej. ¿Cuál es el destino favorito de ${honoreeName}?`}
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
                <span>Guardar Pregunta</span>
              </button>
            </div>
          </form>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Preguntas activas en la partida ({questions.length})
              </h4>
              {bankError && (
                <span className="text-xs font-medium text-rose-700 dark:text-rose-400">
                  {bankError}
                </span>
              )}
            </div>
            <ul className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {questions.map((q, idx) => (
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

      {trivia.phase === 'LOBBY' && (
        <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-center sm:p-8">
          <p className="text-sm font-medium text-rose-700 dark:text-rose-400 tabular-nums">
            {questions.length} preguntas listas · {guests.length} invitados conectados
          </p>
          <h4 className="mt-2 font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-3xl">
            ¿Listos para poner a prueba su rapidez?
          </h4>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
            Cada pregunta dura {trivia.durationSec} segundos. Quien acierte más rápido desde su celular suma hasta 150 puntos al ranking en vivo.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                playSoftTap();
                onStart();
              }}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-base font-semibold text-white hover:bg-rose-700 sm:w-auto"
            >
              <Play className="h-5 w-5" />
              <span>Comenzar Ronda 1</span>
            </button>
          </div>
        </div>
      )}

      {(trivia.phase === 'QUESTION' || trivia.phase === 'REVEAL') && currentQuestion && (
        <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 sm:text-sm">
              <span className="font-semibold text-rose-700 dark:text-rose-400">
                {currentQuestion.category}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {trivia.currentQuestionIndex + 1}/{trivia.questionIds.length}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{totalAnswers} resp.</span>
            </div>

            <div className="flex items-center gap-1.5 font-mono text-base font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              <Clock className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              <span>{trivia.phase === 'QUESTION' ? `${secondsLeft}s` : 'Cerrada'}</span>
            </div>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-zinc-800">
            <div
              className="h-full bg-rose-600 transition-all duration-300"
              style={{ width: `${trivia.phase === 'QUESTION' ? progressPct : 100}%` }}
            />
          </div>

          <h4 className="font-display text-xl font-semibold leading-snug text-zinc-900 dark:text-zinc-100 sm:text-3xl">
            {currentQuestion.question}
          </h4>

          {!currentGuest && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
              <span>Ingresa tu nombre para que tus respuestas cuenten.</span>
              <button
                type="button"
                onClick={onRequireJoin}
                className="min-h-[40px] rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap"
              >
                Unirme Ahora
              </button>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {currentQuestion.options.map((opt, idx) => {
              const isSelected = myAnswer?.optionIndex === idx;
              const isCorrect = idx === currentQuestion.correctIndex;
              const isReveal = trivia.phase === 'REVEAL';

              let cardClasses =
                'border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-white dark:hover:bg-zinc-800/80 active:scale-[0.99]';
              if (isReveal) {
                if (isCorrect) {
                  cardClasses =
                    'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200';
                } else if (isSelected && !isCorrect) {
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
                  disabled={trivia.phase !== 'QUESTION' || Boolean(myAnswer)}
                  onClick={() => handleSelectOption(idx)}
                  className={`flex min-h-[60px] items-center justify-between gap-3 rounded-xl border-2 px-4 py-3.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-rose-600 ${cardClasses}`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-bold ${
                        isSelected && !isReveal
                          ? 'bg-white text-zinc-900'
                          : isReveal && isCorrect
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-stone-200 dark:border-zinc-700'
                      }`}
                    >
                      {OPTION_LETTERS[idx]}
                    </span>
                    <span className="text-base font-medium leading-snug">{opt}</span>
                  </div>
                  {isReveal && isCorrect && (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  )}
                  {isReveal && isSelected && !isCorrect && (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" />
                  )}
                </button>
              );
            })}
          </div>

          {actionError && (
            <p className="text-sm font-medium text-rose-700 dark:text-rose-400">{actionError}</p>
          )}

          {myAnswer && (
            <div className="rounded-xl bg-stone-100 dark:bg-zinc-800 px-4 py-3 text-sm">
              {trivia.phase === 'QUESTION' ? (
                <span className="font-medium text-zinc-800 dark:text-zinc-200">
                  Respuesta registrada ({OPTION_LETTERS[myAnswer.optionIndex]}). Esperando resultado...
                </span>
              ) : myAnswer.isCorrect ? (
                <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                  ¡Acertaste! Sumaste +{myAnswer.pointsEarned} puntos.
                </span>
              ) : (
                <span className="font-medium text-rose-800 dark:text-rose-300">
                  Esta vez no fue la correcta. ¡Vamos con la siguiente!
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-stone-200 dark:border-zinc-800 pt-4">
            {trivia.phase === 'QUESTION' && (
              <button
                type="button"
                onClick={onReveal}
                className="min-h-[46px] flex-1 sm:flex-none rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800"
              >
                Revelar
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playSoftTap();
                onNext();
              }}
              className="flex min-h-[46px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-zinc-800 dark:hover:bg-rose-700"
            >
              <span>
                {trivia.currentQuestionIndex + 1 >= trivia.questionIds.length
                  ? 'Finalizar Trivia'
                  : 'Siguiente Pregunta'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {trivia.phase === 'FINISHED' && (
        <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">
            <Trophy className="h-6 w-6" />
          </div>
          <h4 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-3xl">
            ¡Ronda de Trivia Completada!
          </h4>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 sm:text-base">
            Los puntos ya están sumados en el Ranking Global en vivo.
          </p>
          <button
            type="button"
            onClick={onStart}
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-base font-semibold text-white hover:bg-rose-700"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Volver a Jugar</span>
          </button>
        </div>
      )}
    </div>
  );
};
