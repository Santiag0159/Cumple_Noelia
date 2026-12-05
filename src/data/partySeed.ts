import type {
  AnimalCard,
  GenderKey,
  GenderQuizRoomState,
  HorseRaceState,
  PartyState,
  TriviaQuestion,
} from '../types/party.ts';
import {
  DUEL_MATCH_LENGTH,
  HORSE_RACE_TARGET_TAPS,
  balanceQuestionBankOptions,
} from '../utils/partyLogic.ts';
import { DEFAULT_DUEL_QUESTIONS } from './duelBank.ts';

export { DEFAULT_DUEL_QUESTIONS };

export const HERO_BIRTHDAY_IMAGE =
  '/assets/aistudio/WhatsApp_Image_2026-12-03_at_12.51.19_cfba6e9a.jpeg';

export function createDefaultGenderQuizRoom(
  gender: GenderKey,
  questionIds: string[],
): GenderQuizRoomState {
  return {
    gender,
    phase: 'LOBBY',
    currentQuestionIndex: 0,
    questionStartedAt: null,
    durationSec: 10,
    selections: {},
    skippedBy: [],
    stoppedBy: null,
    questionIds: [...questionIds],
  };
}

export function createDefaultHorseRaceState(raceId = 0): HorseRaceState {
  return {
    phase: 'LOBBY',
    raceId,
    targetTaps: HORSE_RACE_TARGET_TAPS,
    startedAt: null,
    entries: [],
    winner: null,
  };
}

export const DEFAULT_ANIMAL_CARDS: AnimalCard[] = [
  {
    id: 'an-1',
    name: 'León',
    emoji: '🦁',
    hint: 'Duerme casi 20 horas al día y vive en grupos donde ellas suelen organizar la caza',
  },
  {
    id: 'an-2',
    name: 'Pingüino',
    emoji: '🐧',
    hint: 'Parece vestir de etiqueta todo el año y prefiere las aguas heladas del hemisferio sur',
  },
  {
    id: 'an-3',
    name: 'Pulpo',
    emoji: '🐙',
    hint: 'Tiene tres corazones, sangre azul y escapa por rendijas diminutas bajo el mar',
  },
  {
    id: 'an-4',
    name: 'Jirafa',
    emoji: '🦒',
    hint: 'Duerme apenas unos minutos seguidos y detecta peligros a lo lejos antes que el resto',
  },
  {
    id: 'an-5',
    name: 'Canguro',
    emoji: '🦘',
    hint: 'No puede caminar hacia atrás y recorre zonas áridas de Oceanía a gran velocidad',
  },
  {
    id: 'an-6',
    name: 'Flamenco',
    emoji: '🦩',
    hint: 'Debe su tono característico a lo que come y suele descansar en equilibrio',
  },
  {
    id: 'an-7',
    name: 'Delfín',
    emoji: '🐬',
    hint: 'Usa un silbido único como nombre propio para reconocerse dentro de su grupo',
  },
  {
    id: 'an-8',
    name: 'Camaleón',
    emoji: '🦎',
    hint: 'Mueve cada ojo de forma independiente y cambia su aspecto según su estado de ánimo',
  },
  {
    id: 'an-9',
    name: 'Panda',
    emoji: '🐼',
    hint: 'Tiene sistema digestivo de carnívoro pero pasa medio día masticando una sola planta',
  },
  {
    id: 'an-10',
    name: 'Murciélago',
    emoji: '🦇',
    hint: 'Se orienta con ecos en la oscuridad y descansa al revés',
  },
  {
    id: 'an-11',
    name: 'Llama',
    emoji: '🦙',
    hint: 'Es pariente andino del camello y marca distancia cuando algo le molesta',
  },
  {
    id: 'an-12',
    name: 'Tiburón',
    emoji: '🦈',
    hint: 'Su esqueleto es de cartílago y muchas de sus especies deben moverse sin parar',
  },
  {
    id: 'an-13',
    name: 'Búho',
    emoji: '🦉',
    hint: 'Su vuelo es prácticamente silencioso y escucha con precisión milimétrica de noche',
  },
  {
    id: 'an-14',
    name: 'Elefante',
    emoji: '🐘',
    hint: 'Reconoce su reflejo en un espejo y recuerda rutas hacia el agua por décadas',
  },
  {
    id: 'an-15',
    name: 'Perezoso',
    emoji: '🦥',
    hint: 'Baja a tierra solo una vez por semana y su metabolismo es extraordinariamente lento',
  },
  {
    id: 'an-16',
    name: 'Cocodrilo',
    emoji: '🐊',
    hint: 'Convivió con dinosaurios y pasa horas inmóvil al sol regulando su temperatura',
  },
];

