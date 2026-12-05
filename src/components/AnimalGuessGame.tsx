import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import type { AnimalCard, AnimalGameMode, AnimalGameState, Guest } from '../types/party.ts';
import { useHorizontalFullscreen } from '../hooks/useHorizontalFullscreen.ts';
import { ANIMAL_FAIL_PENALTY, calculateAnimalPoints } from '../utils/partyLogic.ts';
import { playAlertGo, playSoftTap, playSuccessChime } from '../utils/soundFx.ts';

interface AnimalGuessGameProps {
  animalCards: AnimalCard[];
  animalGame: AnimalGameState;
  currentGuest: Guest | null;
  isAdmin: boolean;
  onRequireJoin: () => void;
  onRequireAdmin: () => void;
  onStartRound: (mode: AnimalGameMode) => Promise<void>;
  onRecordQuestion: (answer: 'yes' | 'no') => Promise<void>;
  onClaimWin: () => Promise<number>;
  onClaimFail: () => Promise<number>;
  onSkipCard: () => Promise<void>;
  onAddCard: (payload: { name: string; emoji: string; hint: string }) => Promise<void>;
  onDeleteCard: (cardId: string) => Promise<void>;
}

export const AnimalGuessGame: React.FC<AnimalGuessGameProps> = ({
  animalCards,
  animalGame,
  currentGuest,
  isAdmin,
  onRequireJoin,
  onRequireAdmin,
  onStartRound,
  onRecordQuestion,
  onClaimWin,
  onClaimFail,
  onSkipCard,
  onAddCard,
  onDeleteCard,
}) => {
  const [selectedMode, setSelectedMode] = useState<AnimalGameMode>(animalGame.mode || 'forehead');
  const [showInstructions, setShowInstructions] = useState(false);
  const [revealSecretInReverse, setRevealSecretInReverse] = useState(false);

  // Admin bank state
  const [showBank, setShowBank] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmoji, setNewEmoji] = useState('🦊');
  const [newHint, setNewHint] = useState('');
  const [bankErr, setBankErr] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const {
    stageRef,
    isMaximized,
    forceCssHorizontal,
    horizontalStyle,
    toggleMaximize,
  } = useHorizontalFullscreen();

  useEffect(() => {
    setSelectedMode(animalGame.mode);
    setRevealSecretInReverse(false);
  }, [animalGame.roundId, animalGame.mode]);

  useEffect(() => {
    if (!isAdmin) setShowBank(false);
  }, [isAdmin]);

  useEffect(() => {
    if (!showInstructions) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowInstructions(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showInstructions]);

  const currentCard =
    animalCards.find((c) => c.id === animalGame.currentAnimalId) || animalCards[0] || null;

  const handleStart = async (modeToStart: AnimalGameMode) => {
    setActionErr(null);
    playSoftTap();
    try {
      await onStartRound(modeToStart);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'No se pudo iniciar la ronda.');
    }
  };

  const handleYesNo = async (answer: 'yes' | 'no') => {
    setActionErr(null);
    playSoftTap();
    try {
      await onRecordQuestion(answer);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'No se pudo registrar la pregunta.');
    }
  };

  const handleWin = async () => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    setActionErr(null);
    try {
      await onClaimWin();
      playSuccessChime();
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Error al registrar puntos.');
    }
  };

  const handleFail = async () => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    setActionErr(null);
    try {
      await onClaimFail();
      playAlertGo();
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Error al cerrar ronda.');
    }
  };

  const handleAddAnimal = async (e: React.FormEvent) => {
    e.preventDefault();
    setBankErr(null);
    try {
      await onAddCard({ name: newName, emoji: newEmoji, hint: newHint });
      setNewName('');
      setNewHint('');
      playSuccessChime();
    } catch (err) {
      setBankErr(err instanceof Error ? err.message : 'Completa el animal y la pista.');
    }
  };

  const questionsRemaining = Math.max(0, animalGame.maxQuestions - animalGame.questionsUsed);
  const potentialPts = calculateAnimalPoints(animalGame.questionsUsed, animalGame.maxQuestions);
  const isPlaying = animalGame.phase === 'PLAYING';
  const isOut = animalGame.phase === 'OUT_OF_QUESTIONS';
  const isWon = animalGame.phase === 'WON';
  const isLost = animalGame.phase === 'LOST';

  const stageContainerClasses = forceCssHorizontal
    ? 'fixed top-0 left-0 z-50 flex flex-col justify-between overflow-y-auto bg-zinc-950 text-white px-5 py-3'
    : isMaximized
      ? 'fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-zinc-950 text-white p-4 sm:p-8 short-landscape:px-5 short-landscape:py-3'
      : 'rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-8 short-landscape:p-3.5 space-y-4 sm:space-y-6 short-landscape:space-y-2.5';

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-stone-200 dark:border-zinc-800 pb-3 sm:pb-4">
        <div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 sm:text-2xl">
            Adivina qué Animal Soy
          </h3>
          <p className={`${isPlaying || isOut ? 'hidden sm:block' : 'block'} mt-0.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400`}>
            Pon el celular en tu frente o juega al revés · Hasta 10 preguntas de Sí o No.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowInstructions(true)}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <HelpCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            <span>¿Cómo se juega?</span>
          </button>

          {isAdmin ? (
            <button
              type="button"
              onClick={() => setShowBank((p) => !p)}
              className={`flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                showBank
                  ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                  : 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span className="tabular-nums">Mazo ({animalCards.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequireAdmin}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap transition-colors"
            >
              <Lock className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
              <span className="tabular-nums">Admin · Animales ({animalCards.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Admin Animal Bank */}
      {showBank && isAdmin && (
        <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900 p-4 sm:p-6 space-y-5">
          <form
            onSubmit={handleAddAnimal}
            className="space-y-4 border-b border-stone-200 dark:border-zinc-800 pb-5"
          >
            <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Agregar animal al mazo
            </h4>
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="an-emoji"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Emoji
                </label>
                <input
                  id="an-emoji"
                  type="text"
                  value={newEmoji}
                  onChange={(e) => setNewEmoji(e.target.value)}
                  maxLength={8}
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-center text-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="an-name"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Animal
                </label>
                <input
                  id="an-name"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej. Zorro"
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="an-hint"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Pista breve para el grupo
                </label>
                <input
                  id="an-hint"
                  type="text"
                  value={newHint}
                  onChange={(e) => setNewHint(e.target.value)}
                  placeholder="Ej. Mamífero astuto de cola peluda"
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                />
              </div>
            </div>
            {bankErr && (
              <p className="text-sm font-medium text-rose-700 dark:text-rose-400">{bankErr}</p>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 dark:hover:bg-rose-700"
              >
                <Plus className="h-4 w-4" />
                <span>Guardar Animal</span>
              </button>
            </div>
          </form>

          <ul className="grid gap-2 sm:grid-cols-2 max-h-60 overflow-y-auto pr-1">
            {animalCards.map((card) => (
              <li
                key={card.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {card.emoji} {card.name}
                  </p>
                  <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{card.hint}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteCard(card.id)}
                  aria-label={`Eliminar animal: ${card.name}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-rose-300 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Mode Selector (compact side-by-side on mobile so game stage stays high on screen) */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => setSelectedMode('forehead')}
          className={`rounded-xl sm:rounded-2xl border-2 p-3 sm:p-4 text-left transition-colors ${
            selectedMode === 'forehead'
              ? 'border-rose-600 bg-rose-50/60 dark:bg-rose-950/35'
              : 'border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400'
          }`}
        >
          <p className="text-xs sm:text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Modo Frente
          </p>
          <p className="mt-0.5 text-[11px] sm:text-sm text-zinc-600 dark:text-zinc-400 leading-snug">
            Teléfono en tu frente (10 preg.)
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSelectedMode('reverse')}
          className={`rounded-xl sm:rounded-2xl border-2 p-3 sm:p-4 text-left transition-colors ${
            selectedMode === 'reverse'
              ? 'border-rose-600 bg-rose-50/60 dark:bg-rose-950/35'
              : 'border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400'
          }`}
        >
          <p className="text-xs sm:text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Modo Al Revés
          </p>
          <p className="mt-0.5 text-[11px] sm:text-sm text-zinc-600 dark:text-zinc-400 leading-snug">
            Todos adivinan tu animal secreto
          </p>
        </button>
      </div>

      {/* Interactive Stage (Supports Horizontal Fullscreen / Maximize) */}
      <div ref={stageRef} style={horizontalStyle} className={stageContainerClasses}>
        {/* Top Bar Inside Stage */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3">
            <span
              className={`font-mono text-xs sm:text-sm font-bold tabular-nums ${
                isMaximized ? 'text-amber-300' : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {animalGame.mode === 'reverse' ? 'Modo Al Revés' : 'Modo Frente'} · Pregunta{' '}
              {animalGame.questionsUsed}/{animalGame.maxQuestions}
            </span>
            {animalGame.activeGuestName && (
              <span className={`text-xs ${isMaximized ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
                Turno de {animalGame.activeGuestName}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={toggleMaximize}
            aria-label={isMaximized ? 'Minimizar pantalla' : 'Maximizar pantalla'}
            className={`flex min-h-[38px] sm:min-h-[44px] items-center gap-1.5 sm:gap-2 rounded-xl px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              isMaximized
                ? 'bg-zinc-800 text-white hover:bg-zinc-700'
                : 'border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-stone-100 dark:hover:bg-zinc-700'
            }`}
          >
            {isMaximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span>
              {isMaximized
                ? forceCssHorizontal
                  ? 'Salir'
                  : 'Salir de Pantalla Completa'
                : 'Maximizar Pantalla'}
            </span>
          </button>
        </div>

        {/* IDLE State */}
        {animalGame.phase === 'IDLE' && (
          <div className="py-8 text-center space-y-4">
            <div className="text-5xl" aria-hidden="true">
              🦁 🐧 🐙
            </div>
            <h4
              className={`font-display text-2xl font-semibold sm:text-3xl ${
                isMaximized ? 'text-white' : 'text-zinc-900 dark:text-zinc-100'
              }`}
            >
              {selectedMode === 'reverse'
                ? 'Listos para jugar Al Revés'
                : 'Pon tu teléfono en la frente'}
            </h4>
            <p
              className={`mx-auto max-w-md text-sm ${
                isMaximized ? 'text-zinc-300' : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {selectedMode === 'reverse'
                ? 'Te daremos un animal secreto y tus amigos tendrán 10 preguntas para adivinar cuál te tocó.'
                : 'Pulsa Maximizar Pantalla cuando quieras ver el animal en tamaño gigante para toda la mesa.'}
            </p>
            <button
              type="button"
              onClick={() => handleStart(selectedMode)}
              className="inline-flex min-h-[50px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-rose-600 px-7 py-3 text-base font-semibold text-white hover:bg-rose-700"
            >
              <Play className="h-5 w-5" />
              <span>
                Iniciar Ronda ({selectedMode === 'reverse' ? 'Al Revés' : 'En la Frente'})
              </span>
            </button>
          </div>
        )}

        {/* PLAYING / OUT_OF_QUESTIONS */}
        {(isPlaying || isOut) && currentCard && (
          <div
            className={`flex flex-1 flex-col items-center justify-center ${
              isMaximized ? 'space-y-3 py-1' : 'space-y-4 sm:space-y-6 short-landscape:space-y-2.5 py-1'
            }`}
          >
            {/* Progress Bar for 10 Questions */}
            <div className="w-full max-w-2xl space-y-1">
              <div className="flex justify-between text-xs font-medium tabular-nums">
                <span className={isMaximized ? 'text-zinc-300' : 'text-zinc-600 dark:text-zinc-400'}>
                  Preguntas usadas: {animalGame.questionsUsed} de {animalGame.maxQuestions}
                </span>
                <span className={isMaximized ? 'text-amber-300' : 'text-rose-700 dark:text-rose-400'}>
                  Quedan {questionsRemaining}
                </span>
              </div>
              <div
                className={`h-2.5 w-full overflow-hidden rounded-full ${
                  isMaximized ? 'bg-zinc-800' : 'bg-stone-100 dark:bg-zinc-800'
                }`}
              >
                <div
                  className="h-full bg-rose-600 transition-all duration-200"
                  style={{ width: `${(animalGame.questionsUsed / animalGame.maxQuestions) * 100}%` }}
                />
              </div>
            </div>

            {/* Animal Card Display */}
            {animalGame.mode === 'forehead' ? (
              /* Modo Frente: 2 BIG buttons flanking the central emoji-decorated animal (stays 3-col in horizontal fullscreen & short-landscape!) */
              <div
                className={`w-full max-w-4xl grid items-stretch gap-2.5 sm:gap-3 ${
                  isMaximized
                    ? 'grid-cols-[145px_1fr_145px] sm:grid-cols-[185px_1fr_185px]'
                    : 'grid-cols-2 short-landscape:grid-cols-[145px_1fr_145px] sm:grid-cols-[155px_1fr_155px] md:grid-cols-[190px_1fr_190px]'
                }`}
              >
                {/* BIG Button 1: Adiviné +puntos */}
                <button
                  type="button"
                  onClick={handleWin}
                  className={`flex flex-col items-center justify-center gap-1 rounded-2xl bg-emerald-600 px-3 text-center text-white shadow-sm transition-transform hover:bg-emerald-700 active:scale-[0.98] ${
                    isMaximized
                      ? 'order-1 min-h-[125px] sm:min-h-[190px] py-3'
                      : 'order-2 short-landscape:order-1 sm:order-1 min-h-[80px] short-landscape:min-h-[125px] sm:min-h-[220px] py-3 sm:py-4'
                  }`}
                >
                  <Check className="h-6 w-6 sm:h-8 sm:w-8" />
                  <span className="text-sm sm:text-lg font-bold leading-tight">¡Adiviné!</span>
                  <span className="font-mono text-xs sm:text-sm font-bold text-emerald-100 tabular-nums">
                    +{potentialPts} pts
                  </span>
                </button>

                {/* CENTER: Animal + Decorative Emojis */}
                <div
                  className={`flex flex-col items-center justify-center rounded-3xl border-2 px-4 text-center transition-all ${
                    isMaximized
                      ? 'col-span-1 order-2 border-amber-400/60 bg-zinc-900 py-3 sm:py-6'
                      : 'col-span-2 order-1 short-landscape:col-span-1 short-landscape:order-2 sm:col-span-1 sm:order-2 border-rose-200 dark:border-rose-800 bg-rose-50/40 dark:bg-zinc-950 py-5 short-landscape:py-3 sm:py-7'
                  }`}
                >
                  <div
                    className={`items-center justify-center gap-2 text-2xl sm:text-3xl opacity-90 ${
                      isMaximized ? 'hidden sm:flex' : 'flex short-landscape:hidden'
                    }`}
                    aria-hidden="true"
                  >
                    <span>✨</span>
                    <span>🐾</span>
                    <span>🎉</span>
                  </div>
                  <div
                    className={`flex items-center justify-center gap-2 sm:gap-3 leading-none ${
                      isMaximized
                        ? 'text-4xl sm:text-6xl'
                        : 'mt-1.5 text-5xl sm:text-7xl short-landscape:mt-0 short-landscape:text-4xl'
                    }`}
                    aria-hidden="true"
                  >
                    <span className="text-2xl sm:text-4xl opacity-80">{currentCard.emoji}</span>
                    <span>{currentCard.emoji}</span>
                    <span className="text-2xl sm:text-4xl opacity-80">{currentCard.emoji}</span>
                  </div>
                  <h4
                    className={`font-display font-bold uppercase tracking-tight ${
                      isMaximized
                        ? 'mt-2 text-2xl sm:text-5xl text-white'
                        : 'mt-3 short-landscape:mt-1.5 text-3xl short-landscape:text-2xl sm:text-5xl text-zinc-950 dark:text-white'
                    }`}
                  >
                    {currentCard.name}
                  </h4>
                  <p
                    className={`mt-1.5 text-xs sm:text-sm ${
                      isMaximized ? 'text-zinc-300' : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    Pista sutil: {currentCard.hint}
                  </p>
                  {animalGame.lastAnswerYesNo && (
                    <p className="mt-1.5 font-mono text-xs sm:text-sm font-bold text-amber-500">
                      Última respuesta: {animalGame.lastAnswerYesNo === 'yes' ? 'SÍ ✅' : 'NO ❌'}
                    </p>
                  )}
                </div>

                {/* BIG Button 2: No adiviné -puntos */}
                <button
                  type="button"
                  onClick={handleFail}
                  className={`order-3 flex flex-col items-center justify-center gap-1 rounded-2xl bg-rose-600 px-3 text-center text-white shadow-sm transition-transform hover:bg-rose-700 active:scale-[0.98] ${
                    isMaximized
                      ? 'min-h-[125px] sm:min-h-[190px] py-3'
                      : 'min-h-[80px] short-landscape:min-h-[125px] sm:min-h-[220px] py-3 sm:py-4'
                  }`}
                >
                  <XCircle className="h-6 w-6 sm:h-8 sm:w-8" />
                  <span className="text-sm sm:text-lg font-bold leading-tight">No adiviné</span>
                  <span className="font-mono text-xs sm:text-sm font-bold text-rose-100 tabular-nums">
                    -{ANIMAL_FAIL_PENALTY} pts
                  </span>
                </button>
              </div>
            ) : (
              /* Reverse Mode: Secret card hidden unless tapped */
              <div
                className={`w-full max-w-2xl rounded-3xl border-2 px-5 text-center ${
                  isMaximized
                    ? 'border-zinc-700 bg-zinc-900 py-5 sm:py-8'
                    : 'border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 py-7 short-landscape:py-4 sm:py-9'
                }`}
              >
                {revealSecretInReverse ? (
                  <>
                    <div className="text-5xl sm:text-7xl short-landscape:text-4xl" aria-hidden="true">
                      {currentCard.emoji}
                    </div>
                    <h4
                      className={`mt-2.5 font-display text-2xl font-bold uppercase sm:text-5xl ${
                        isMaximized ? 'text-white' : 'text-zinc-950 dark:text-white'
                      }`}
                    >
                      {currentCard.name}
                    </h4>
                    <p
                      className={`mt-1.5 text-xs sm:text-sm ${
                        isMaximized ? 'text-zinc-300' : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      Pista sutil: {currentCard.hint}
                    </p>
                  </>
                ) : (
                  <div className="py-2 space-y-1.5">
                    <p
                      className={`font-display text-xl font-semibold sm:text-3xl ${
                        isMaximized ? 'text-white' : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      Tu Animal Secreto está oculto
                    </p>
                    <p
                      className={`text-xs sm:text-sm ${
                        isMaximized ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      Míralo rápido cuando nadie esté viendo y responde Sí o No a las preguntas del grupo.
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setRevealSecretInReverse((v) => !v)}
                  className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-1.5 text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                >
                  {revealSecretInReverse ? (
                    <>
                      <EyeOff className="h-4 w-4" />
                      <span>Ocultar mi Animal</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4" />
                      <span>Ver mi Animal Secreto</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Out-of-questions notice */}
            {isOut && (
              <p className="rounded-xl bg-amber-500/15 px-4 py-2 text-xs sm:text-sm font-semibold text-amber-700 dark:text-amber-300">
                ¡Se completaron las 10 preguntas! Era {currentCard.emoji} {currentCard.name}. Elige si adivinaste o no.
              </p>
            )}

            {/* Controls: SÍ / NO (+1 question), Reverse Win/Fail, Skip Animal */}
            <div className="w-full max-w-3xl space-y-2.5">
              <div
                className={`grid gap-2 sm:gap-3 ${
                  isMaximized
                    ? 'grid-cols-3'
                    : 'grid-cols-2 short-landscape:grid-cols-3 sm:grid-cols-3'
                }`}
              >
                {isPlaying && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleYesNo('yes')}
                      className="flex min-h-[46px] sm:min-h-[52px] items-center justify-center rounded-xl border-2 border-emerald-600/30 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-sm sm:text-base font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 active:scale-[0.99]"
                    >
                      SÍ (+1 preg.)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleYesNo('no')}
                      className="flex min-h-[46px] sm:min-h-[52px] items-center justify-center rounded-xl border-2 border-rose-600/30 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-sm sm:text-base font-bold text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 active:scale-[0.99]"
                    >
                      NO (+1 preg.)
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    playSoftTap();
                    onSkipCard();
                  }}
                  className={`flex min-h-[46px] sm:min-h-[52px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs sm:text-sm font-semibold ${
                    isPlaying
                      ? isMaximized
                        ? 'col-span-1'
                        : 'col-span-2 short-landscape:col-span-1 sm:col-span-1'
                      : 'col-span-full'
                  } ${
                    isMaximized
                      ? 'border-zinc-700 bg-zinc-800 text-white hover:bg-zinc-700'
                      : 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  <RefreshCw className="h-4 w-4 shrink-0" />
                  <span>Cambiar Animal</span>
                </button>
              </div>

              {animalGame.mode === 'reverse' && (
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={handleWin}
                    className="flex min-h-[46px] sm:min-h-[52px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs sm:text-base font-bold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-4 w-4 sm:h-5 sm:w-5" />
                    <span>¡Adivinado! (+{potentialPts})</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFail}
                    className="flex min-h-[46px] sm:min-h-[52px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-3 py-2.5 text-xs sm:text-base font-bold text-white hover:bg-rose-700"
                  >
                    <XCircle className="h-4 w-4 sm:h-5 sm:w-5" />
                    <span>No adivinado (-{ANIMAL_FAIL_PENALTY})</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* WON State */}
        {isWon && currentCard && (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
              <Trophy className="h-7 w-7" />
            </div>
            <div className="text-5xl">
              ✨ {currentCard.emoji} ✨
            </div>
            <h4
              className={`font-display text-2xl font-bold sm:text-4xl ${
                isMaximized ? 'text-white' : 'text-zinc-950 dark:text-white'
              }`}
            >
              ¡Adivinado: {currentCard.name}!
            </h4>
            <p className="font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              +{animalGame.pointsEarned} puntos sumados en {animalGame.questionsUsed}{' '}
              {animalGame.questionsUsed === 1 ? 'pregunta' : 'preguntas'}
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => handleStart(selectedMode)}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-base font-semibold text-white hover:bg-rose-700"
              >
                <Play className="h-5 w-5" />
                <span>Jugar Otro Animal</span>
              </button>
            </div>
          </div>
        )}

        {/* LOST State */}
        {isLost && currentCard && (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400">
              <XCircle className="h-7 w-7" />
            </div>
            <div className="text-5xl">{currentCard.emoji}</div>
            <h4
              className={`font-display text-2xl font-bold sm:text-4xl ${
                isMaximized ? 'text-white' : 'text-zinc-950 dark:text-white'
              }`}
            >
              No adivinado · Era {currentCard.name}
            </h4>
            <p className="font-mono text-lg font-bold text-rose-600 dark:text-rose-400 tabular-nums">
              -{ANIMAL_FAIL_PENALTY} puntos descontados
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => handleStart(selectedMode)}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-base font-semibold text-white hover:bg-rose-700"
              >
                <Play className="h-5 w-5" />
                <span>Jugar Otro Animal</span>
              </button>
            </div>
          </div>
        )}

        {actionErr && (
          <p role="alert" className="text-center text-sm font-medium text-rose-600 dark:text-rose-400">
            {actionErr}
          </p>
        )}
      </div>

      {/* Non-Blocking Explanation Popup Modal */}
      {showInstructions && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="animal-help-title"
          onClick={() => setShowInstructions(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-stone-200 dark:border-zinc-800 pb-3">
              <div>
                <h4
                  id="animal-help-title"
                  className="font-display text-xl font-semibold text-zinc-900 dark:text-zinc-100"
                >
                  ¿Cómo se juega Adivina el Animal?
                </h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Reglas rápidas para toda la fiesta
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                aria-label="Cerrar explicación"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              <div className="rounded-xl bg-stone-50 dark:bg-zinc-950 p-3.5">
                <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                  1. Modo Frente (En tu frente)
                </p>
                <p className="mt-1">
                  Toca <strong>Maximizar Pantalla</strong> para ver el animal gigante, apoya el teléfono en tu frente mirando al grupo y haz hasta <strong>10 preguntas</strong> de Sí o No. Tus amigos tocan <strong>SÍ / NO</strong> y cuando aciertes tocan <strong>¡Lo adiviné!</strong>.
                </p>
              </div>

              <div className="rounded-xl bg-stone-50 dark:bg-zinc-950 p-3.5">
                <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                  2. Modo Al Revés (Todos adivinan el tuyo)
                </p>
                <p className="mt-1">
                  Solo tú miras tu animal secreto (puedes ocultarlo al instante). Ahora el resto de la fiesta te hace hasta <strong>10 preguntas</strong> de Sí o No para descubrir qué animal te tocó.
                </p>
              </div>

              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Cuantas menos preguntas uses de las 10 disponibles, más puntos sumas al Ranking Global (hasta 140 pts).
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="min-h-[46px] w-full rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
            >
              ¡Entendido, a jugar!
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
