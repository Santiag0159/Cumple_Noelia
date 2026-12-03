import type { PartyState } from '../types/party.ts';

export const HERO_BIRTHDAY_IMAGE = '/assets/aistudio/WhatsApp_Image_2026-12-03_at_12.51.19_cfba6e9a.jpeg';

export function createInitialPartyState(now = Date.now()): PartyState {
  const questions = [
    {
      id: 'q1',
      category: 'Cultura General',
      question: '¿Cuál es el país con más husos horarios en el mundo (incluyendo territorios)?',
      options: ['Rusia', 'Estados Unidos', 'Francia', 'Australia'] as [string, string, string, string],
      correctIndex: 2,
      points: 100,
    },
    {
      id: 'q2',
      category: 'Música y Cine',
      question: '¿Qué película animada de Studio Ghibli ganó el Óscar a Mejor Película de Animación en 2003?',
      options: ['Mi vecino Totoro', 'El viaje de Chihiro', 'El castillo ambulante', 'La princesa Mononoke'] as [string, string, string, string],
      correctIndex: 1,
      points: 100,
    },
    {
      id: 'q3',
      category: 'Ciencia y Curiosidades',
      question: '¿Qué planeta del sistema solar gira en sentido contrario a la mayoría de los demás?',
      options: ['Marte', 'Venus', 'Júpiter', 'Saturno'] as [string, string, string, string],
      correctIndex: 1,
      points: 100,
    },
    {
      id: 'q4',
      category: 'Gastronomía',
      question: '¿De qué país es originario el postre tradicional llamado "Tiramisú"?',
      options: ['Francia', 'España', 'Italia', 'Grecia'] as [string, string, string, string],
      correctIndex: 2,
      points: 100,
    },
    {
      id: 'q5',
      category: 'Cultura Pop',
      question: '¿Cuántas cuerdas tiene una guitarra acústica clásica estándar?',
      options: ['4 cuerdas', '5 cuerdas', '6 cuerdas', '8 cuerdas'] as [string, string, string, string],
      correctIndex: 2,
      points: 100,
    },
    {
      id: 'q6',
      category: 'Viajes y Mundo',
      question: '¿En qué ciudad europea se encuentra la famosa Fontana di Trevi?',
      options: ['Venecia', 'Florencia', 'Roma', 'Milán'] as [string, string, string, string],
      correctIndex: 2,
      points: 100,
    },
    {
      id: 'q7',
      category: 'Arte y Literatura',
      question: '¿Quién pintó la famosa obra "La noche estrellada"?',
      options: ['Claude Monet', 'Vincent van Gogh', 'Pablo Picasso', 'Salvador Dalí'] as [string, string, string, string],
      correctIndex: 1,
      points: 120,
    },
    {
      id: 'q8',
      category: 'Naturaleza',
      question: '¿Cuál es el animal terrestre más rápido del planeta?',
      options: ['Gacela', 'Guepardo', 'León', 'Antílope'] as [string, string, string, string],
      correctIndex: 1,
      points: 100,
    },
  ];

  const wheelChallenges = [
    {
      id: 'w1',
      title: 'Selfie Gemela',
      category: 'Rompehielos',
      prompt: 'Encuentra a alguien que cumpla años en la misma estación que tú y súbanse una selfie a la galería.',
      points: 75,
      color: '#E11D48',
    },
    {
      id: 'w2',
      title: 'Anécdota Flash',
      category: 'Verdad o Brindis',
      prompt: 'Cuenta en 20 segundos tu recuerdo más divertido o especial junto a Noelia.',
      points: 60,
      color: '#D97706',
    },
    {
      id: 'w3',
      title: 'Duelo de Mímica',
      category: 'Actuación',
      prompt: 'Actúa sin hablar una película famosa hasta que al menos 2 invitados la adivinen.',
      points: 80,
      color: '#0F766E',
    },
    {
      id: 'w4',
      title: 'Dos Nuevos Amigos',
      category: 'Social',
      prompt: 'Preséntate con alguien que no conocías hoy y descubran 2 cosas que tengan en común.',
      points: 75,
      color: '#1D4ED8',
    },
    {
      id: 'w5',
      title: 'Coro en Vivo',
      category: 'Música',
      prompt: 'Canta con energía 10 segundos del coro de la canción que no puede faltar en una fiesta.',
      points: 70,
      color: '#9333EA',
    },
    {
      id: 'w6',
      title: 'Foto Grupal Loca',
      category: 'Fotografía',
      prompt: 'Reúne a 4 invitados distintos, hagan su mejor pose dramática y súbanla al concurso de fotos.',
      points: 85,
      color: '#BE123C',
    },
    {
      id: 'w7',
      title: 'Reto 5 en 10',
      category: 'Velocidad',
      prompt: 'Nombra 5 cosas que empiecen con la letra N (de Noelia) en menos de 10 segundos.',
      points: 65,
      color: '#B45309',
    },
    {
      id: 'w8',
      title: 'Brindis Sorpresa',
      category: 'Bonus',
      prompt: 'Dedica un brindis original de 1 frase por Noelia y suma puntos directos para tu equipo.',
      points: 100,
      color: '#047857',
    },
  ];

  const icebreakerMissions = [
    {
      id: 'm1',
      title: 'Conexión de Viajes',
      description: 'Conversa con alguien que haya visitado un país al que tú sueñes ir y escribe su nombre.',
      points: 40,
    },
    {
      id: 'm2',
      title: 'Otro Círculo',
      description: 'Conoce a un invitado de otro grupo (familia, uni o trabajo) y descubre qué música escucha.',
      points: 45,
    },
    {
      id: 'm3',
      title: 'Doble de Mes',
      description: 'Encuentra a alguien que comparta tu mismo mes de nacimiento o signo zodiacal.',
      points: 40,
    },
    {
      id: 'm4',
      title: 'Dato Secreto',
      description: 'Pídele a alguien que te cuente un talento oculto o dato curioso que casi nadie sepa.',
      points: 50,
    },
  ];

  return {
    config: {
      honoreeName: 'Noelia',
      partyTitle: 'Cumpleaños de Noelia',
      welcomeNote:
        'Escanea el QR desde tu celular, únete con tu nombre, juega con todos en vivo y comparte tus fotos y buenos deseos para Noelia.',
      roomCode: 'NOE26',
    },
    guests: [],
    questions,
    trivia: {
      phase: 'LOBBY',
      currentQuestionIndex: 0,
      questionStartedAt: null,
      durationSec: 20,
      answers: {},
      questionIds: questions.map((q) => q.id),
    },
    wheelChallenges,
    wheel: {
      isSpinning: false,
      selectedChallengeId: null,
      targetRotation: 0,
      activeGuestId: null,
      activeGuestName: null,
      completedBy: [],
      lastUpdatedAt: now,
    },
    icebreakerMissions,
    icebreakerCompletions: [],
    reactionDuel: {
      phase: 'IDLE',
      goAt: null,
      roundId: 0,
      winners: [],
    },
    wishes: [],
    photos: [],
  };
}
