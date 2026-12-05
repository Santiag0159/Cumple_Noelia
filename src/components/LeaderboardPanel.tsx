import React from 'react';
import { Coins, Crown, Medal, Trophy } from 'lucide-react';
import type { AvatarPaletteKey, Guest } from '../types/party.ts';
import { rankGuests } from '../utils/partyLogic.ts';

interface LeaderboardPanelProps {
  guests: Guest[];
  currentGuestId: string | null;
  onGoToTimba: () => void;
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

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  guests,
  currentGuestId,
  onGoToTimba,
}) => {
  const ranked = rankGuests(guests);
  const podium = ranked.slice(0, 3);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="font-display text-3xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-4xl">
            Ranking Global en Vivo
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400 sm:text-base">
            Todos los puntos de Quiz por Género, Animales, Duelo, Timba y Fotos se suman al instante.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
            {ranked.length} {ranked.length === 1 ? 'jugador activo' : 'jugadores activos'}
          </span>
          <button
            type="button"
            onClick={onGoToTimba}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs sm:text-sm font-bold text-zinc-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
          >
            <Coins className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Ir a la Timba →</span>
          </button>
        </div>
      </div>

      {ranked.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center space-y-3">
          <Trophy className="mx-auto h-9 w-9 text-amber-500" />
          <p className="font-display text-xl font-semibold text-zinc-900 dark:text-zinc-100">
            El marcador está en cero
          </p>
          <p className="mx-auto max-w-md text-sm text-zinc-600 dark:text-zinc-400">
            Cuando los invitados escaneen el código QR e ingresen su nombre, sus puntajes aparecerán aquí en tiempo real.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onGoToTimba}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
            >
              <Coins className="h-4 w-4 shrink-0" />
              <span>Entrar a Timba (Caballos y Ruleta)</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid gap-4 sm:grid-cols-3">
            {podium.map((guest, idx) => {
              const isFirst = idx === 0;
              const isMe = guest.id === currentGuestId;
              return (
                <div
                  key={guest.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                    isFirst
                      ? 'border-amber-300 dark:border-amber-700/70 bg-amber-50/60 dark:bg-amber-950/25'
                      : 'border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-bold text-white ${
                          AVATAR_BG_MAP[guest.avatarColor] || 'bg-rose-600'
                        }`}
                      >
                        {guest.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                          {guest.name} {isMe ? '(Tú)' : ''}
                        </p>
                        <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">
                          {guest.relation}
                        </p>
                      </div>
                    </div>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700">
                      {idx === 0 ? (
                        <Crown className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                      ) : idx === 1 ? (
                        <Medal className="h-5 w-5 text-zinc-500 dark:text-zinc-400" />
                      ) : (
                        <Trophy className="h-4 w-4 text-amber-800 dark:text-amber-500" />
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="font-mono text-3xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {guest.score}{' '}
                      <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">pts</span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                      Trivia {guest.scoreBreakdown.trivia} · Retos {guest.scoreBreakdown.challenges} · Social{' '}
                      {guest.scoreBreakdown.icebreakers} · Fotos {guest.scoreBreakdown.photos}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mobile Card List (< sm) */}
          <div className="space-y-2.5 sm:hidden">
            {ranked.map((guest, idx) => {
              const isMe = guest.id === currentGuestId;
              return (
                <div
                  key={guest.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-4 ${
                    isMe
                      ? 'border-rose-300 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/30'
                      : 'border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-sm font-bold text-zinc-700 dark:text-zinc-300 tabular-nums w-6">
                      #{idx + 1}
                    </span>
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                        AVATAR_BG_MAP[guest.avatarColor] || 'bg-rose-600'
                      }`}
                    >
                      {guest.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {guest.name} {isMe ? '· Tú' : ''}
                      </p>
                      <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                        {guest.relation}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-lg font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {guest.score}
                    </span>
                    <span className="ml-1 text-xs text-zinc-500 dark:text-zinc-400">pts</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (sm+) */}
          <div className="hidden sm:block overflow-hidden rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950/60 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                    <th className="py-3.5 pl-5 pr-3">Puesto</th>
                    <th className="px-3 py-3.5">Invitado</th>
                    <th className="px-3 py-3.5">Trivia</th>
                    <th className="px-3 py-3.5">Retos</th>
                    <th className="hidden md:table-cell px-3 py-3.5">Social</th>
                    <th className="hidden md:table-cell px-3 py-3.5">Fotos</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-zinc-800 text-sm">
                  {ranked.map((guest, idx) => {
                    const isMe = guest.id === currentGuestId;
                    return (
                      <tr
                        key={guest.id}
                        className={
                          isMe
                            ? 'bg-rose-50/50 dark:bg-rose-950/25'
                            : 'hover:bg-stone-50/70 dark:hover:bg-zinc-800/40'
                        }
                      >
                        <td className="py-3.5 pl-5 pr-3 font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          #{idx + 1}
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                                AVATAR_BG_MAP[guest.avatarColor] || 'bg-rose-600'
                              }`}
                            >
                              {guest.name.charAt(0).toUpperCase()}
                            </span>
                            <div>
                              <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                                {guest.name} {isMe ? '· Tú' : ''}
                              </div>
                              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                {guest.relation}
                                {guest.funFact ? ` · ${guest.funFact}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
                          {guest.scoreBreakdown.trivia}
                        </td>
                        <td className="px-3 py-3.5 font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
                          {guest.scoreBreakdown.challenges}
                        </td>
                        <td className="hidden md:table-cell px-3 py-3.5 font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
                          {guest.scoreBreakdown.icebreakers}
                        </td>
                        <td className="hidden md:table-cell px-3 py-3.5 font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
                          {guest.scoreBreakdown.photos}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right font-mono text-base font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {guest.score}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