export const DEFAULT_QUIZ_QUESTIONS: TriviaQuestion[] = [
  // =========================================================
  // PARA SALA HOMBRES (Temas femeninos: maquillaje, skincare, uñas, moda, cultura pop)
  // =========================================================
  {
    id: 'qh-1',
    targetGender: 'hombre',
    category: 'Maquillaje',
    question: '¿Para qué se aplica principalmente el "primer" o prebase en el rostro?',
    options: [
      'Para desmaquillar antes de dormir',
      'Para preparar la piel y prolongar la duración del maquillaje',
      'Para oscurecer las cejas',
      'Para dar brillo a los labios',
    ],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qh-2',
    targetGender: 'hombre',
    category: 'Skincare',
    question: '¿Cuál es la función principal del agua micelar en una rutina facial?',
    options: [
      'Exfoliar con ácidos fuertes',
      'Limpiar suavemente y retirar maquillaje e impurezas',
      'Fijar la sombra de ojos',
      'Broncear el rostro sin sol',
    ],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qh-3',
    targetGender: 'hombre',
    category: 'Uñas',
    question: '¿Qué se utiliza para secar y sellar el esmaltado semipermanente en las uñas?',
    options: [
      'Secador de pelo con aire frío',
      'Una lámpara UV o LED',
      'Alcohol etílico al 70%',
      'Aceite de almendras',
    ],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qh-4',
    targetGender: 'hombre',
    category: 'Cabello',
    question: '¿En qué consiste la técnica de peluquería llamada "balayage"?',
    options: [
      'Rapar la nuca con diseño geométrico',
      'Alisar el cabello con vapor frío',
      'Crear reflejos degradados de raíz a puntas con aspecto natural',
      'Teñir únicamente las cejas',
    ],
    correctIndex: 2,
    points: 120,
  },
  {
    id: 'qh-5',
    targetGender: 'hombre',
    category: 'Moda',
    question: '¿Qué nombre recibe el zapato femenino clásico con taco aguja fino, puntera cerrada y escote?',
    options: ['Balerina', 'Mocasín', 'Stiletto', 'Zueco'],
    correctIndex: 2,
    points: 120,
  },
  {
    id: 'qh-6',
    targetGender: 'hombre',
    category: 'Maquillaje',
    question: '¿Para qué sirve el "arqueador" o rizador de pestañas?',
    options: [
      'Para depilar el entrecejo',
      'Para curvar hacia arriba las pestañas antes de la máscara',
      'Para aplicar rubor en las mejillas',
      'Para perfilar los labios',
    ],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qh-7',
    targetGender: 'hombre',
    category: 'Skincare',
    question: '¿Cuál de estos ingredientes es famoso en sérums y cremas por hidratar y retener agua en la piel?',
    options: ['Ácido hialurónico', 'Acetona pura', 'Peróxido de hidrógeno', 'Talco mineral'],
    correctIndex: 0,
    points: 120,
  },
  {
    id: 'qh-8',
    targetGender: 'hombre',
    category: 'Accesorios',
    question: '¿Qué joya se coloca rodeando el cartílago de la oreja sin necesitar siempre perforación?',
    options: ['Choker', 'Ear cuff', 'Aro criollo', 'Tobillera'],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qh-9',
    targetGender: 'hombre',
    category: 'Cabello',
    question: '¿Qué producto capilar absorbe la oleosidad de la raíz sin necesidad de mojar el pelo?',
    options: ['Bruma corporal', 'Champú en seco', 'Sérum de puntas', 'Agua termal'],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qh-10',
    targetGender: 'hombre',
    category: 'Cultura Pop',
    question: '¿Cómo se llama mundialmente la comunidad de fans de Taylor Swift?',
    options: ['Beliebers', 'Swifties', 'Little Monsters', 'Directioners'],
    correctIndex: 1,
    points: 120,
  },

  // =========================================================
  // PARA SALA MUJERES (Temas masculinos: fútbol, motores, herramientas, barbería, asado, gaming)
  // =========================================================
  {
    id: 'qm-1',
    targetGender: 'mujer',
    category: 'Fútbol',
    question: '¿Cuándo se cobra "posición adelantada" (offside) al partir un pase hacia un atacante?',
    options: [
      'Cuando el arquero sale de su área con la pelota',
      'Cuando el atacante está más cerca del arco rival que el balón y el penúltimo defensor rival',
      'Cuando la pelota sale por la línea lateral',
      'Cuando un defensor despeja de cabeza',
    ],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qm-2',
    targetGender: 'mujer',
    category: 'Motores',
    question: '¿Qué pieza del motor a nafta produce la chispa eléctrica que enciende la mezcla?',
    options: ['El alternador', 'La bujía', 'El radiador', 'El embrague'],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qm-3',
    targetGender: 'mujer',
    category: 'Herramientas',
    question: '¿Cómo se llama la llave metálica en forma de "L" con punta hexagonal usada para armar muebles y bicicletas?',
    options: ['Llave inglesa', 'Llave Allen', 'Pinza pico de loro', 'Formón'],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qm-4',
    targetGender: 'mujer',
    category: 'Barbería',
    question: '¿Qué significa pedir un corte estilo "fade" o degradado en la barbería?',
    options: [
      'Dejar todo el cabello parejo con tijera',
      'Una transición gradual desde muy corto o rapado abajo hacia más largo arriba',
      'Teñir solo las puntas',
      'Dejar patillas anchas hasta el mentón',
    ],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qm-5',
    targetGender: 'mujer',
    category: 'Asado',
    question: '¿De qué parte de la vaca proviene el clásico corte parrillero llamado "entraña"?',
    options: [
      'De la pata trasera',
      'Del diafragma',
      'Del cuello',
      'De la cola',
    ],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qm-6',
    targetGender: 'mujer',
    category: 'Cerveza',
    question: '¿Qué significan las siglas "IPA" en una carta de cervezas artesanales?',
    options: [
      'International Pilsen Ale',
      'India Pale Ale',
      'Italian Pure Amber',
      'Imperial Porter Aged',
    ],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qm-7',
    targetGender: 'mujer',
    category: 'Gaming',
    question: '¿Cómo se llama el modo más jugado de EA Sports FC / FIFA donde armas tu plantilla con cartas y sobres?',
    options: ['Modo Carrera', 'Ultimate Team', 'Battle Royale', 'Modo Historia'],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qm-8',
    targetGender: 'mujer',
    category: 'Fútbol',
    question: '¿Qué copa continental disputan los mejores clubes de Sudamérica organizada por CONMEBOL?',
    options: [
      'UEFA Champions League',
      'Copa Libertadores',
      'Copa América de Selecciones',
      'Copa del Rey',
    ],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qm-9',
    targetGender: 'mujer',
    category: 'Mecánica',
    question: '¿Para qué sirve principalmente el "crique" o gato hidráulico en el baúl del auto?',
    options: [
      'Para cargar la batería descargada',
      'Para levantar el vehículo y cambiar una rueda',
      'Para medir la presión de aire',
      'Para purgar el radiador',
    ],
    correctIndex: 1,
    points: 120,
  },
  {
    id: 'qm-10',
    targetGender: 'mujer',
    category: 'Fórmula 1',
    question: '¿Qué obliga el reglamento de Fórmula 1 a hacer al menos una vez durante una carrera seca estándar?',
    options: [
      'Apagar el motor en boxes',
      'Detenerse en boxes para usar al menos dos compuestos de neumáticos distintos',
      'Dar 3 vueltas por el pit lane',
      'Cambiar el alerón delantero',
    ],
    correctIndex: 1,
    points: 120,
  },
];

