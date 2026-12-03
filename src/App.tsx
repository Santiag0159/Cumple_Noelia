import React, { useEffect, useState } from 'react';
import {
  Camera,
  Dices,
  Gamepad2,
  Handshake,
  Home,
  MessageSquareHeart,
  Moon,
  QrCode,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HERO_BIRTHDAY_IMAGE } from './data/partySeed.ts';
import { usePartySync } from './hooks/usePartySync.ts';
import { useThemePreference } from './hooks/useThemePreference.ts';
import { QrJoinModal } from './components/QrJoinModal.tsx';
import { TriviaGame } from './components/TriviaGame.tsx';
import { WheelGame } from './components/WheelGame.tsx';
import { IcebreakerArena } from './components/IcebreakerArena.tsx';
import { PhotoGallery } from './components/PhotoGallery.tsx';
import { WishesWall } from './components/WishesWall.tsx';
import { LeaderboardPanel } from './components/LeaderboardPanel.tsx';
import { getSoundMuted, setSoundMuted } from './utils/soundFx.ts';

type SectionKey = 'inicio' | 'juegos' | 'galeria' | 'mensajes' | 'ranking';
type GameTabKey = 'trivia' | 'ruleta' | 'rompehielos';

export default function App() {
  const {
    partyState,
    loading,
    error,
    guestId,
    currentGuest,
    adminStatus,
    toasts,
    claimAdmin,
    loginAdmin,
    logoutAdmin,
    exportBackup,
    joinParty,
    updateConfig,
    startTrivia,
    nextTrivia,
    revealTrivia,
    answerTrivia,
    addTriviaQuestion,
    deleteTriviaQuestion,
    spinWheel,
    completeWheelChallenge,
    addWheelChallenge,
    deleteWheelChallenge,
    completeIcebreaker,
    addIcebreakerMission,
    updateIcebreakerMission,
    deleteIcebreakerMission,
    resetPartyToZero,
    startDuel,
    tapDuel,
    submitWish,
    toggleWishHeart,
    uploadPhoto,
    togglePhotoVote,
  } = usePartySync();

  const { preference, resolvedTheme, setThemePreference, toggleTheme } = useThemePreference();

  const [activeSection, setActiveSection] = useState<SectionKey>('inicio');
  const [activeGame, setActiveGame] = useState<GameTabKey>('trivia');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'join' | 'qr' | 'host'>('join');
  const [muted, setMuted] = useState<boolean>(getSoundMuted());

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('join') === '1' && !currentGuest) {
      setModalTab('join');
      setModalOpen(true);
    }
  }, [currentGuest]);

  const openModal = (tab: 'join' | 'qr' | 'host') => {
    setModalTab(tab);
    setModalOpen(true);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setSoundMuted(next);
    setMuted(next);
  };

  const themeTitle =
    preference === 'system'
      ? `Modo automático según sistema (${resolvedTheme === 'dark' ? 'Noche' : 'Día'})`
      : resolvedTheme === 'dark'
        ? 'Modo noche activo (toca para cambiar)'
        : 'Modo claro activo (toca para cambiar)';

  if (loading && !partyState) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] dark:bg-zinc-950 px-4">
        <div className="text-center space-y-2">
          <p className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
            Preparando la fiesta...
          </p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Conectando sala en vivo</p>
        </div>
      </div>
    );
  }

  if (error || !partyState) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] dark:bg-zinc-950 px-4">
        <div className="max-w-md rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-center space-y-3">
          <p className="font-display text-xl font-semibold text-zinc-900 dark:text-zinc-100">
            No pudimos conectar con la fiesta
          </p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {error || 'Intenta recargar la página.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const {
    config,
    guests,
    questions,
    trivia,
    wheelChallenges,
    wheel,
    icebreakerMissions,
    icebreakerCompletions,
    reactionDuel,
    wishes,
    photos,
  } = partyState;

  const navItems: Array<{ key: SectionKey; label: string }> = [
    { key: 'inicio', label: 'Inicio' },
    { key: 'juegos', label: 'Juegos' },
    { key: 'galeria', label: 'Galería' },
    { key: 'mensajes', label: 'Mensajes' },
    { key: 'ranking', label: 'Ranking' },
  ];

  const totalVotes = photos.reduce((acc, p) => acc + p.votes, 0);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#FAF8F5] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 pb-24 md:pb-10 transition-colors duration-200">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-stone-200/90 dark:border-zinc-800/90 bg-[#FAF8F5]/95 dark:bg-zinc-950/95 backdrop-blur-md">
        <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 md:h-16 md:gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveSection('inicio')}
            className="font-display text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0 hover:text-rose-700 dark:hover:text-rose-400 transition-colors sm:text-lg"
          >
            {config.partyTitle}
          </button>

          {/* Zone 2: 5 concise single-line text links */}
          <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-6">
            {navItems.map((item) => {
              const isActive = activeSection === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveSection(item.key)}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    isActive
                      ? 'border-rose-600 text-zinc-950 dark:text-white'
                      : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme icon + 1 primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="theme-toggle"
              aria-label={resolvedTheme === 'dark' ? 'Cambiar a modo claro' : 'Activar modo noche'}
              title={themeTitle}
              className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 sm:h-[18px] sm:w-[18px] text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => openModal(currentGuest ? 'qr' : 'join')}
              className="flex min-h-[40px] sm:min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap shrink-0 sm:px-4 sm:text-sm"
            >
              <QrCode className="h-4 w-4" />
              <span className="max-w-[110px] truncate sm:max-w-none">
                {currentGuest ? `QR · ${currentGuest.name}` : 'Unirse / QR'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Live Activity Toasts */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-20 right-4 z-40 flex flex-col items-end gap-2 md:bottom-6 md:right-6"
        >
          {toasts.slice(-2).map((t) => (
            <div
              key={t.id}
              className="max-w-[85vw] rounded-xl border border-stone-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 px-4 py-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-100 shadow-lg backdrop-blur-sm"
            >
              {t.message}
            </div>
          ))}
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-10 space-y-8 sm:space-y-12">
        {activeSection === 'inicio' && (
          <div className="space-y-8 sm:space-y-10">
            {/* Mobile-First + Desktop Split Hero */}
            <section className="grid items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                <div className="text-xs font-medium text-rose-700 dark:text-rose-400 sm:text-sm">
                  Celebración Interactiva · Sala {config.roomCode}
                </div>
                <h1 className="font-display text-3xl font-bold leading-[1.1] tracking-tight text-zinc-950 dark:text-white sm:text-5xl [text-wrap:balance]">
                  ¡Feliz cumpleaños, {config.honoreeName}!
                </h1>
                <p className="max-w-xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-300 sm:text-lg">
                  {config.welcomeNote}
                </p>

                <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                  <button
                    type="button"
                    onClick={() => openModal('join')}
                    className="min-h-[48px] w-full sm:w-auto rounded-xl bg-rose-600 px-6 py-3 text-base font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
                  >
                    {currentGuest
                      ? `Jugando como ${currentGuest.name} (${currentGuest.score} pts)`
                      : 'Unirme con mi Nombre'}
                  </button>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openModal('qr')}
                      className="flex min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-5 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap sm:text-base"
                    >
                      <QrCode className="h-5 w-5 text-zinc-700 dark:text-zinc-300" />
                      <span>Mostrar Código QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleMute}
                      aria-label={muted ? 'Activar sonidos de juego' : 'Silenciar sonidos de juego'}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800"
                    >
                      {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative flex h-full min-h-[340px] sm:min-h-[420px] items-center justify-center overflow-hidden rounded-2xl border border-stone-200 dark:border-zinc-800 bg-zinc-950">
                  <img
                    src={HERO_BIRTHDAY_IMAGE}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl"
                  />
                  <img
                    src={HERO_BIRTHDAY_IMAGE}
                    alt={`Celebración de cumpleaños de ${config.honoreeName}`}
                    referrerPolicy="no-referrer"
                    className="relative z-10 h-full max-h-[460px] w-full object-contain"
                  />
                </div>
              </div>
            </section>

            {/* Full-Width 4-Column Live Party Stats Strip */}
            <section
              aria-label="Resumen de la fiesta en vivo"
              className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-4"
            >
              <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Invitados</p>
                <p className="mt-1 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums sm:text-3xl">
                  {guests.length}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Preguntas y Retos
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums sm:text-3xl">
                  {questions.length + wheelChallenges.length}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Fotos y Votos</p>
                <p className="mt-1 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums sm:text-3xl">
                  {photos.length} · {totalVotes}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Felicitaciones</p>
                <p className="mt-1 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums sm:text-3xl">
                  {wishes.length}
                </p>
              </div>
            </section>

            {/* Interactive Stations Grid */}
            <section className="space-y-4 sm:space-y-5">
              <div>
                <h2 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-3xl">
                  Estaciones de la Fiesta
                </h2>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  Toca cualquier tarjeta para jugar o compartir desde tu celular
                </p>
              </div>

              <div className="grid gap-3.5 sm:gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <button
                  type="button"
                  onClick={() => {
                    setActiveGame('trivia');
                    setActiveSection('juegos');
                  }}
                  className="flex min-h-[120px] flex-col justify-between rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-left transition-colors hover:border-rose-300 dark:hover:border-rose-700 hover:bg-rose-50/20 dark:hover:bg-rose-950/20 sm:p-6"
                >
                  <div>
                    <Gamepad2 className="h-6 w-6 text-rose-600 dark:text-rose-400" />
                    <h3 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                      Trivia de Puntos
                    </h3>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      Cultura general y preguntas sobre {config.honoreeName}.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-rose-700 dark:text-rose-400">
                    Ir a Trivia →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveGame('ruleta');
                    setActiveSection('juegos');
                  }}
                  className="flex min-h-[120px] flex-col justify-between rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-left transition-colors hover:border-amber-300 dark:hover:border-amber-700 hover:bg-amber-50/20 dark:hover:bg-amber-950/20 sm:p-6"
                >
                  <div>
                    <Dices className="h-6 w-6 text-amber-600 dark:text-amber-400" />
                    <h3 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                      Ruleta de Retos
                    </h3>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      Desafíos rápidos, mímica y brindis en vivo.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    Girar Ruleta →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveGame('rompehielos');
                    setActiveSection('juegos');
                  }}
                  className="flex min-h-[120px] flex-col justify-between rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-left transition-colors hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/20 dark:hover:bg-emerald-950/20 sm:p-6"
                >
                  <div>
                    <Handshake className="h-6 w-6 text-emerald-700 dark:text-emerald-400" />
                    <h3 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                      Rompehielos y Duelo
                    </h3>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      Misiones sociales y duelo relámpago de reflejos.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Conectar Ahora →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('galeria')}
                  className="flex min-h-[120px] flex-col justify-between rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-left transition-colors hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-stone-50 dark:hover:bg-zinc-800/60 sm:p-6"
                >
                  <div>
                    <Camera className="h-6 w-6 text-zinc-800 dark:text-zinc-200" />
                    <h3 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                      Fotos y Votación
                    </h3>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      Sube recuerdos y vota por la mejor foto de la noche.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-zinc-900 dark:text-zinc-200">
                    Abrir Galería →
                  </span>
                </button>
              </div>
            </section>
          </div>
        )}

        {activeSection === 'juegos' && (
          <div className="space-y-6 sm:space-y-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-4xl">
                  Zona de Juegos Grupales
                </h2>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400 sm:text-base">
                  Compite en vivo desde tu celular · Solo el admin edita preguntas y retos.
                </p>
              </div>

              {/* Game Mode Segmented Selector */}
              <div
                role="tablist"
                aria-label="Seleccionar juego interactivo"
                className="grid grid-cols-3 gap-1 rounded-xl bg-stone-200/75 dark:bg-zinc-800/90 p-1 sm:flex sm:items-center"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeGame === 'trivia'}
                  onClick={() => setActiveGame('trivia')}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap sm:px-4 sm:text-sm ${
                    activeGame === 'trivia'
                      ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                >
                  <Gamepad2 className="h-4 w-4 shrink-0" />
                  <span>Trivia</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeGame === 'ruleta'}
                  onClick={() => setActiveGame('ruleta')}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap sm:px-4 sm:text-sm ${
                    activeGame === 'ruleta'
                      ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                >
                  <Dices className="h-4 w-4 shrink-0" />
                  <span>Ruleta</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeGame === 'rompehielos'}
                  onClick={() => setActiveGame('rompehielos')}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap sm:px-4 sm:text-sm ${
                    activeGame === 'rompehielos'
                      ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                >
                  <Handshake className="h-4 w-4 shrink-0" />
                  <span>Misiones</span>
                </button>
              </div>
            </div>

            {activeGame === 'trivia' && (
              <TriviaGame
                trivia={trivia}
                questions={questions}
                guests={guests}
                currentGuest={currentGuest}
                honoreeName={config.honoreeName}
                isAdmin={adminStatus.isAdmin}
                onRequireJoin={() => openModal('join')}
                onRequireAdmin={() => openModal('host')}
                onStart={startTrivia}
                onNext={nextTrivia}
                onReveal={revealTrivia}
                onAnswer={answerTrivia}
                onAddQuestion={addTriviaQuestion}
                onDeleteQuestion={deleteTriviaQuestion}
              />
            )}

            {activeGame === 'ruleta' && (
              <WheelGame
                challenges={wheelChallenges}
                wheel={wheel}
                currentGuest={currentGuest}
                isAdmin={adminStatus.isAdmin}
                onRequireJoin={() => openModal('join')}
                onRequireAdmin={() => openModal('host')}
                onSpin={spinWheel}
                onComplete={completeWheelChallenge}
                onAddChallenge={addWheelChallenge}
                onDeleteChallenge={deleteWheelChallenge}
              />
            )}

            {activeGame === 'rompehielos' && (
              <IcebreakerArena
                missions={icebreakerMissions}
                completions={icebreakerCompletions}
                duel={reactionDuel}
                currentGuest={currentGuest}
                isAdmin={adminStatus.isAdmin}
                onRequireJoin={() => openModal('join')}
                onRequireAdmin={() => openModal('host')}
                onCompleteMission={completeIcebreaker}
                onAddMission={addIcebreakerMission}
                onUpdateMission={updateIcebreakerMission}
                onDeleteMission={deleteIcebreakerMission}
                onStartDuel={startDuel}
                onTapDuel={tapDuel}
              />
            )}
          </div>
        )}

        {activeSection === 'galeria' && (
          <PhotoGallery
            photos={photos}
            currentGuest={currentGuest}
            guestId={guestId}
            onRequireJoin={() => openModal('join')}
            onUploadPhoto={uploadPhoto}
            onToggleVote={togglePhotoVote}
          />
        )}

        {activeSection === 'mensajes' && (
          <WishesWall
            honoreeName={config.honoreeName}
            wishes={wishes}
            currentGuest={currentGuest}
            guestId={guestId}
            onSubmitWish={submitWish}
            onToggleHeart={toggleWishHeart}
          />
        )}

        {activeSection === 'ranking' && (
          <LeaderboardPanel guests={guests} currentGuestId={guestId} />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="mx-auto max-w-6xl border-t border-stone-200 dark:border-zinc-800 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <span>
            {config.partyTitle} · Sala {config.roomCode}
          </span>
          <button
            type="button"
            onClick={() => openModal('host')}
            className="min-h-[40px] font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
          >
            Configuración de Anfitrión
          </button>
        </div>
      </footer>

      {/* Mobile Bottom Thumb Navigation (< 15% sticky height combined with 52px top bar) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-0 left-0 right-0 z-30 grid h-[60px] grid-cols-5 border-t border-stone-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md md:hidden"
      >
        {(
          [
            { key: 'inicio', label: 'Inicio', Icon: Home },
            { key: 'juegos', label: 'Juegos', Icon: Gamepad2 },
            { key: 'galeria', label: 'Galería', Icon: Camera },
            { key: 'mensajes', label: 'Mensajes', Icon: MessageSquareHeart },
            { key: 'ranking', label: 'Ranking', Icon: Trophy },
          ] as const
        ).map(({ key, label, Icon }) => {
          const active = activeSection === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveSection(key)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? 'text-rose-600 dark:text-rose-400' : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* QR + Join + Host Config Modal */}
      <QrJoinModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        config={config}
        currentGuest={currentGuest}
        adminStatus={adminStatus}
        initialTab={modalTab}
        themePreference={preference}
        onChangeTheme={setThemePreference}
        onJoin={joinParty}
        onUpdateConfig={updateConfig}
        onResetParty={resetPartyToZero}
        onClaimAdmin={claimAdmin}
        onLoginAdmin={loginAdmin}
        onLogoutAdmin={logoutAdmin}
        onExportBackup={exportBackup}
      />
    </div>
  );
}
