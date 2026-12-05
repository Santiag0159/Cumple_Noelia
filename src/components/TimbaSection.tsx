import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Coins,
  Dices,
  Flag,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import type {
  AvatarPaletteKey,
  Guest,
  HorseRaceState,
  PartyState,
  RouletteSpinRecord,
} from '../types/party.ts';
import {
  HORSE_RACE_RUNNER_UP_POINTS,
  HORSE_RACE_WIN_POINTS,
  ROULETTE_ADMIN_MAX_CHOSEN,
  ROULETTE_MAX_CHOSEN,
  ROULETTE_MIN_BET,
  ROULETTE_WHEEL_NUMBERS,
  ROULETTE_WIN_MULTIPLIER,
  computeHorseProgressPct,
  computeWheelSpinRotation,
  formatRelativeTimeEs,
  getRoulettePocketColor,
} from '../utils/partyLogic.ts';
import { playFanfare, playSoftTap, playWrongTone } from '../utils/soundFx.ts';

interface TimbaSectionProps {
  horseRace: HorseRaceState;
  rouletteHistory: RouletteSpinRecord[];
  currentGuest: Guest | null;
  isAdmin: boolean;
  onRequireJoin: () => void;
  onJoinRace: () => Promise<void>;
  onStartRace: () => Promise<void>;
  onTapRace: (taps: number) => Promise<void>;
  onResetRace: () => Promise<void>;
  onSpinRoulette: (payload: {
    chosenNumbers: number[];
    bet: number;
    adminFavorChosen?: boolean;
  }) => Promise<{
    winningNumber: number;
    won: boolean;
    pointsDelta: number;
    state: PartyState;
  }>;
  onApplySyncedState: (nextState: PartyState) => void;
}

