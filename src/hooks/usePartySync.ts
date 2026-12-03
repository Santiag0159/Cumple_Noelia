import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminStatus, AvatarPaletteKey, PartyState, WsServerEvent } from '../types/party.ts';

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
    setToasts((prev) => [...prev.slice(-2), { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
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
      relation: string;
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

  const startTrivia = useCallback(async () => {
    const res = await apiPost<{ state: PartyState }>('/api/trivia/start', {});
    setPartyState(res.state);
  }, []);

  const nextTrivia = useCallback(async () => {
    const res = await apiPost<{ state: PartyState }>('/api/trivia/next', {});
    setPartyState(res.state);
  }, []);

  const revealTrivia = useCallback(async () => {
    const res = await apiPost<{ state: PartyState }>('/api/trivia/reveal', {});
    setPartyState(res.state);
  }, []);

  const answerTrivia = useCallback(
    async (optionIndex: number) => {
      if (!guestId) throw new Error('Únete primero con tu nombre para responder.');
      const res = await apiPost<{ state: PartyState }>('/api/trivia/answer', {
        guestId,
        optionIndex,
      });
      setPartyState(res.state);
    },
    [guestId],
  );

  const addTriviaQuestion = useCallback(
    async (payload: {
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

  const spinWheel = useCallback(async () => {
    const res = await apiPost<{ state: PartyState }>('/api/wheel/spin', {
      guestId: guestId || undefined,
    });
    setPartyState(res.state);
  }, [guestId]);

  const completeWheelChallenge = useCallback(async () => {
    if (!guestId) throw new Error('Únete primero con tu nombre para sumar puntos.');
    const res = await apiPost<{ state: PartyState }>('/api/wheel/complete', { guestId });
    setPartyState(res.state);
  }, [guestId]);

  const addWheelChallenge = useCallback(
    async (payload: { title: string; category: string; prompt: string; points: number }) => {
      const res = await adminRequest<{ state: PartyState }>('/api/wheel/add-challenge', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setPartyState(res.state);
    },
    [adminRequest],
  );

  const deleteWheelChallenge = useCallback(
    async (challengeId: string) => {
      const res = await adminRequest<{ state: PartyState }>(
        `/api/wheel/challenges/${challengeId}`,
        { method: 'DELETE' },
      );
      setPartyState(res.state);
    },
    [adminRequest],
  );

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

  const startDuel = useCallback(async () => {
    const res = await apiPost<{ state: PartyState }>('/api/duel/start', {});
    setPartyState(res.state);
  }, []);

  const tapDuel = useCallback(async () => {
    if (!guestId) throw new Error('Únete primero con tu nombre para competir.');
    const res = await apiPost<{ state: PartyState; reactionMs?: number }>('/api/duel/tap', {
      guestId,
    });
    setPartyState(res.state);
    return res;
  }, [guestId]);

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
  };
}
