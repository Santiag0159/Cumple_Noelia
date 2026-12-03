import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Lock, Plus, RotateCw, Sparkles, Trash2 } from 'lucide-react';
import type { Guest, WheelChallenge, WheelSpinState } from '../types/party.ts';
import { playSoftTap, playSuccessChime, playWheelSpinFx } from '../utils/soundFx.ts';

interface WheelGameProps {
  challenges: WheelChallenge[];
  wheel: WheelSpinState;
  currentGuest: Guest | null;
  isAdmin: boolean;
  onRequireJoin: () => void;
  onRequireAdmin: () => void;
  onSpin: () => Promise<void>;
  onComplete: () => Promise<void>;
  onAddChallenge: (payload: {
    title: string;
    category: string;
    prompt: string;
    points: number;
  }) => Promise<void>;
  onDeleteChallenge: (challengeId: string) => Promise<void>;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSector(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return ['M', cx, cy, 'L', start.x, start.y, 'A', r, r, 0, largeArcFlag, 0, end.x, end.y, 'Z'].join(' ');
}

export const WheelGame: React.FC<WheelGameProps> = ({
  challenges,
  wheel,
  currentGuest,
  isAdmin,
  onRequireJoin,
  onRequireAdmin,
  onSpin,
  onComplete,
  onAddChallenge,
  onDeleteChallenge,
}) => {
  const [showBank, setShowBank] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Rompehielos');
  const [prompt, setPrompt] = useState('');
  const [points, setPoints] = useState(75);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [bankErr, setBankErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) setShowBank(false);
  }, [isAdmin]);

  const selectedChallenge =
    challenges.find((c) => c.id === wheel.selectedChallengeId) || challenges[0] || null;
  const hasClaimed = currentGuest ? wheel.completedBy.includes(currentGuest.id) : false;

  const sliceAngle = challenges.length > 0 ? 360 / challenges.length : 45;

  const handleSpin = async () => {
    setErrMsg(null);
    playWheelSpinFx();
    try {
      await onSpin();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'No se pudo girar la ruleta.');
    }
  };

  const handleComplete = async () => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    setErrMsg(null);
    try {
      await onComplete();
      playSuccessChime();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Error al registrar reto.');
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBankErr(null);
    try {
      await onAddChallenge({ title, category, prompt, points });
      setTitle('');
      setPrompt('');
      playSuccessChime();
    } catch (err) {
      setBankErr(err instanceof Error ? err.message : 'Completa los campos del reto.');
    }
  };

  const handleDelete = async (id: string) => {
    setBankErr(null);
    try {
      await onDeleteChallenge(id);
      playSoftTap();
    } catch (err) {
      setBankErr(err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-zinc-800 pb-4">
        <div>
          <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-2xl">
            Ruleta de Retos
          </h3>
          <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
            Desafíos rápidos para romper el hielo en grupo
          </p>
        </div>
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
            <span className="tabular-nums">Banco de Desafíos ({challenges.length})</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onRequireAdmin}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap transition-colors"
          >
            <Lock className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
            <span className="tabular-nums">Admin · Desafíos ({challenges.length})</span>
          </button>
        )}
      </div>

      {showBank && isAdmin && (
        <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900 p-4 sm:p-6 space-y-6">
          <form
            onSubmit={handleAdd}
            className="space-y-4 border-b border-stone-200 dark:border-zinc-800 pb-6"
          >
            <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Agregar desafío personalizado a la ruleta
            </h4>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="w-title"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Nombre corto
                </label>
                <input
                  id="w-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Baile en Pareja"
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                />
              </div>
              <div>
                <label
                  htmlFor="w-cat"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Categoría
                </label>
                <input
                  id="w-cat"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label
                  htmlFor="w-pts"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Puntos
                </label>
                <input
                  id="w-pts"
                  type="number"
                  min={25}
                  max={200}
                  step={5}
                  value={points}
                  onChange={(e) => setPoints(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm font-mono text-zinc-900 dark:text-zinc-100 tabular-nums"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="w-prompt"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Instrucciones del reto
              </label>
              <input
                id="w-prompt"
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe qué deben hacer los invitados..."
                className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
              />
            </div>
            {bankErr && (
              <p className="text-sm font-medium text-rose-700 dark:text-rose-400">{bankErr}</p>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                className="flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 dark:hover:bg-rose-700"
              >
                <Plus className="h-4 w-4" />
                <span>Añadir a la Ruleta</span>
              </button>
            </div>
          </form>

          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Desafíos activos ({challenges.length})
            </h4>
            <ul className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {challenges.map((ch) => (
                <li
                  key={ch.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">{ch.title}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-rose-700 dark:text-rose-400 font-medium">{ch.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300 tabular-nums">
                        +{ch.points} pts
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{ch.prompt}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(ch.id)}
                    aria-label={`Eliminar desafío: ${ch.title}`}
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

      <div className="grid items-center gap-8 lg:grid-cols-12">
        {/* SVG Wheel */}
        <div className="flex flex-col items-center lg:col-span-6">
          <div className="relative flex items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute -top-3 z-20 h-0 w-0 border-x-[12px] border-t-[22px] border-x-transparent border-t-zinc-900 dark:border-t-white drop-shadow"
            />
            <div className="relative h-[284px] w-[284px] sm:h-[350px] sm:w-[350px]">
              <svg
                viewBox="0 0 360 360"
                className="h-full w-full drop-shadow-md"
                style={{
                  transform: `rotate(${wheel.targetRotation}deg)`,
                  transition: 'transform 3.6s cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <circle cx="180" cy="180" r="174" fill="#FFFFFF" stroke="#E7E5E4" strokeWidth="4" />
                {challenges.map((ch, idx) => {
                  const start = idx * sliceAngle;
                  const end = start + sliceAngle;
                  const mid = start + sliceAngle / 2;
                  const textPos = polarToCartesian(180, 180, 104, mid);
                  return (
                    <g key={ch.id}>
                      <path
                        d={describeSector(180, 180, 168, start, end)}
                        fill={ch.color}
                        stroke="#FFFFFF"
                        strokeWidth="2.5"
                      />
                      <text
                        x={textPos.x}
                        y={textPos.y}
                        fill="#FFFFFF"
                        fontSize="10.5"
                        fontWeight="700"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        transform={`rotate(${mid - 90}, ${textPos.x}, ${textPos.y})`}
                      >
                        {ch.title.length > 17 ? `${ch.title.slice(0, 16)}…` : ch.title}
                      </text>
                    </g>
                  );
                })}
                <circle cx="180" cy="180" r="32" fill="#FFFFFF" stroke="#18181B" strokeWidth="3" />
              </svg>

              <button
                type="button"
                onClick={handleSpin}
                disabled={wheel.isSpinning}
                aria-label="Girar ruleta de retos"
                className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-900 text-xs font-bold text-white shadow-md transition-transform hover:scale-105 active:scale-95 disabled:opacity-70"
              >
                {wheel.isSpinning ? '...' : 'GIRAR'}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSpin}
            disabled={wheel.isSpinning}
            className="mt-5 flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-base font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            <RotateCw className={`h-4 w-4 ${wheel.isSpinning ? 'animate-spin' : ''}`} />
            <span>{wheel.isSpinning ? 'Girando Ruleta...' : 'Girar Ruleta'}</span>
          </button>
        </div>

        {/* Active Challenge Panel */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 space-y-5">
            {wheel.selectedChallengeId && selectedChallenge ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                  <span className="font-semibold text-rose-700 dark:text-rose-400">
                    {selectedChallenge.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    +{selectedChallenge.points} pts
                  </span>
                  {wheel.activeGuestName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Giro de {wheel.activeGuestName}</span>
                    </>
                  )}
                </div>

                <h4 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-3xl">
                  {selectedChallenge.title}
                </h4>

                <p className="text-base leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {selectedChallenge.prompt}
                </p>

                <div className="border-t border-stone-200 dark:border-zinc-800 pt-5 space-y-3">
                  <button
                    type="button"
                    disabled={wheel.isSpinning || hasClaimed}
                    onClick={handleComplete}
                    className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold transition-colors ${
                      hasClaimed
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-zinc-900 dark:bg-rose-600 text-white hover:bg-zinc-800 dark:hover:bg-rose-700 disabled:opacity-60'
                    }`}
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    <span>
                      {hasClaimed
                        ? `Reto reclamado (+${selectedChallenge.points} pts)`
                        : `¡Reto Completado! (+${selectedChallenge.points} pts)`}
                    </span>
                  </button>
                  {wheel.completedBy.length > 0 && (
                    <p className="text-center text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {wheel.completedBy.length}{' '}
                      {wheel.completedBy.length === 1 ? 'persona completó' : 'personas completaron'} este reto
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="py-6 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h4 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                  ¡Gira para descubrir el primer reto!
                </h4>
                <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Todos los celulares verán en qué desafío cae la ruleta al mismo tiempo. Quien lo cumpla suma puntos al instante.
                </p>
              </div>
            )}

            {errMsg && (
              <p className="text-sm font-medium text-rose-700 dark:text-rose-400">{errMsg}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