const AVATAR_BG_MAP: Record<AvatarPaletteKey, string> = {
  rose: 'bg-rose-600',
  coral: 'bg-orange-500',
  amber: 'bg-amber-600',
  gold: 'bg-yellow-600',
  emerald: 'bg-emerald-600',
  teal: 'bg-teal-700',
  cyan: 'bg-cyan-600',
  cobalt: 'bg-blue-700',
  indigo: 'bg-indigo-600',
  plum: 'bg-purple-700',
  fuchsia: 'bg-fuchsia-600',
  slate: 'bg-zinc-700',
};

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildWedgePath(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  startDeg: number,
  endDeg: number,
): string {
  const p1 = polarToCartesian(cx, cy, rOuter, startDeg);
  const p2 = polarToCartesian(cx, cy, rOuter, endDeg);
  const p3 = polarToCartesian(cx, cy, rInner, endDeg);
  const p4 = polarToCartesian(cx, cy, rInner, startDeg);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const TimbaSection: React.FC<TimbaSectionProps> = ({
  horseRace,
  rouletteHistory,
  currentGuest,
  isAdmin,
  onRequireJoin,
  onJoinRace,
  onStartRace,
  onTapRace,
  onResetRace,
  onSpinRoulette,
  onApplySyncedState,
}) => {
  const [subTab, setSubTab] = useState<'caballos' | 'ruleta'>('caballos');

  // --- Horse Race State & Batched Tap Flush ---
  const [raceError, setRaceError] = useState<string | null>(null);
  const [raceBusy, setRaceBusy] = useState(false);
  const [localExtraTaps, setLocalExtraTaps] = useState(0);
  const pendingTapsRef = useRef(0);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastWinnerRaceIdRef = useRef<number>(horseRace.phase === 'FINISHED' ? horseRace.raceId : -1);

  const myRaceEntry = useMemo(
    () =>
      currentGuest
        ? horseRace.entries.find((e) => e.guestId === currentGuest.id) || null
        : null,
    [currentGuest, horseRace.entries],
  );

  // Sync optimistic local taps cleanly as server updates arrive or race resets
  useEffect(() => {
    setLocalExtraTaps(0);
  }, [myRaceEntry?.taps, horseRace.raceId, horseRace.phase]);

  useEffect(() => {
    if (
      horseRace.phase === 'FINISHED' &&
      horseRace.winner &&
      lastWinnerRaceIdRef.current !== horseRace.raceId
    ) {
      lastWinnerRaceIdRef.current = horseRace.raceId;
      playFanfare();
    }
  }, [horseRace.phase, horseRace.raceId, horseRace.winner]);

  useEffect(() => {
    return () => {
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    };
  }, []);

  const flushTaps = useCallback(async () => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const batch = pendingTapsRef.current;
    if (batch <= 0) return;
    pendingTapsRef.current = 0;
    try {
      await onTapRace(batch);
    } catch (err) {
      setRaceError(err instanceof Error ? err.message : 'No pudimos registrar el toque.');
    }
  }, [onTapRace]);

  const handleHorseTap = useCallback(() => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    if (horseRace.phase !== 'RACING' || !myRaceEntry) return;
    setRaceError(null);
    playSoftTap();
    setLocalExtraTaps((prev) => prev + 1);
    pendingTapsRef.current += 1;

    const projectedTaps = myRaceEntry.taps + pendingTapsRef.current;
    if (projectedTaps >= horseRace.targetTaps || pendingTapsRef.current >= 6) {
      void flushTaps();
      return;
    }
    if (!flushTimerRef.current) {
      flushTimerRef.current = setTimeout(() => {
        void flushTaps();
      }, 105);
    }
  }, [currentGuest, flushTaps, horseRace.phase, horseRace.targetTaps, myRaceEntry, onRequireJoin]);

  // Support Spacebar tapping on desktop during an active race
  useEffect(() => {
    if (subTab !== 'caballos' || horseRace.phase !== 'RACING' || !myRaceEntry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
        e.preventDefault();
        handleHorseTap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [subTab, horseRace.phase, myRaceEntry, handleHorseTap]);

  const handleJoinRaceClick = async () => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    setRaceError(null);
    setRaceBusy(true);
    try {
      await onJoinRace();
      playSoftTap();
    } catch (err) {
      setRaceError(err instanceof Error ? err.message : 'No pudimos anotar tu caballo.');
    } finally {
      setRaceBusy(false);
    }
  };

  const handleStartRaceClick = async () => {
    setRaceError(null);
    setRaceBusy(true);
    try {
      await onStartRace();
      playSoftTap();
    } catch (err) {
      setRaceError(err instanceof Error ? err.message : 'No se pudo largar la carrera.');
    } finally {
      setRaceBusy(false);
    }
  };

  const handleResetRaceClick = async () => {
    setRaceError(null);
    setRaceBusy(true);
    try {
      await onResetRace();
      playSoftTap();
    } catch (err) {
      setRaceError(err instanceof Error ? err.message : 'No se pudo reiniciar la pista.');
    } finally {
      setRaceBusy(false);
    }
  };

  // --- Roulette State ---
  const [selectedNumbers, setSelectedNumbers] = useState<number[]>([7]);
  const [betAmount, setBetAmount] = useState<number>(ROULETTE_MIN_BET);
  const [adminFavorChosen, setAdminFavorChosen] = useState<boolean>(true);
  const [wheelRotation, setWheelRotation] = useState<number>(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [rouletteError, setRouletteError] = useState<string | null>(null);
  const [lastSpinBanner, setLastSpinBanner] = useState<{
    chosen: number[];
    winningNumber: number;
    bet: number;
    won: boolean;
    pointsDelta: number;
    usedAdminPrivilege: boolean;
  } | null>(null);
  const spinResolveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const maxSelectableNumbers = isAdmin ? ROULETTE_ADMIN_MAX_CHOSEN : ROULETTE_MAX_CHOSEN;

  useEffect(() => {
    if (!isAdmin && selectedNumbers.length > ROULETTE_MAX_CHOSEN) {
      setSelectedNumbers((prev) => prev.slice(0, ROULETTE_MAX_CHOSEN));
    }
  }, [isAdmin, selectedNumbers.length]);

  useEffect(() => {
    return () => {
      if (spinResolveTimerRef.current) clearTimeout(spinResolveTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!currentGuest) return;
    if (currentGuest.score >= ROULETTE_MIN_BET && betAmount > currentGuest.score) {
      setBetAmount(currentGuest.score);
    }
  }, [currentGuest, betAmount]);

  const toggleRouletteNumber = (num: number) => {
    if (isSpinning) return;
    setRouletteError(null);
    setSelectedNumbers((prev) => {
      if (prev.includes(num)) {
        return prev.filter((n) => n !== num);
      }
      if (prev.length >= maxSelectableNumbers) {
        return [...prev.slice(1), num];
      }
      return [...prev, num];
    });
    playSoftTap();
  };

  const handleSpinRoulette = async () => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    if (isSpinning) return;
    if (selectedNumbers.length === 0) {
      setRouletteError('Elige al menos 1 número en el paño para girar.');
      return;
    }
    if (currentGuest.score < ROULETTE_MIN_BET) {
      setRouletteError(
        `Necesitas al menos ${ROULETTE_MIN_BET} pts ganados para girar. ¡Gana puntos en Carreras de Caballos o Juegos!`,
      );
      return;
    }
    const clampedBet = Math.max(ROULETTE_MIN_BET, Math.min(currentGuest.score, Math.round(betAmount)));
    setRouletteError(null);
    setLastSpinBanner(null);
    setIsSpinning(true);

    try {
      const chosenSnapshot = [...selectedNumbers];
      const usePrivilege = isAdmin && adminFavorChosen;
      const res = await onSpinRoulette({
        chosenNumbers: chosenSnapshot,
        bet: clampedBet,
        adminFavorChosen: usePrivilege,
      });
      const pocketIdx = ROULETTE_WHEEL_NUMBERS.indexOf(res.winningNumber);
      const nextRot = computeWheelSpinRotation(
        wheelRotation,
        pocketIdx >= 0 ? pocketIdx : 0,
        ROULETTE_WHEEL_NUMBERS.length,
        6,
      );
      setWheelRotation(nextRot);

      if (spinResolveTimerRef.current) clearTimeout(spinResolveTimerRef.current);
      spinResolveTimerRef.current = setTimeout(() => {
        setIsSpinning(false);
        setLastSpinBanner({
          chosen: chosenSnapshot,
          winningNumber: res.winningNumber,
          bet: clampedBet,
          won: res.won,
          pointsDelta: res.pointsDelta,
          usedAdminPrivilege: usePrivilege,
        });
        onApplySyncedState(res.state);
        if (res.won) {
          playFanfare();
        } else {
          playWrongTone();
        }
      }, 3250);
    } catch (err) {
      setIsSpinning(false);
      setRouletteError(err instanceof Error ? err.message : 'No pudimos girar la ruleta.');
    }
  };

  const availableScore = currentGuest?.score ?? 0;

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Timba Section Header + Player Points Balance */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between border-b border-stone-200 dark:border-zinc-800 pb-4 sm:pb-5">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 sm:text-sm">
            <Coins className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Carreras en Vivo & Ruleta de Puntos</span>
          </div>
          <h2 className="mt-0.5 font-display text-2xl short-landscape:text-xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-4xl">
            Timba de la Fiesta
          </h2>
          <p className="mt-1 max-w-2xl text-xs sm:text-base text-zinc-600 dark:text-zinc-400">
            Corre tocando rápido la pantalla para ganarle a los demás o apuesta tus puntos acumulados en la ruleta.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {currentGuest ? (
            <div className="rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2 text-xs sm:text-sm">
              <span className="text-zinc-500 dark:text-zinc-400">{currentGuest.name}: </span>
              <span className="font-mono font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                {currentGuest.score} pts disponibles
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={onRequireJoin}
              className="min-h-[42px] rounded-xl bg-rose-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
            >
              Unirme para Timbear
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs: Carreras de Caballos / Ruleta */}
      <div
        role="tablist"
        aria-label="Juegos de Timba"
        className="grid grid-cols-2 gap-1.5 rounded-xl bg-stone-200/80 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 p-1 max-w-md"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'caballos'}
          onClick={() => setSubTab('caballos')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
            subTab === 'caballos'
              ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
              : 'text-zinc-700 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
          }`}
        >
          <Flag className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Carreras de Caballos</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'ruleta'}
          onClick={() => setSubTab('ruleta')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
            subTab === 'ruleta'
              ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
              : 'text-zinc-700 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
          }`}
        >
          <Dices className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>Ruleta de Puntos</span>
        </button>
      </div>

      {/* TAB 1: CARRERAS DE CABALLOS EN VIVO */}
      {subTab === 'caballos' && (
        <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-7 space-y-5">
          {/* Controls Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                Hipódromo en Vivo · Carrera #{horseRace.raceId + 1}
              </h3>
              <p className="mt-0.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                Meta: {horseRace.targetTaps} toques · 1° puesto +{HORSE_RACE_WIN_POINTS} pts · 2° puesto +{HORSE_RACE_RUNNER_UP_POINTS} pts
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {horseRace.phase !== 'RACING' && !myRaceEntry && (
                <button
                  type="button"
                  disabled={raceBusy}
                  onClick={handleJoinRaceClick}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs sm:text-sm font-semibold text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap"
                >
                  <span>Anotar mi Caballo</span>
                </button>
              )}

              {horseRace.phase === 'LOBBY' && horseRace.entries.length > 0 && (
                <button
                  type="button"
                  disabled={raceBusy}
                  onClick={handleStartRaceClick}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <Play className="h-4 w-4" />
                  <span>¡Largar Carrera!</span>
                </button>
              )}

              {(horseRace.phase === 'FINISHED' ||
                (horseRace.phase === 'LOBBY' && horseRace.entries.length > 0)) && (
                <button
                  type="button"
                  disabled={raceBusy}
                  onClick={handleResetRaceClick}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Nueva Carrera</span>
                </button>
              )}
            </div>
          </div>

          {raceError && (
            <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-400">
              {raceError}
            </p>
          )}

          {/* Winner Podium Banner */}
          {horseRace.phase === 'FINISHED' && horseRace.winner && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/35 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <Trophy className="h-7 w-7 shrink-0 text-amber-500" />
                <div>
                  <p className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100">
                    ¡Ganó {horseRace.winner.guestName} con {horseRace.winner.horseName}!
                  </p>
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 tabular-nums">
                    Tiempo: {(horseRace.winner.durationMs / 1000).toFixed(1)}s · Suma puntos para apostar en la ruleta
                  </p>
                </div>
              </div>
              <span className="font-mono text-lg sm:text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                +{horseRace.winner.pointsEarned} pts
              </span>
            </div>
          )}

          {/* Turf Track Lanes */}
          {horseRace.entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 p-8 text-center space-y-3">
              <div className="text-4xl" aria-hidden="true">
                🏇 🏁
              </div>
              <p className="font-display text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                Pista abierta para largar
              </p>
              <p className="mx-auto max-w-md text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                Cada invitado anota su caballo desde su teléfono. Cuando estén listos, pulsen <strong>¡Largar Carrera!</strong> y toquen la pantalla sin parar hasta cruzar la meta.
              </p>
              {!myRaceEntry && (
                <button
                  type="button"
                  onClick={handleJoinRaceClick}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
                >
                  Anotar mi Caballo Ahora
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-900/20 dark:border-emerald-800/40 bg-emerald-950 p-3.5 sm:p-5 space-y-3">
              {horseRace.entries.map((entry) => {
                const isMe = currentGuest?.id === entry.guestId;
                const displayTaps = isMe
                  ? Math.min(horseRace.targetTaps, entry.taps + localExtraTaps)
                  : entry.taps;
                const displayPct = computeHorseProgressPct(displayTaps, horseRace.targetTaps);

                return (
                  <div key={entry.guestId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium text-emerald-100">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                            AVATAR_BG_MAP[entry.avatarColor] || 'bg-rose-600'
                          }`}
                        >
                          {entry.lane}
                        </span>
                        <span className="truncate font-semibold text-white">
                          {entry.horseName} · {entry.guestName} {isMe ? '(Tú)' : ''}
                        </span>
                      </div>
                      <span className="font-mono text-emerald-200 tabular-nums shrink-0">
                        {displayPct}% · {displayTaps}/{horseRace.targetTaps}
                      </span>
                    </div>

                    <div className="relative h-10 w-full overflow-hidden rounded-xl border border-emerald-700/60 bg-emerald-900/80">
                      {/* Finish Checkered Line */}
                      <div
                        aria-hidden="true"
                        className="absolute right-2 top-0 bottom-0 w-1.5 bg-amber-300/80"
                      />
                      {/* Turf Fill */}
                      <div
                        className={`h-full transition-all duration-100 ${
                          isMe ? 'bg-rose-600/75' : 'bg-emerald-600/60'
                        }`}
                        style={{ width: `${Math.max(4, displayPct)}%` }}
                      />
                      {/* Running Horse Marker */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 flex items-center gap-1 transition-all duration-100"
                        style={{
                          left: `clamp(6px, calc(${displayPct}% - 34px), calc(100% - 40px))`,
                        }}
                      >
                        <span className="text-xl leading-none select-none" aria-hidden="true">
                          🐎
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Giant Tap Pad when Racing */}
          {horseRace.phase === 'RACING' && (
            <div className="pt-1">
              {myRaceEntry ? (
                <button
                  type="button"
                  onClick={handleHorseTap}
                  className="flex min-h-[124px] sm:min-h-[144px] w-full flex-col items-center justify-center gap-1.5 rounded-2xl bg-rose-600 px-6 py-4 text-white shadow-md transition-transform hover:bg-rose-700 active:scale-[0.97] select-none touch-manipulation"
                >
                  <div className="flex items-center gap-2 text-lg sm:text-2xl font-bold">
                    <Zap className="h-6 w-6 shrink-0" />
                    <span>¡TOCA RÁPIDO PARA GALOPAR!</span>
                  </div>
                  <span className="font-mono text-xs sm:text-sm text-rose-100 tabular-nums">
                    Tu caballo ({myRaceEntry.horseName}):{' '}
                    {Math.min(horseRace.targetTaps, myRaceEntry.taps + localExtraTaps)} /{' '}
                    {horseRace.targetTaps} toques
                  </span>
                </button>
              ) : (
                <p className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 text-center text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                  Carrera en curso · Cuando termine esta tanda pulsa <strong>Nueva Carrera</strong> para anotar tu caballo.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: RULETA DE PUNTOS (1 EN 10.000 MILLONES) */}
      {subTab === 'ruleta' && (
        <div className="grid gap-5 lg:grid-cols-12 items-start">
          {/* Left: Interactive 37-Pocket European Roulette Wheel */}
          <div className="lg:col-span-5 rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 flex flex-col items-center space-y-4">
            <div className="text-center">
              <h3 className="font-display text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                Ruleta de la Timba
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Acierto paga ×{ROULETTE_WIN_MULTIPLIER} · Probabilidad real: 1 en 10.000 millones
              </p>
            </div>

            <div className="relative flex items-center justify-center py-2">
              {/* Top Pointer */}
              <div
                aria-hidden="true"
                className="absolute -top-1 left-1/2 z-20 -translate-x-1/2 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-amber-500 drop-shadow"
              />

              {/* Rotating 37-Pocket SVG Wheel */}
              <div
                className="relative h-[268px] w-[268px] sm:h-[304px] sm:w-[304px] rounded-full shadow-lg"
                style={{
                  transform: `rotate(${wheelRotation}deg)`,
                  transition: 'transform 3.2s cubic-bezier(0.12, 0.85, 0.18, 1)',
                }}
              >
                <svg viewBox="0 0 320 320" className="h-full w-full" role="img" aria-label="Ruleta de números del 0 al 36">
                  <circle cx="160" cy="160" r="158" fill="#451a03" stroke="#d97706" strokeWidth="4" />
                  {ROULETTE_WHEEL_NUMBERS.map((num, idx) => {
                    const slice = 360 / ROULETTE_WHEEL_NUMBERS.length;
                    const startDeg = idx * slice;
                    const endDeg = (idx + 1) * slice;
                    const midDeg = startDeg + slice / 2;
                    const pocketColor = getRoulettePocketColor(num);
                    const fill =
                      pocketColor === 'green'
                        ? '#059669'
                        : pocketColor === 'red'
                          ? '#dc2626'
                          : '#18181b';
                    const isPicked = selectedNumbers.includes(num);
                    const textPos = polarToCartesian(160, 160, 127, midDeg);

                    return (
                      <g key={num}>
                        <path
                          d={buildWedgePath(160, 160, 148, 86, startDeg, endDeg)}
                          fill={fill}
                          stroke={isPicked ? '#fbbf24' : '#78350f'}
                          strokeWidth={isPicked ? '2' : '0.8'}
                        />
                        <text
                          x={textPos.x}
                          y={textPos.y}
                          fill={isPicked ? '#fde68a' : '#ffffff'}
                          fontSize="8.5"
                          fontWeight="700"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${midDeg} ${textPos.x} ${textPos.y})`}
                        >
                          {num}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="160" cy="160" r="82" fill="#27272a" stroke="#f59e0b" strokeWidth="2.5" />
                  <circle cx="160" cy="160" r="24" fill="#d97706" />
                </svg>
              </div>

              {/* Center Hub Result Readout (non-rotating) */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-amber-400 bg-zinc-950/90 text-white shadow">
                  <span className="font-mono text-xl font-bold tabular-nums">
                    {isSpinning ? '···' : lastSpinBanner ? lastSpinBanner.winningNumber : '0-36'}
                  </span>
                </div>
              </div>
            </div>

            {lastSpinBanner && (
              <div
                role="status"
                aria-live="polite"
                className={`w-full rounded-xl border-2 p-3.5 text-center ${
                  lastSpinBanner.won
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100'
                    : 'border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/35 text-rose-950 dark:text-rose-100'
                }`}
              >
                <p className="text-sm font-bold">
                  {lastSpinBanner.won
                    ? lastSpinBanner.usedAdminPrivilege
                      ? `👑 ¡Acierto de Anfitrión! Salió el ${lastSpinBanner.winningNumber} (+${lastSpinBanner.pointsDelta} pts)`
                      : `🤯 ¡MILAGRO HISTÓRICO! Salió el ${lastSpinBanner.winningNumber} (+${lastSpinBanner.pointsDelta} pts)`
                    : `Salió el ${lastSpinBanner.winningNumber} · Elegiste ${lastSpinBanner.chosen.join(', ')}`}
                </p>
                <p className="mt-0.5 text-xs opacity-90">
                  {lastSpinBanner.won
                    ? lastSpinBanner.usedAdminPrivilege
                      ? 'Privilegio de administrador activo sobre los números elegidos.'
                      : '¡Acabas de romper la probabilidad de 1 en 10.000 millones!'
                    : `Se descontaron ${lastSpinBanner.bet} pts. ¡A recuperar en los Caballos!`}
                </p>
              </div>
            )}
          </div>

          {/* Right: Number Grid (0-36) + Bet Amount + Spin CTA + History */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-6 space-y-4">
              {isAdmin && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 font-medium text-emerald-900 dark:text-emerald-200">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    <span>
                      Anfitrión activo: hasta {ROULETTE_ADMIN_MAX_CHOSEN} números y privilegio sobre tu elección
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isSpinning}
                    onClick={() => setAdminFavorChosen((prev) => !prev)}
                    className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      adminFavorChosen
                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                        : 'border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {adminFavorChosen ? 'Privilegio: Sale tu número' : 'Privilegio: Modo normal'}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                    1. Elige tus números ({selectedNumbers.length}/{maxSelectableNumbers})
                  </h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Seleccionados:{' '}
                    <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                      {selectedNumbers.length > 0 ? selectedNumbers.join(', ') : 'Ninguno'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSpinning || selectedNumbers.length === 0}
                  onClick={() => setSelectedNumbers([])}
                  className="min-h-[36px] rounded-lg border border-stone-200 dark:border-zinc-700 px-3 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-40"
                >
                  Limpiar
                </button>
              </div>

              {/* 0 Pocket */}
              <button
                type="button"
                disabled={isSpinning}
                onClick={() => toggleRouletteNumber(0)}
                className={`w-full min-h-[40px] rounded-xl font-mono text-sm font-bold text-white transition-all ${
                  selectedNumbers.includes(0)
                    ? 'bg-emerald-600 ring-2 ring-amber-400 ring-offset-2 dark:ring-offset-zinc-900'
                    : 'bg-emerald-700/90 hover:bg-emerald-600'
                }`}
              >
                0
              </button>

              {/* 1..36 Number Felt Board */}
              <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
                {Array.from({ length: 36 }, (_, idx) => idx + 1).map((num) => {
                  const color = getRoulettePocketColor(num);
                  const isSelected = selectedNumbers.includes(num);
                  return (
                    <button
                      key={num}
                      type="button"
                      disabled={isSpinning}
                      onClick={() => toggleRouletteNumber(num)}
                      className={`min-h-[40px] rounded-lg font-mono text-xs sm:text-sm font-bold text-white transition-all tabular-nums ${
                        color === 'red' ? 'bg-red-600 hover:bg-red-500' : 'bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-800 dark:hover:bg-zinc-700'
                      } ${
                        isSelected
                          ? 'ring-2 ring-amber-400 ring-offset-2 dark:ring-offset-zinc-900 scale-[1.03]'
                          : 'opacity-90'
                      }`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>

              {/* 2. Bet Amount */}
              <div className="border-t border-stone-200 dark:border-zinc-800 pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    2. ¿Cuántos puntos apuestas?
                  </span>
                  <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                    Saldo: {availableScore} pts
                  </span>
                </div>

                {currentGuest && availableScore < ROULETTE_MIN_BET ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <span>
                      Necesitas al menos {ROULETTE_MIN_BET} pts para girar la ruleta.
                    </span>
                    <button
                      type="button"
                      onClick={() => setSubTab('caballos')}
                      className="min-h-[34px] rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700 whitespace-nowrap"
                    >
                      Ir a Carreras de Caballos
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {[10, 25, 50, 100].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={isSpinning || (currentGuest ? availableScore < preset : false)}
                        onClick={() => setBetAmount(preset)}
                        className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 font-mono text-xs font-bold tabular-nums transition-colors ${
                          betAmount === preset
                            ? 'border-zinc-900 dark:border-rose-500 bg-zinc-900 dark:bg-rose-600 text-white'
                            : 'border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800'
                        } disabled:opacity-40`}
                      >
                        {preset} pts
                      </button>
                    ))}
                    {currentGuest && availableScore >= ROULETTE_MIN_BET && (
                      <button
                        type="button"
                        disabled={isSpinning}
                        onClick={() => setBetAmount(availableScore)}
                        className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                          betAmount === availableScore
                            ? 'border-amber-500 bg-amber-500 text-zinc-950'
                            : 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300'
                        }`}
                      >
                        Todo ({availableScore})
                      </button>
                    )}
                  </div>
                )}

                {rouletteError && (
                  <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-400">
                    {rouletteError}
                  </p>
                )}

                <button
                  type="button"
                  disabled={
                    isSpinning ||
                    (Boolean(currentGuest) && availableScore < ROULETTE_MIN_BET) ||
                    selectedNumbers.length === 0
                  }
                  onClick={handleSpinRoulette}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm sm:text-base font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>
                    {isSpinning
                      ? 'Girando ruleta...'
                      : currentGuest
                        ? `Girar Ruleta (${Math.min(Math.max(ROULETTE_MIN_BET, betAmount), Math.max(ROULETTE_MIN_BET, availableScore))} pts)`
                        : 'Unirme y Apostar'}
                  </span>
                </button>
              </div>
            </div>

            {/* Recent Roulette History */}
            <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 space-y-3">
              <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Últimos Giros de la Fiesta
              </h4>
              {rouletteHistory.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Todavía nadie apostó en la ruleta. ¡Sé el primero en probar suerte!
                </p>
              ) : (
                <ul className="divide-y divide-stone-100 dark:divide-zinc-800 text-xs">
                  {rouletteHistory.slice(0, 8).map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.guestName}
                        </span>{' '}
                        <span className="text-zinc-600 dark:text-zinc-400">
                          eligió [{item.chosenNumbers.join(', ')}] · salió{' '}
                          <strong className="font-mono text-zinc-900 dark:text-zinc-100">
                            {item.winningNumber}
                          </strong>
                        </span>
                        <span className="ml-2 text-zinc-400 dark:text-zinc-500">
                          {formatRelativeTimeEs(item.createdAt)}
                        </span>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          item.won
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {item.pointsDelta >= 0 ? `+${item.pointsDelta}` : item.pointsDelta} pts
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
