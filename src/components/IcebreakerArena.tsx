import React, { useEffect, useState } from 'react';
import { BookOpen, Check, Handshake, Lock, Pencil, Play, Plus, Trash2, Users, Zap } from 'lucide-react';
import type {
  Guest,
  IcebreakerCompletion,
  IcebreakerMission,
  ReactionDuelState,
} from '../types/party.ts';
import { formatRelativeTimeEs } from '../utils/partyLogic.ts';
import { playAlertGo, playSoftTap, playSuccessChime } from '../utils/soundFx.ts';

interface IcebreakerArenaProps {
  missions: IcebreakerMission[];
  completions: IcebreakerCompletion[];
  duel: ReactionDuelState;
  currentGuest: Guest | null;
  isAdmin: boolean;
  onRequireJoin: () => void;
  onRequireAdmin: () => void;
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
  onStartDuel: () => Promise<void>;
  onTapDuel: () => Promise<unknown>;
}

export const IcebreakerArena: React.FC<IcebreakerArenaProps> = ({
  missions,
  completions,
  duel,
  currentGuest,
  isAdmin,
  onRequireJoin,
  onRequireAdmin,
  onCompleteMission,
  onAddMission,
  onUpdateMission,
  onDeleteMission,
  onStartDuel,
  onTapDuel,
}) => {
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);
  const [metPersonName, setMetPersonName] = useState('');
  const [note, setNote] = useState('');
  const [missionError, setMissionError] = useState<string | null>(null);
  const [duelError, setDuelError] = useState<string | null>(null);

  // Mission Bank Manager State
  const [showMissionBank, setShowMissionBank] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formPoints, setFormPoints] = useState(45);
  const [bankMsg, setBankMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) setShowMissionBank(false);
  }, [isAdmin]);

  useEffect(() => {
    if (duel.phase === 'GO') {
      playAlertGo();
    }
  }, [duel.phase, duel.roundId]);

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

  const handleDuelTap = async () => {
    if (!currentGuest) {
      onRequireJoin();
      return;
    }
    setDuelError(null);
    try {
      await onTapDuel();
      playSuccessChime();
    } catch (err) {
      setDuelError(err instanceof Error ? err.message : 'Espera la señal verde.');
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

  const alreadyTapped = currentGuest
    ? duel.winners.some((w) => w.guestId === currentGuest.id)
    : false;

  return (
    <div className="space-y-8">
      {/* Sub-section 1: Fast Reaction Duel */}
      <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-400 sm:text-sm">
              <Zap className="h-4 w-4" />
              <span>Desafío Competitivo Rápido</span>
            </div>
            <h3 className="mt-1 text-xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-2xl">
              Duelo Relámpago: ¿Quién Pulsa Primero?
            </h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Cuando la tarjeta cambie a verde en tu celular, pulsa lo más rápido posible (+80 pts al 1ro).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              playSoftTap();
              setDuelError(null);
              onStartDuel();
            }}
            disabled={duel.phase === 'WAITING'}
            className="flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 dark:hover:bg-rose-700 disabled:opacity-60 whitespace-nowrap"
          >
            <Play className="h-4 w-4" />
            <span>{duel.phase === 'WAITING' ? 'Preparando señal...' : 'Lanzar Duelo'}</span>
          </button>
        </div>

        <div className="grid gap-5 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7">
            <button
              type="button"
              onClick={duel.phase === 'GO' ? handleDuelTap : undefined}
              disabled={duel.phase !== 'GO' || alreadyTapped}
              className={`flex min-h-[190px] w-full flex-col items-center justify-center rounded-2xl border-2 px-5 py-8 text-center transition-colors ${
                duel.phase === 'GO'
                  ? alreadyTapped
                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                    : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.99]'
                  : duel.phase === 'WAITING'
                    ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-950 dark:text-amber-200'
                    : 'border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              <span className="font-display text-2xl font-semibold sm:text-3xl">
                {duel.phase === 'IDLE' && 'Pulsa "Lanzar Duelo" para competir'}
                {duel.phase === 'WAITING' && 'Manos listas... espera el verde'}
                {duel.phase === 'GO' &&
                  (alreadyTapped ? '¡Pulso registrado!' : '¡PULSA AHORA!')}
                {duel.phase === 'RESULTS' && 'Ronda terminada · Listos para otro duelo'}
              </span>
              <span className="mt-2 text-sm opacity-90">
                {duel.phase === 'GO' && !alreadyTapped
                  ? 'Toca esta zona cuanto antes'
                  : '1ro: +80 pts · 2do: +50 pts · 3ro: +30 pts'}
              </span>
            </button>
            {duelError && (
              <p className="mt-2 text-sm font-medium text-rose-700 dark:text-rose-400">
                {duelError}
              </p>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-5 flex flex-col justify-between">
            <div>
              <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Podio de la ronda actual
              </h4>
              {duel.winners.length === 0 ? (
                <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
                  Aún no hay marcas. Cuando aparezca la señal verde, los 3 más rápidos aparecen aquí.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-stone-200 dark:divide-zinc-800">
                  {duel.winners.map((w, idx) => (
                    <li key={w.guestId} className="flex items-center justify-between py-2.5 text-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          #{idx + 1}
                        </span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {w.guestName}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                        {w.reactionMs} ms · +{w.pointsEarned} pts
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-section 2: Social Icebreaker Missions + Editor */}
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
                  <label
                    htmlFor="m-title"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Título de la misión
                  </label>
                  <input
                    id="m-title"
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Ej. Encuentra a un fan del café"
                    className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="m-pts"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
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
                <label
                  htmlFor="m-desc"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Descripción para los invitados
                </label>
                <input
                  id="m-desc"
                  type="text"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Explica cómo cumplir esta misión..."
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                />
              </div>
              {bankMsg && (
                <p className="text-sm font-medium text-rose-700 dark:text-rose-400">{bankMsg}</p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                {editingId && (
                  <button
                    type="button"
                    onClick={cancelEditing}
                    className="min-h-[44px] rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-zinc-800 dark:hover:bg-rose-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>{editingId ? 'Guardar Cambios' : 'Agregar Misión'}</span>
                </button>
              </div>
            </form>

            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Misiones actuales ({missions.length})
              </h4>
              <ul className="space-y-2">
                {missions.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {m.title}
                        </span>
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
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMission(m.id)}
                        aria-label={`Eliminar misión: ${m.title}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-rose-300 dark:hover:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {missions.map((mission) => {
            const done = currentGuest
              ? completions.some(
                  (c) => c.guestId === currentGuest.id && c.missionId === mission.id,
                )
              : false;
            const isExpanded = selectedMissionId === mission.id;

            return (
              <div
                key={mission.id}
                className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                      Misión Social
                    </span>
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
                      <label
                        htmlFor={`met-${mission.id}`}
                        className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        ¿A quién conociste?
                      </label>
                      <input
                        id={`met-${mission.id}`}
                        type="text"
                        value={metPersonName}
                        onChange={(e) => setMetPersonName(e.target.value)}
                        placeholder="Nombre del invitado..."
                        className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`note-${mission.id}`}
                        className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        ¿Qué descubrieron? (opcional)
                      </label>
                      <input
                        id={`note-${mission.id}`}
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Ej. A los dos nos encanta viajar"
                        className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                      />
                    </div>
                    {missionError && (
                      <p className="text-xs text-rose-700 dark:text-rose-400">{missionError}</p>
                    )}
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMissionId(null);
                          setMissionError(null);
                        }}
                        className="min-h-[44px] rounded-xl px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-stone-100 dark:hover:bg-zinc-800"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="min-h-[44px] rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        Registrar Conexión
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
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-stone-100 dark:hover:bg-zinc-800"
                  >
                    <Users className="h-4 w-4" />
                    <span>Completar Misión</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Live Connections Feed */}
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
