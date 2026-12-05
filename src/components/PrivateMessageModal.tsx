import React, { useEffect, useState } from 'react';
import { CheckCircle2, HeartHandshake, Lock, Mail, Send, ShieldCheck, Trash2, X } from 'lucide-react';
import type { AdminStatus, Guest, PrivateMessage } from '../types/party.ts';
import { formatRelativeTimeEs, validateWishInput } from '../utils/partyLogic.ts';
import { playSoftTap, playSuccessChime } from '../utils/soundFx.ts';

interface PrivateMessageModalProps {
  open: boolean;
  onClose: () => void;
  honoreeName: string;
  currentGuest: Guest | null;
  adminStatus: AdminStatus;
  onRequireAdminLogin: () => void;
  onSubmitPrivateMessage: (payload: { senderName: string; message: string }) => Promise<unknown>;
  onFetchPrivateMessages: () => Promise<PrivateMessage[]>;
  onDeletePrivateMessage: (id: string) => Promise<PrivateMessage[]>;
}

export const PrivateMessageModal: React.FC<PrivateMessageModalProps> = ({
  open,
  onClose,
  honoreeName,
  currentGuest,
  adminStatus,
  onRequireAdminLogin,
  onSubmitPrivateMessage,
  onFetchPrivateMessages,
  onDeletePrivateMessage,
}) => {
  const [tab, setTab] = useState<'write' | 'inbox'>('write');
  const [senderName, setSenderName] = useState(currentGuest?.name || '');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentSuccess, setSentSuccess] = useState(false);

  const [messages, setMessages] = useState<PrivateMessage[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);

  useEffect(() => {
    if (currentGuest?.name && !senderName) {
      setSenderName(currentGuest.name);
    }
  }, [currentGuest?.name, senderName]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSentSuccess(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || tab !== 'inbox' || !adminStatus.isAdmin) return;
    let cancelled = false;
    setLoadingInbox(true);
    setInboxError(null);
    onFetchPrivateMessages()
      .then((list) => {
        if (!cancelled) setMessages(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setInboxError(err instanceof Error ? err.message : 'No pudimos cargar el buzón.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInbox(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab, adminStatus.isAdmin, onFetchPrivateMessages]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateWishInput(senderName, message);
    if (!check.valid) {
      setError(check.error || 'Revisa tu nombre y tu mensaje.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmitPrivateMessage({
        senderName: senderName.trim(),
        message: message.trim(),
      });
      setMessage('');
      setSentSuccess(true);
      playSuccessChime();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar tu mensaje íntimo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setInboxError(null);
    try {
      const updated = await onDeletePrivateMessage(id);
      setMessages(updated);
      playSoftTap();
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : 'No se pudo eliminar el mensaje.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/65 dark:bg-black/80 sm:items-center sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="private-note-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-7 shadow-2xl max-h-[92dvh] overflow-y-auto space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 dark:border-zinc-800 pb-3.5">
          <div className="flex items-start gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="private-note-title"
                className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100 sm:text-xl"
              >
                Mensaje Íntimo para {honoreeName}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                Confidencial · No aparece en el muro público (solo lo ve el Admin)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar mensaje privado"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 dark:bg-zinc-800 p-1">
          <button
            type="button"
            onClick={() => setTab('write')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'write'
                ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Escribir Mensaje</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'inbox'
                ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Buzón Privado (Admin)</span>
          </button>
        </div>

        {tab === 'write' ? (
          sentSuccess ? (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/35 p-6 text-center space-y-3">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600 dark:text-emerald-400" />
              <h3 className="font-display text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                Guardado en secreto para {honoreeName}
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-300">
                Tu mensaje de cariño fue enviado al buzón privado. Nadie más en la fiesta podrá verlo.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setSentSuccess(false)}
                  className="min-h-[42px] rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                >
                  Escribir otro
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Listo
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 px-3.5 py-2.5 text-xs text-zinc-600 dark:text-zinc-400 flex items-start gap-2">
                <Lock className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                <span>
                  Este mensaje es 100% íntimo y confidencial: se guarda de forma privada y solo puede abrirlo el administrador de la fiesta.
                </span>
              </div>

              <div>
                <label
                  htmlFor="priv-sender"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  De parte de
                </label>
                <input
                  id="priv-sender"
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Ej: Santi M, Tu mejor amiga, Mamá..."
                  maxLength={32}
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-rose-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="priv-message"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Tu mensaje íntimo de cariño
                </label>
                <textarea
                  id="priv-message"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={`Escribe algo especial y personal para ${honoreeName}...`}
                  maxLength={600}
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-3 text-sm sm:text-base text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-rose-600 focus:outline-none"
                />
                <div className="mt-1 flex justify-end text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {message.length}/600
                </div>
              </div>

              {error && (
                <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-400">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? 'Guardando en privado...' : 'Enviar Mensaje Confidencial'}</span>
              </button>
            </form>
          )
        ) : !adminStatus.isAdmin ? (
          <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-6 text-center space-y-3">
            <Lock className="mx-auto h-9 w-9 text-zinc-500 dark:text-zinc-400" />
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Contenido Exclusivo del Administrador
            </h3>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              Para proteger la intimidad de quienes escribieron a {honoreeName}, solo el anfitrión con contraseña de administrador puede abrir este buzón.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequireAdminLogin();
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:hover:bg-rose-700"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Desbloquear como Admin</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                <span>Buzón confidencial desbloqueado</span>
              </span>
              <span className="tabular-nums">{messages.length} mensajes</span>
            </div>

            {inboxError && (
              <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-400">
                {inboxError}
              </p>
            )}

            {loadingInbox ? (
              <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Abriendo buzón privado...
              </p>
            ) : messages.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
                Todavía no hay mensajes íntimos guardados.
              </div>
            ) : (
              <ul className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
                {messages.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.senderName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTimeEs(item.createdAt)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label={`Eliminar mensaje privado de ${item.senderName}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
                      “{item.message}”
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
