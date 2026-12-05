import React, { useEffect, useState } from 'react';
import { Heart, MessageSquareHeart, Send } from 'lucide-react';
import type { Guest, WishMessage } from '../types/party.ts';
import { formatRelativeTimeEs, validateWishInput } from '../utils/partyLogic.ts';
import { playSoftTap, playSuccessChime } from '../utils/soundFx.ts';

interface WishesWallProps {
  honoreeName: string;
  wishes: WishMessage[];
  currentGuest: Guest | null;
  guestId: string | null;
  onSubmitWish: (payload: {
    authorName: string;
    relation: string;
    message: string;
  }) => Promise<void>;
  onToggleHeart: (wishId: string) => Promise<void>;
}

export const WishesWall: React.FC<WishesWallProps> = ({
  honoreeName,
  wishes,
  currentGuest,
  guestId,
  onSubmitWish,
  onToggleHeart,
}) => {
  const [authorName, setAuthorName] = useState(currentGuest?.name || '');
  const [relation, setRelation] = useState(currentGuest?.relation || 'Invitado');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (currentGuest) {
      setAuthorName(currentGuest.name);
      setRelation(currentGuest.relation);
    }
  }, [currentGuest]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalAuthor = currentGuest?.name || authorName;
    const check = validateWishInput(finalAuthor, message);
    if (!check.valid) {
      setError(check.error || 'Revisa tu mensaje.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmitWish({
        authorName: finalAuthor.trim(),
        relation: currentGuest?.relation || relation,
        message: message.trim(),
      });
      setMessage('');
      playSuccessChime();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos enviar tu mensaje.');
    } finally {
      setSubmitting(false);
    }
  };

  const actorId = guestId || 'guest-local';

  return (
    <div className="space-y-5 sm:space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-stone-200 dark:border-zinc-800 pb-4 sm:pb-5">
        <div>
          <h2 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-4xl">
            Mensajes para {honoreeName}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400 sm:text-base">
            Deja una dedicatoria personalizada, un recuerdo especial o un deseo de cumpleaños para que {honoreeName} lo guarde para siempre.
          </p>
        </div>
        <span className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 tabular-nums">
          {wishes.length} felicitaciones publicadas
        </span>
      </div>

      <div className="grid gap-5 sm:gap-8 lg:grid-cols-12 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-6 space-y-3.5 sm:space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Escribir Felicitación
            </h3>
            <span className="font-mono text-xs font-semibold text-rose-700 dark:text-rose-400">
              +25 pts
            </span>
          </div>

          {!currentGuest && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="wish-name"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Tu nombre
                </label>
                <input
                  id="wish-name"
                  type="text"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="Ej: Santi M, Noe G, Fulano T..."
                  maxLength={32}
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                />
              </div>
              <div>
                <label
                  htmlFor="wish-rel"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Vínculo
                </label>
                <input
                  id="wish-rel"
                  type="text"
                  value={relation}
                  onChange={(e) => setRelation(e.target.value)}
                  placeholder="Amigo/a, Familia, Invitado..."
                  maxLength={32}
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="wish-message"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Tu mensaje personalizado
            </label>
            <textarea
              id="wish-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={`¡Feliz cumpleaños, ${honoreeName}! Te deseo...`}
              maxLength={320}
              className="mt-1.5 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-3 text-base text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-rose-600 focus:outline-none"
            />
            <div className="mt-1 flex justify-end text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              {message.length}/320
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
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-rose-600 px-5 py-3 text-sm font-semibold text-white hover:bg-zinc-800 dark:hover:bg-rose-700 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? 'Enviando...' : 'Enviar Felicitación'}</span>
          </button>
        </form>

        <div className="lg:col-span-7 grid gap-3.5 sm:gap-4 sm:grid-cols-2">
          {wishes.length === 0 ? (
            <div className="sm:col-span-2 rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-7 sm:p-10 text-center">
              <MessageSquareHeart className="mx-auto h-8 w-8 text-zinc-400 dark:text-zinc-500" />
              <p className="mt-2 text-base font-medium text-zinc-800 dark:text-zinc-200">
                Sé la primera persona en felicitar a {honoreeName}
              </p>
            </div>
          ) : (
            wishes.map((wish) => {
              const hearted = wish.heartedBy.includes(actorId);
              return (
                <article
                  key={wish.id}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 gap-3 sm:gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {wish.authorName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{wish.relation}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTimeEs(wish.createdAt)}</span>
                    </div>
                    <p className="text-base leading-relaxed text-zinc-800 dark:text-zinc-200">
                      “{wish.message}”
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-stone-100 dark:border-zinc-800 pt-3">
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      Dedicatoria en vivo
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playSoftTap();
                        onToggleHeart(wish.id);
                      }}
                      aria-label={`Dar corazón a mensaje de ${wish.authorName}`}
                      aria-pressed={hearted}
                      className={`flex min-h-[42px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                        hearted
                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400'
                          : 'text-zinc-600 dark:text-zinc-400 hover:bg-stone-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          hearted ? 'fill-rose-600 text-rose-600 dark:fill-rose-500 dark:text-rose-500' : ''
                        }`}
                      />
                      <span className="font-mono tabular-nums">{wish.hearts}</span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