export function createInitialPartyState(): PartyState {
  const maleQuestions = balanceQuestionBankOptions(
    DEFAULT_QUIZ_QUESTIONS.filter((q) => q.targetGender === 'hombre').map((q) => ({
      ...q,
      options: [...q.options] as [string, string, string, string],
    })),
  );
  const femaleQuestions = balanceQuestionBankOptions(
    DEFAULT_QUIZ_QUESTIONS.filter((q) => q.targetGender === 'mujer').map((q) => ({
      ...q,
      options: [...q.options] as [string, string, string, string],
    })),
  );
  const questions: TriviaQuestion[] = [...maleQuestions, ...femaleQuestions];

  const maleQIds = maleQuestions.map((q) => q.id);
  const femaleQIds = femaleQuestions.map((q) => q.id);
  const balancedDuelQuestions = balanceQuestionBankOptions(
    DEFAULT_DUEL_QUESTIONS.map((q) => ({
      ...q,
      options: [...q.options] as [string, string, string, string],
    })),
  );

  const icebreakerMissions = [
    {
      id: 'm1',
      title: 'Dúo de Canciones',
      description:
        'Encuentra a alguien que comparta tu banda o canción favorita para bailar esta noche.',
      points: 45,
    },
    {
      id: 'm2',
      title: 'Mismo Signo o Mes',
      description: 'Descubre qué invitado cumple años en tu mismo mes o estación del año.',
      points: 45,
    },
    {
      id: 'm3',
      title: 'Anécdota con Noelia',
      description:
        'Pídele a alguien que no conocías que te cuente un recuerdo divertido junto a Noelia.',
      points: 50,
    },
  ];

  return {
    config: {
      honoreeName: 'Noelia',
      partyTitle: 'Cumpleaños de Noelia',
      welcomeNote:
        'Escanea el QR, elige tu género para el quiz de 10s, juega Adivina el Animal en la frente y compite en el Duelo Flash de 15 preguntas.',
      roomCode: 'NOE26',
    },
    guests: [],
    questions,
    genderQuizzes: {
      hombre: createDefaultGenderQuizRoom('hombre', maleQIds),
      mujer: createDefaultGenderQuizRoom('mujer', femaleQIds),
    },
    animalCards: DEFAULT_ANIMAL_CARDS.map((a) => ({ ...a })),
    animalGame: {
      mode: 'forehead',
      phase: 'IDLE',
      activeGuestId: null,
      activeGuestName: null,
      currentAnimalId: null,
      questionsUsed: 0,
      maxQuestions: 10,
      lastAnswerYesNo: null,
      pointsEarned: 0,
      roundId: 0,
    },
    duelQuestions: balancedDuelQuestions,
    preguntadosDuel: {
      phase: 'IDLE',
      roundId: 0,
      matchNumber: 0,
      questionNumber: 0,
      totalQuestions: DUEL_MATCH_LENGTH,
      usedQuestionIds: [],
      matchScores: {},
      currentQuestionId: null,
      startedAt: null,
      wrongAttempts: {},
      winner: null,
    },
    icebreakerMissions,
    icebreakerCompletions: [],
    wishes: [],
    photos: [],
    horseRace: createDefaultHorseRaceState(0),
    rouletteHistory: [],
  };
}

