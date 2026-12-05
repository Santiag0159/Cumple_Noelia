import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AdminStatus,
  AnimalGameMode,
  AvatarPaletteKey,
  DuelCategoryKey,
  GenderKey,
  PartyState,
  PrivateMessage,
  WsServerEvent,
} from '../types/party.ts';

const GUEST_STORAGE_KEY = 'fiesta_guest_id_v1';

export interface ToastNotice {
  id: number;
  message: string;
}

async function apiPost<T>(
  url: string,
  body: unknown,
  headers?: Record<string, string>,
): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Ocurrió un error al procesar la solicitud.');
  }
  return data;
}

export function usePartySync() {
  const [partyState, setPartyState] = useState<PartyState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guestId, setGuestId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(GUEST_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  // Admin session token held strictly in memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const adminTokenRef = useRef<string | null>(null);
  adminTokenRef.current = adminToken;
  const [adminStatus, setAdminStatus] = useState<AdminStatus>({
    mode: 'claim',
    isAdmin: false,
  });
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushToast = useCallback((message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-1), { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error('No se pudo cargar el estado de la fiesta.');
      const data = (await res.json()) as PartyState;
      setPartyState(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de conexión.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAdminStatus = useCallback(async (tokenOverride?: string | null) => {
    const tokenToUse = tokenOverride !== undefined ? tokenOverride : adminTokenRef.current;
    try {
      const res = await fetch('/api/admin/status', {
        headers: tokenToUse ? { Authorization: `Bearer ${tokenToUse}` } : undefined,
      });
      if (!res.ok) return;
      const data = (await res.json()) as AdminStatus;
      setAdminStatus(data);
      if (!data.isAdmin && tokenToUse) {
        adminTokenRef.current = null;
        setAdminToken(null);
      }
    } catch {
      // Ignore transient status fetch failure
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    fetchState();
    fetchAdminStatus(null);

    function connectWs() {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (!disposed) setWsConnected(true);
        };

        ws.onmessage = (evt) => {
          if (disposed) return;
          try {
            const parsed = JSON.parse(evt.data as string) as WsServerEvent;
            if (parsed.type === 'state:sync') {
              setPartyState(parsed.payload);
              setLoading(false);
            } else if (parsed.type === 'toast') {
              pushToast(parsed.payload.message);
            }
          } catch {
            // Ignore malformed message
          }
        };

        ws.onclose = () => {
          if (disposed) return;
          setWsConnected(false);
          reconnectTimerRef.current = setTimeout(connectWs, 2500);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        setWsConnected(false);
      }
    }

    connectWs();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [fetchState, fetchAdminStatus, pushToast]);

  const adminRequest = useCallback(
    async <T,>(url: string, init: RequestInit = {}): Promise<T> => {
      const headers: Record<string, string> = {
        ...(init.headers as Record<string, string> | undefined),
      };
      if (init.body && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const res = await fetch(url, { ...init, headers });
      const data = (await res.json()) as T & { error?: string };
      if (res.status === 401) {
        setAdminToken(null);
        await fetchAdminStatus(null);
        throw new Error(data.error || 'Acceso restringido al administrador.');
      }
      if (!res.ok) {
        throw new Error(data.error || 'Ocurrió un error al procesar la solicitud.');
      }
      return data;
    },
    [adminToken, fetchAdminStatus],
  );

  const claimAdmin = useCallback(async (password: string) => {
    const data = await apiPost<{ token: string; mode: AdminStatus['mode']; isAdmin: boolean }>(
      '/api/admin/claim',
      { password },
    );
    setAdminToken(data.token);
    setAdminStatus({ mode: data.mode, isAdmin: true });
  }, []);

  const loginAdmin = useCallback(async (password: string) => {
    const data = await apiPost<{ token: string; mode: AdminStatus['mode']; isAdmin: boolean }>(
      '/api/admin/login',
      { password },
    );
    setAdminToken(data.token);
    setAdminStatus({ mode: data.mode, isAdmin: true });
  }, []);

  const logoutAdmin = useCallback(async () => {
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : undefined,
      });
    } catch {
      // Ignore network errors during logout
    }
    setAdminToken(null);
    await fetchAdminStatus(null);
  }, [adminToken, fetchAdminStatus]);

  const exportBackup = useCallback(async () => {
    const res = await fetch('/api/export', {
      headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : undefined,
    });
    if (res.status === 401) {
      setAdminToken(null);
      await fetchAdminStatus(null);
      throw new Error('Inicia sesión como administrador para descargar el respaldo.');
    }
    if (!res.ok) {
      throw new Error('No se pudo generar el respaldo.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const code = (partyState?.config.roomCode || 'fiesta').toLowerCase();
    link.href = url;
    link.download = `fiesta-${code}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [adminToken, fetchAdminStatus, partyState?.config.roomCode]);

  const currentGuest =
    partyState && guestId
      ? partyState.guests.find((g) => g.id === guestId) || null
      : null;

  const joinParty = useCallback(
    async (payload: {
      name: string;
      gender: GenderKey;
      avatarColor: AvatarPaletteKey;
      funFact?: string;
    }) => {
      const res = await apiPost<{ guest: { id: string }; state: PartyState }>('/api/join', {
        id: guestId || undefined,
        ...payload,
      });
      setGuestId(res.guest.id);
      try {
        localStorage.setItem(GUEST_STORAGE_KEY, res.guest.id);
      } catch {
        // Ignore storage error
      }
      setPartyState(res.state);
      return res.guest;
    },
    [guestId],
  );

  const updateConfig = useCallback(
    async (payload: { honoreeName: string; partyTitle: string; welcomeNote: string }) => {
      const res = await adminRequest<{ state: PartyState }>('/api/config', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setPartyState(res.state);
    },
    [adminRequest],
  );

  // --- Same-Gender 10s STOP Quiz ---

  const startGenderQuiz = useCallback(async (gender: GenderKey) => {
    const res = await apiPost<{ state: PartyState }>('/api/quiz/start', { gender });
    setPartyState(res.state);
  }, []);

  const nextGenderQuiz = useCallback(async (gender: GenderKey) => {
    const res = await apiPost<{ state: PartyState }>('/api/quiz/next', { gender });
    setPartyState(res.state);
  }, []);

  const selectQuizOption = useCallback(
    async (optionIndex: number) => {
      if (!guestId) throw new Error('Únete primero con tu nombre y género.');
      const res = await apiPost<{ state: PartyState }>('/api/quiz/select', {
        guestId,
        optionIndex,
      });
      setPartyState(res.state);
    },
    [guestId],
  );

  const skipQuizQuestion = useCallback(async () => {
    if (!guestId) throw new Error('Únete primero con tu nombre y género.');
    const res = await apiPost<{ state: PartyState }>('/api/quiz/skip', { guestId });
    setPartyState(res.state);
  }, [guestId]);

  const stopGenderQuiz = useCallback(async () => {
    if (!guestId) throw new Error('Únete primero con tu nombre y género.');
    const res = await apiPost<{ state: PartyState }>('/api/quiz/stop', { guestId });
    setPartyState(res.state);
    return res;
  }, [guestId]);

  const addTriviaQuestion = useCallback(
    async (payload: {
      targetGender: GenderKey;
      category: string;
      question: string;
      options: [string, string, string, string];
      correctIndex: number;
    }) => {
      const res = await adminRequest<{ state: PartyState }>('/api/trivia/add-question', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setPartyState(res.state);
    },
    [adminRequest],
  );

  const deleteTriviaQuestion = useCallback(
    async (questionId: string) => {
      const res = await adminRequest<{ state: PartyState }>(
        `/api/trivia/questions/${questionId}`,
        { method: 'DELETE' },
      );
      setPartyState(res.state);
    },
    [adminRequest],
  );

  // --- Animal Guess Game ---

  const startAnimalRound = useCallback(
    async (mode: AnimalGameMode) => {
      const res = await apiPost<{ state: PartyState }>('/api/animals/start', {
        guestId: guestId || undefined,
        mode,
      });
      setPartyState(res.state);
    },
    [guestId],
  );

  const recordAnimalQuestion = useCallback(async (answer: 'yes' | 'no') => {
    const res = await apiPost<{ state: PartyState }>('/api/animals/question', { answer });
    setPartyState(res.state);
  }, []);

  const claimAnimalWin = useCallback(async () => {
    const res = await apiPost<{ state: PartyState; pointsEarned: number }>('/api/animals/win', {
      guestId: guestId || undefined,
    });
    setPartyState(res.state);
    return res.pointsEarned;
  }, [guestId]);

  const claimAnimalFail = useCallback(async () => {
    const res = await apiPost<{ state: PartyState; pointsDelta: number }>('/api/animals/fail', {
      guestId: guestId || undefined,
    });
    setPartyState(res.state);
    return res.pointsDelta;
  }, [guestId]);

  const skipAnimalCard = useCallback(async () => {
    const res = await apiPost<{ state: PartyState }>('/api/animals/skip', {});
    setPartyState(res.state);
  }, []);

  const addAnimalCard = useCallback(
    async (payload: { name: string; emoji: string; hint: string }) => {
      const res = await adminRequest<{ state: PartyState }>('/api/animals/add-card', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setPartyState(res.state);
    },
    [adminRequest],
  );

  const deleteAnimalCard = useCallback(
    async (cardId: string) => {
      const res = await adminRequest<{ state: PartyState }>(`/api/animals/cards/${cardId}`, {
        method: 'DELETE',
      });
      setPartyState(res.state);
    },
    [adminRequest],
  );

  // --- Preguntados Live 15-Flash Duel (Always Random) ---

  const startPreguntadosDuel = useCallback(async (mode?: 'next' | 'new_match') => {
    const res = await apiPost<{ state: PartyState }>('/api/duel/start', {
      mode: mode || 'next',
    });
    setPartyState(res.state);
  }, []);

  const answerPreguntadosDuel = useCallback(
    async (optionIndex: number) => {
      if (!guestId) throw new Error('Únete primero con tu nombre para competir.');
      const res = await apiPost<{ state: PartyState; correct: boolean; pointsEarned?: number; penalty?: number }>(
        '/api/duel/answer',
        { guestId, optionIndex },
      );
      setPartyState(res.state);
      return res;
    },
    [guestId],
  );

  const revealPreguntadosDuel = useCallback(async () => {
    const res = await apiPost<{ state: PartyState }>('/api/duel/reveal', {});
    setPartyState(res.state);
  }, []);

  const finishPreguntadosMatch = useCallback(async () => {
    const res = await apiPost<{ state: PartyState }>('/api/duel/finish-match', {});
    setPartyState(res.state);
  }, []);

  const addDuelQuestion = useCallback(
    async (payload: {
      category: DuelCategoryKey;
      question: string;
      options: [string, string, string, string];
      correctIndex: number;
    }) => {
      const res = await adminRequest<{ state: PartyState }>('/api/duel/add-question', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setPartyState(res.state);
    },
    [adminRequest],
  );

  const deleteDuelQuestion = useCallback(
    async (questionId: string) => {
      const res = await adminRequest<{ state: PartyState }>(`/api/duel/questions/${questionId}`, {
        method: 'DELETE',
      });
      setPartyState(res.state);
    },
    [adminRequest],
  );

  // --- Icebreaker Missions ---

  const addIcebreakerMission = useCallback(
    async (payload: { title: string; description: string; points: number }) => {
      const res = await adminRequest<{ state: PartyState }>('/api/icebreaker/missions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setPartyState(res.state);
    },
    [adminRequest],
  );

  const updateIcebreakerMission = useCallback(
    async (id: string, payload: { title: string; description: string; points: number }) => {
      const res = await adminRequest<{ state: PartyState }>(`/api/icebreaker/missions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setPartyState(res.state);
    },
    [adminRequest],
  );

  const deleteIcebreakerMission = useCallback(
    async (id: string) => {
      const res = await adminRequest<{ state: PartyState }>(`/api/icebreaker/missions/${id}`, {
        method: 'DELETE',
      });
      setPartyState(res.state);
    },
    [adminRequest],
  );

  const resetPartyToZero = useCallback(async () => {
    const res = await adminRequest<{ state: PartyState }>('/api/host/reset-party', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setPartyState(res.state);
  }, [adminRequest]);

  const completeIcebreaker = useCallback(
    async (payload: { missionId: string; metPersonName: string; note?: string }) => {
      if (!guestId) throw new Error('Únete primero con tu nombre para sumar puntos.');
      const res = await apiPost<{ state: PartyState }>('/api/icebreaker/complete', {
        guestId,
        ...payload,
      });
      setPartyState(res.state);
    },
    [guestId],
  );

  // --- Wishes & Photos ---

  const submitWish = useCallback(
    async (payload: { authorName: string; relation: string; message: string }) => {
      const res = await apiPost<{ state: PartyState }>('/api/wishes', {
        authorId: guestId || undefined,
        ...payload,
      });
      setPartyState(res.state);
    },
    [guestId],
  );

  const toggleWishHeart = useCallback(
    async (wishId: string) => {
      const actor = guestId || 'guest-local';
      const res = await apiPost<{ state: PartyState }>(`/api/wishes/${wishId}/heart`, {
        guestId: actor,
      });
      setPartyState(res.state);
    },
    [guestId],
  );

  const uploadPhoto = useCallback(
    async (payload: { uploaderName: string; caption: string; imageUrl: string }) => {
      const res = await apiPost<{ state: PartyState }>('/api/photos', {
        uploaderId: guestId || undefined,
        ...payload,
      });
      setPartyState(res.state);
    },
    [guestId],
  );

  const togglePhotoVote = useCallback(
    async (photoId: string) => {
      const actor = guestId || 'guest-local';
      const res = await apiPost<{ state: PartyState }>(`/api/photos/${photoId}/vote`, {
        guestId: actor,
      });
      setPartyState(res.state);
    },
    [guestId],
  );

  // --- Confidential Admin-Only Affection Messages ---

  const submitPrivateMessage = useCallback(
    async (payload: { senderName: string; message: string }) => {
      return apiPost<{ ok: boolean; id: string }>('/api/private-messages', payload);
    },
    [],
  );

  const fetchPrivateMessages = useCallback(async () => {
    const res = await adminRequest<{ messages: PrivateMessage[] }>('/api/private-messages');
    return res.messages;
  }, [adminRequest]);

  const deletePrivateMessage = useCallback(
    async (id: string) => {
      const res = await adminRequest<{ messages: PrivateMessage[] }>(`/api/private-messages/${id}`, {
        method: 'DELETE',
      });
      return res.messages;
    },
    [adminRequest],
  );

  // --- Timba: Carreras de Caballos & Ruleta ---

  const joinHorseRace = useCallback(async () => {
    if (!guestId) throw new Error('Únete primero con tu nombre.');
    const res = await apiPost<{ state: PartyState }>('/api/timba/race/join', { guestId });
    setPartyState(res.state);
  }, [guestId]);

  const startHorseRace = useCallback(async () => {
    const res = await apiPost<{ state: PartyState }>('/api/timba/race/start', {});
    setPartyState(res.state);
  }, []);

  const tapHorseRace = useCallback(
    async (taps = 1) => {
      if (!guestId) throw new Error('Únete primero con tu nombre.');
      const res = await apiPost<{ state: PartyState }>('/api/timba/race/tap', { guestId, taps });
      setPartyState(res.state);
    },
    [guestId],
  );

  const resetHorseRace = useCallback(async () => {
    const res = await apiPost<{ state: PartyState }>('/api/timba/race/reset', {});
    setPartyState(res.state);
  }, []);

  const spinRoulette = useCallback(
    async (payload: { chosenNumbers: number[]; bet: number; adminFavorChosen?: boolean }) => {
      if (!guestId) throw new Error('Únete primero con tu nombre.');
      const token = adminTokenRef.current;
      return apiPost<{
        winningNumber: number;
        won: boolean;
        pointsDelta: number;
        state: PartyState;
      }>(
        '/api/timba/roulette/spin',
        { guestId, ...payload },
        token ? { Authorization: `Bearer ${token}` } : undefined,
      );
    },
    [guestId],
  );

  const applySyncedState = useCallback((nextState: PartyState) => {
    setPartyState(nextState);
  }, []);

  return {
    partyState,
    loading,
    error,
    guestId,
    currentGuest,
    adminStatus,
    wsConnected,
    toasts,
    pushToast,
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
  };
}
