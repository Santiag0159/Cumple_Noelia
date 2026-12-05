import React, { useEffect, useState } from 'react';
import {
  Camera,
  Coins,
  Copyright,
  Gamepad2,
  HeartHandshake,
  Home,
  Lock,
  MessageSquareHeart,
  Moon,
  PawPrint,
  QrCode,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { HERO_BIRTHDAY_IMAGE } from './data/partySeed.ts';
import { usePartySync } from './hooks/usePartySync.ts';
import { useThemePreference } from './hooks/useThemePreference.ts';
import { QrJoinModal } from './components/QrJoinModal.tsx';
import { PrivateMessageModal } from './components/PrivateMessageModal.tsx';
import { GenderQuizGame } from './components/GenderQuizGame.tsx';
import { AnimalGuessGame } from './components/AnimalGuessGame.tsx';
import { PreguntadosDuelGame } from './components/PreguntadosDuelGame.tsx';
import { TimbaSection } from './components/TimbaSection.tsx';
import { PhotoGallery } from './components/PhotoGallery.tsx';
import { WishesWall } from './components/WishesWall.tsx';
import { LeaderboardPanel } from './components/LeaderboardPanel.tsx';
import { getSoundMuted, setSoundMuted } from './utils/soundFx.ts';

type SectionKey = 'inicio' | 'juegos' | 'timba' | 'galeria' | 'mensajes' | 'ranking';
type GameTabKey = 'quiz' | 'animales' | 'duelo';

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
    startGenderQuiz,
    nextGenderQuiz,
    selectQuizOption,
    skipQuizQuestion,
    stopGenderQuiz,
    addTriviaQuestion,
    deleteTriviaQuestion,
    startAnimalRound,
    recordAnimalQuestion,
    claimAnimalWin,
    claimAnimalFail,
    skipAnimalCard,
    addAnimalCard,
    deleteAnimalCard,
    startPreguntadosDuel,
    answerPreguntadosDuel,
    revealPreguntadosDuel,
    finishPreguntadosMatch,
    addDuelQuestion,
    deleteDuelQuestion,
    completeIcebreaker,
    addIcebreakerMission,
    updateIcebreakerMission,
    deleteIcebreakerMission,
    resetPartyToZero,
    submitWish,
    toggleWishHeart,
    uploadPhoto,
    togglePhotoVote,
    submitPrivateMessage,
    fetchPrivateMessages,
    deletePrivateMessage,
    joinHorseRace,
    startHorseRace,
    tapHorseRace,
    resetHorseRace,
    spinRoulette,
    applySyncedState,
  } = usePartySync();

  const { preference, resolvedTheme, setThemePreference, toggleTheme } = useThemePreference();

  const [activeSection, setActiveSection] = useState<SectionKey>('inicio');
  const [activeGame, setActiveGame] = useState<GameTabKey>('quiz');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'join' | 'qr' | 'host'>('join');
  const [privateModalOpen, setPrivateModalOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(getSoundMuted());

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('join') === '1' && !currentGuest) {
      setModalTab('join');
      setModalOpen(true);
    }
  }, [currentGuest]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeSection, activeGame]);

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
    genderQuizzes,
    animalCards,
    animalGame,
    duelQuestions,
    preguntadosDuel,
    icebreakerMissions,
    icebreakerCompletions,
    wishes,
    photos,
    horseRace,
    rouletteHistory,
  } = partyState;

  const navItems: Array<{ key: SectionKey; label: string }> = [
    { key: 'inicio', label: 'Inicio' },
    { key: 'juegos', label: 'Juegos' },
    { key: 'timba', label: 'Timba' },
    { key: 'galeria', label: 'Galería' },
    { key: 'mensajes', label: 'Mensajes' },
    { key: 'ranking', label: 'Ranking' },
  ];

  const totalVotes = photos.reduce((acc, p) => acc + p.votes, 0);

  return (
    <div className="min-h-screen overflow-x-clip bg-[#FAF8F5] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 pb-24 short-landscape:pb-16 md:pb-10 transition-colors duration-200">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-stone-200/90 dark:border-zinc-800/90 bg-[#FAF8F5]/95 dark:bg-zinc-950/95 backdrop-blur-md">
        <div className="mx-auto flex h-13 short-landscape:h-11 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 md:h-16 md:gap-8">
          <button
            type="button"
            onClick={() => setActiveSection('inicio')}
            className="font-display text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0 hover:text-rose-700 dark:hover:text-rose-400 transition-colors sm:text-lg"
          >
            {config.partyTitle}
          </button>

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
          className="pointer-events-none fixed bottom-[70px] left-4 right-4 z-40 flex flex-col items-center gap-2 md:top-auto md:left-auto md:bottom-6 md:right-6 md:items-end"
        >
          {toasts.slice(-1).map((t) => (
            <div
              key={t.id}
              className="max-w-[92vw] rounded-xl border border-stone-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 px-4 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-100 shadow-lg backdrop-blur-sm"
            >
              {t.message}
            </div>
          ))}
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-3.5 py-4 short-landscape:py-2.5 sm:px-6 sm:py-10 space-y-6 short-landscape:space-y-4 sm:space-y-12">
        {activeSection === 'inicio' && (
          <div className="space-y-6 short-landscape:space-y-4 sm:space-y-10">
            {/* Hero */}
            <section className="grid items-stretch gap-5 short-landscape:grid-cols-12 short-landscape:gap-4 lg:grid-cols-12 lg:gap-8">
              <div className="short-landscape:col-span-7 lg:col-span-6 flex flex-col justify-center space-y-4 short-landscape:space-y-2.5 sm:space-y-5">
                <div className="text-xs font-medium text-rose-700 dark:text-rose-400 sm:text-sm">
                  Celebración Interactiva · Sala {config.roomCode}
                </div>
                <h1 className="font-display text-3xl short-landscape:text-2xl font-bold leading-[1.1] tracking-tight text-zinc-950 dark:text-white sm:text-5xl [text-wrap:balance]">
                  ¡Feliz cumpleaños, {config.honoreeName}!
                </h1>
                <p className="max-w-xl text-sm short-landscape:text-xs leading-relaxed text-zinc-600 dark:text-zinc-300 sm:text-lg">
                  {config.welcomeNote}
                </p>

                <div className="flex flex-col gap-2.5 pt-1 short-landscape:pt-0 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                  <button
                    type="button"
                    onClick={() => openModal('join')}
                    className="min-h-[48px] short-landscape:min-h-[42px] w-full sm:w-auto rounded-xl bg-rose-600 px-6 py-3 short-landscape:py-2 text-base short-landscape:text-sm font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
                  >
                    {currentGuest
                      ? `Jugando como ${currentGuest.name} (${currentGuest.score} pts)`
                      : 'Unirme con mi Nombre'}
                  </button>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openModal('qr')}
                      className="flex min-h-[48px] short-landscape:min-h-[42px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-5 py-3 short-landscape:py-2 text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap sm:text-base"
                    >
                      <QrCode className="h-5 w-5 text-zinc-700 dark:text-zinc-300" />
                      <span>Mostrar Código QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleMute}
                      aria-label={muted ? 'Activar sonidos de juego' : 'Silenciar sonidos de juego'}
                      className="flex h-12 w-12 short-landscape:h-[42px] short-landscape:w-[42px] shrink-0 items-center justify-center rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800"
                    >
                      {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="short-landscape:col-span-5 lg:col-span-6">
                <div className="relative flex h-full min-h-[240px] max-h-[300px] short-landscape:min-h-[180px] short-landscape:max-h-[225px] sm:min-h-[420px] sm:max-h-none items-center justify-center overflow-hidden rounded-2xl border border-stone-200 dark:border-zinc-800 bg-zinc-950">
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
                    className="relative z-10 h-full max-h-[290px] short-landscape:max-h-[215px] sm:max-h-[460px] w-full object-contain"
                  />
                </div>
              </div>
            </section>

            {/* 3-Column Live Party Stats Strip (no question or animal counts) */}
            <section
              aria-label="Resumen de la fiesta en vivo"
              className="grid grid-cols-3 gap-2.5 sm:gap-4"
            >
              <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 sm:p-5">
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 sm:text-xs">
                  Invitados
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums sm:text-3xl">
                  {guests.length}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 sm:p-5">
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 sm:text-xs">
                  Fotos y Votos
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums sm:text-3xl">
                  {photos.length} · {totalVotes}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 sm:p-5">
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 sm:text-xs">
                  Felicitaciones
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums sm:text-3xl">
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

              <div className="grid gap-3.5 short-landscape:grid-cols-2 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveGame('quiz');
                    setActiveSection('juegos');
                  }}
                  className="flex min-h-[120px] flex-col justify-between rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-left transition-colors hover:border-rose-300 dark:hover:border-rose-700 hover:bg-rose-50/20 dark:hover:bg-rose-950/20 sm:p-6"
                >
                  <div>
                    <Gamepad2 className="h-6 w-6 text-rose-600 dark:text-rose-400" />
                    <h3 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                      Quiz por Género
                    </h3>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      Temas cruzados entre salas: 10s para elegir, cambiar, saltear o gritar STOP.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-rose-700 dark:text-rose-400">
                    Ir al Quiz →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveGame('animales');
                    setActiveSection('juegos');
                  }}
                  className="flex min-h-[120px] flex-col justify-between rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-left transition-colors hover:border-amber-300 dark:hover:border-amber-700 hover:bg-amber-50/20 dark:hover:bg-amber-950/20 sm:p-6"
                >
                  <div>
                    <PawPrint className="h-6 w-6 text-amber-600 dark:text-amber-400" />
                    <h3 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                      Adivina el Animal
                    </h3>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      Teléfono en la frente en pantalla completa o modo Al Revés en 10 preguntas.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    Jugar Animales →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveGame('duelo');
                    setActiveSection('juegos');
                  }}
                  className="flex min-h-[120px] flex-col justify-between rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-left transition-colors hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/20 dark:hover:bg-emerald-950/20 sm:p-6"
                >
                  <div>
                    <Zap className="h-6 w-6 text-emerald-700 dark:text-emerald-400" />
                    <h3 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                      Duelo Preguntados
                    </h3>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      Partidas flash de 15 preguntas aleatorias de todas las categorías.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Competir Ahora →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('timba')}
                  className="flex min-h-[120px] flex-col justify-between rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-left transition-colors hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-indigo-50/20 dark:hover:bg-indigo-950/20 sm:p-6"
                >
                  <div>
                    <Coins className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                      Timba
                    </h3>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      Carreras de caballos tocando la pantalla y ruleta grupal en vivo.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                    Ir a Timba →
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
                      Sube recuerdos optimizados y vota por la mejor foto de la noche.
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
          <div className="space-y-4 short-landscape:space-y-2.5 sm:space-y-8">
            <div className="flex flex-col gap-3 short-landscape:flex-row short-landscape:items-center short-landscape:justify-between sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
              <div>
                <h2 className="font-display text-xl short-landscape:text-lg font-semibold text-zinc-900 dark:text-zinc-100 sm:text-4xl">
                  Zona de Juegos Grupales
                </h2>
                <p className="mt-0.5 text-xs short-landscape:hidden text-zinc-600 dark:text-zinc-400 sm:mt-1 sm:block sm:text-base">
                  Compite en vivo desde tu celular · Solo el admin edita preguntas y mazos.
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
                  aria-selected={activeGame === 'quiz'}
                  onClick={() => setActiveGame('quiz')}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap sm:px-4 sm:text-sm ${
                    activeGame === 'quiz'
                      ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                >
                  <Gamepad2 className="h-4 w-4 shrink-0" />
                  <span>Quiz</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeGame === 'animales'}
                  onClick={() => setActiveGame('animales')}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap sm:px-4 sm:text-sm ${
                    activeGame === 'animales'
                      ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                >
                  <PawPrint className="h-4 w-4 shrink-0" />
                  <span>Animales</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeGame === 'duelo'}
                  onClick={() => setActiveGame('duelo')}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap sm:px-4 sm:text-sm ${
                    activeGame === 'duelo'
                      ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                >
                  <Zap className="h-4 w-4 shrink-0" />
                  <span>Duelo</span>
                </button>
              </div>
            </div>

            {activeGame === 'quiz' && (
              <GenderQuizGame
                genderQuizzes={genderQuizzes}
                questions={questions}
                guests={guests}
                currentGuest={currentGuest}
                honoreeName={config.honoreeName}
                isAdmin={adminStatus.isAdmin}
                onRequireJoin={() => openModal('join')}
                onRequireAdmin={() => openModal('host')}
                onStart={startGenderQuiz}
                onNext={nextGenderQuiz}
                onSelectOption={selectQuizOption}
                onSkip={skipQuizQuestion}
                onStop={stopGenderQuiz}
                onAddQuestion={addTriviaQuestion}
                onDeleteQuestion={deleteTriviaQuestion}
              />
            )}

            {activeGame === 'animales' && (
              <AnimalGuessGame
                animalCards={animalCards}
                animalGame={animalGame}
                currentGuest={currentGuest}
                isAdmin={adminStatus.isAdmin}
                onRequireJoin={() => openModal('join')}
                onRequireAdmin={() => openModal('host')}
                onStartRound={startAnimalRound}
                onRecordQuestion={recordAnimalQuestion}
                onClaimWin={claimAnimalWin}
                onClaimFail={claimAnimalFail}
                onSkipCard={skipAnimalCard}
                onAddCard={addAnimalCard}
                onDeleteCard={deleteAnimalCard}
              />
            )}

            {activeGame === 'duelo' && (
              <PreguntadosDuelGame
                duel={preguntadosDuel}
                duelQuestions={duelQuestions}
                guests={guests}
                missions={icebreakerMissions}
                completions={icebreakerCompletions}
                currentGuest={currentGuest}
                isAdmin={adminStatus.isAdmin}
                onRequireJoin={() => openModal('join')}
                onRequireAdmin={() => openModal('host')}
                onStartDuel={startPreguntadosDuel}
                onAnswerDuel={answerPreguntadosDuel}
                onRevealDuel={revealPreguntadosDuel}
                onFinishMatch={finishPreguntadosMatch}
                onAddDuelQuestion={addDuelQuestion}
                onDeleteDuelQuestion={deleteDuelQuestion}
                onCompleteMission={completeIcebreaker}
                onAddMission={addIcebreakerMission}
                onUpdateMission={updateIcebreakerMission}
                onDeleteMission={deleteIcebreakerMission}
              />
            )}
          </div>
        )}

        {activeSection === 'timba' && (
          <TimbaSection
            horseRace={horseRace}
            rouletteHistory={rouletteHistory}
            currentGuest={currentGuest}
            isAdmin={adminStatus.isAdmin}
            onRequireJoin={() => openModal('join')}
            onJoinRace={joinHorseRace}
            onStartRace={startHorseRace}
            onTapRace={tapHorseRace}
            onResetRace={resetHorseRace}
            onSpinRoulette={spinRoulette}
            onApplySyncedState={applySyncedState}
          />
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
          <LeaderboardPanel
            guests={guests}
            currentGuestId={guestId}
            onGoToTimba={() => {
              setActiveSection('timba');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </main>

      {/* Editorial Footer: Full Confidential Card on Mensajes only; minimal copyright on Inicio */}
      {activeSection === 'mensajes' && (
        <footer className="mx-auto max-w-6xl px-3.5 pb-6 pt-2 short-landscape:pb-3 sm:px-6 sm:pb-10">
          <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 short-landscape:p-4 sm:p-7">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1.5 max-w-xl">
                <p className="text-xs font-medium text-rose-700 dark:text-rose-400">
                  Buzón Confidencial · Solo para {config.honoreeName}
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-100 [text-wrap:balance]">
                  ¿Quieres dejarle unas palabras en privado?
                </h2>
                <p className="text-xs sm:text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Envía un mensaje íntimo de cariño fuera del muro público. Queda protegido bajo llave para que únicamente el Administrador pueda leerlo.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPrivateModalOpen(true)}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <HeartHandshake className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Dejar mensaje íntimo</span>
                </button>
                <button
                  type="button"
                  onClick={() => openModal('host')}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
                  <span>Configuración de Anfitrión</span>
                </button>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-center sm:justify-start text-xs text-zinc-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                <Copyright className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                <span>Derechos reservados para {config.honoreeName} · Sala {config.roomCode}</span>
              </span>
            </div>
          </div>
        </footer>
      )}

      {activeSection === 'inicio' && (
        <footer className="mx-auto max-w-6xl px-3.5 pb-6 pt-1 short-landscape:pb-3 sm:px-6 sm:pb-10">
          <div className="border-t border-stone-200 dark:border-zinc-800 pt-4 flex items-center justify-center text-xs text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
              <Copyright className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <span>Derechos reservados para {config.honoreeName} · Sala {config.roomCode}</span>
            </span>
          </div>
        </footer>
      )}

      {/* Mobile Bottom Thumb Navigation (anchored fixed viewport bar) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-0 left-0 right-0 z-40 grid min-h-[60px] short-landscape:min-h-12 pb-[env(safe-area-inset-bottom)] grid-cols-6 border-t border-stone-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md select-none touch-manipulation [transform:translateZ(0)] will-change-transform md:hidden"
      >
        {(
          [
            { key: 'inicio', label: 'Inicio', Icon: Home },
            { key: 'juegos', label: 'Juegos', Icon: Gamepad2 },
            { key: 'timba', label: 'Timba', Icon: Coins },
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
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-rose-600 dark:text-rose-400' : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Icon className="h-[18px] w-[18px] short-landscape:h-4 short-landscape:w-4" />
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

      {/* Confidential Admin-Only Affection Message Modal */}
      <PrivateMessageModal
        open={privateModalOpen}
        onClose={() => setPrivateModalOpen(false)}
        honoreeName={config.honoreeName}
        currentGuest={currentGuest}
        adminStatus={adminStatus}
        onRequireAdminLogin={() => openModal('host')}
        onSubmitPrivateMessage={submitPrivateMessage}
        onFetchPrivateMessages={fetchPrivateMessages}
        onDeletePrivateMessage={deletePrivateMessage}
      />
    </div>
  );
}