export function migratePartyState(raw: Partial<PartyState> | null | undefined): PartyState {
  const base = createInitialPartyState();
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  // Upgrade questions cleanly if stored questions lack targetGender (legacy bank)
  const rawHasGenderTag =
    Array.isArray(raw.questions) &&
    raw.questions.length > 0 &&
    raw.questions.some((q) => q.targetGender === 'hombre' || q.targetGender === 'mujer');

  const questions: TriviaQuestion[] = rawHasGenderTag
    ? (raw.questions as TriviaQuestion[]).map((q) => ({
        ...q,
        targetGender: q.targetGender === 'mujer' ? 'mujer' : 'hombre',
      }))
    : base.questions;

  const maleQIds = questions.filter((q) => q.targetGender === 'hombre').map((q) => q.id);
  const femaleQIds = questions.filter((q) => q.targetGender === 'mujer').map((q) => q.id);

  const guests = Array.isArray(raw.guests)
    ? raw.guests.map((g) => {
        const gender: GenderKey = g.gender === 'mujer' ? 'mujer' : 'hombre';
        const genderLabel = gender === 'mujer' ? 'Mujer' : 'Hombre';
        return {
          ...g,
          gender,
          relation: genderLabel,
        };
      })
    : [];

  const rawQuizzes = raw.genderQuizzes;
  const genderQuizzes: Record<GenderKey, GenderQuizRoomState> = {
    hombre:
      rawQuizzes?.hombre && Array.isArray(rawQuizzes.hombre.questionIds) && rawHasGenderTag
        ? { ...rawQuizzes.hombre, gender: 'hombre', durationSec: 10, questionIds: maleQIds }
        : createDefaultGenderQuizRoom('hombre', maleQIds),
    mujer:
      rawQuizzes?.mujer && Array.isArray(rawQuizzes.mujer.questionIds) && rawHasGenderTag
        ? { ...rawQuizzes.mujer, gender: 'mujer', durationSec: 10, questionIds: femaleQIds }
        : createDefaultGenderQuizRoom('mujer', femaleQIds),
  };

  // Upgrade animal cards if they match legacy seed IDs without subtle hints
  const isLegacyAnimalSeed =
    Array.isArray(raw.animalCards) &&
    raw.animalCards.some((c) => c.id === 'an-1' && c.hint.includes('rey de la sabana'));
  const animalCards =
    Array.isArray(raw.animalCards) && raw.animalCards.length > 0 && !isLegacyAnimalSeed
      ? raw.animalCards
      : base.animalCards;

  const animalGame =
    raw.animalGame && typeof raw.animalGame.roundId === 'number'
      ? { ...base.animalGame, ...raw.animalGame }
      : base.animalGame;

  // Upgrade duelQuestions to full 240-question bank if stored has fewer than 40 per category (legacy seed)
  const duelQuestions =
    Array.isArray(raw.duelQuestions) && raw.duelQuestions.length >= 200
      ? balanceQuestionBankOptions(raw.duelQuestions)
      : base.duelQuestions;

  const preguntadosDuel =
    raw.preguntadosDuel && typeof raw.preguntadosDuel.roundId === 'number'
      ? {
          ...base.preguntadosDuel,
          ...raw.preguntadosDuel,
          totalQuestions: DUEL_MATCH_LENGTH,
          usedQuestionIds: Array.isArray(raw.preguntadosDuel.usedQuestionIds)
            ? raw.preguntadosDuel.usedQuestionIds
            : [],
          matchScores:
            raw.preguntadosDuel.matchScores && typeof raw.preguntadosDuel.matchScores === 'object'
              ? raw.preguntadosDuel.matchScores
              : {},
          matchNumber:
            typeof raw.preguntadosDuel.matchNumber === 'number'
              ? raw.preguntadosDuel.matchNumber
              : 0,
          questionNumber:
            typeof raw.preguntadosDuel.questionNumber === 'number'
              ? raw.preguntadosDuel.questionNumber
              : 0,
          phase: raw.preguntadosDuel.phase === 'SPINNING' ? 'IDLE' : raw.preguntadosDuel.phase,
        }
      : base.preguntadosDuel;

  return {
    config: raw.config || base.config,
    guests,
    questions,
    genderQuizzes,
    animalCards,
    animalGame,
    duelQuestions,
    preguntadosDuel,
    icebreakerMissions:
      Array.isArray(raw.icebreakerMissions) && raw.icebreakerMissions.length > 0
        ? raw.icebreakerMissions
        : base.icebreakerMissions,
    icebreakerCompletions: Array.isArray(raw.icebreakerCompletions)
      ? raw.icebreakerCompletions
      : [],
    wishes: Array.isArray(raw.wishes) ? raw.wishes : [],
    photos: Array.isArray(raw.photos) ? raw.photos : [],
    horseRace:
      raw.horseRace && Array.isArray(raw.horseRace.entries)
        ? {
            ...base.horseRace,
            ...raw.horseRace,
            targetTaps: HORSE_RACE_TARGET_TAPS,
            entries: raw.horseRace.entries,
          }
        : base.horseRace,
    rouletteHistory: Array.isArray(raw.rouletteHistory) ? raw.rouletteHistory : [],
  };
}
