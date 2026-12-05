import React, { useEffect, useRef, useState } from 'react';
import { Award, Camera, Heart, ImagePlus, Maximize2, Upload, X } from 'lucide-react';
import type { Guest, PartyPhoto } from '../types/party.ts';
import { formatBytesCompact, optimizePhotoFile, type OptimizedPhotoResult } from '../utils/imageOptimizer.ts';
import { formatRelativeTimeEs, rankPhotos, validatePhotoUpload } from '../utils/partyLogic.ts';
import { playSoftTap, playSuccessChime } from '../utils/soundFx.ts';

interface PhotoGalleryProps {
  photos: PartyPhoto[];
  currentGuest: Guest | null;
  guestId: string | null;
  onRequireJoin: () => void;
  onUploadPhoto: (payload: {
    uploaderName: string;
    caption: string;
    imageUrl: string;
  }) => Promise<void>;
  onToggleVote: (photoId: string) => Promise<void>;
}

export const PhotoGallery: React.FC<PhotoGalleryProps> = ({
  photos,
  currentGuest,
  guestId,
  onRequireJoin,
  onUploadPhoto,
  onToggleVote,
}) => {
  const [viewMode, setViewMode] = useState<'recent' | 'contest'>('recent');
  const [uploaderName, setUploaderName] = useState(currentGuest?.name || '');
  const [caption, setCaption] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState('');
  const [optimizedMeta, setOptimizedMeta] = useState<OptimizedPhotoResult | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);
  const lightboxPhoto = photos.find((p) => p.id === lightboxPhotoId) || null;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (currentGuest?.name) {
      setUploaderName(currentGuest.name);
    }
  }, [currentGuest]);

  useEffect(() => {
    if (!lightboxPhotoId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhotoId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxPhotoId]);

  const rankedPhotos = rankPhotos(photos);
  const topThree = rankedPhotos.slice(0, 3);
  const displayedPhotos = viewMode === 'contest' ? rankedPhotos : photos;
  const actorId = guestId || 'guest-local';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setOptimizing(true);
    try {
      const optimized = await optimizePhotoFile(file);
      setPreviewDataUrl(optimized.dataUrl);
      setOptimizedMeta(optimized);
    } catch (err) {
      setPreviewDataUrl('');
      setOptimizedMeta(null);
      setFormError(err instanceof Error ? err.message : 'No pudimos procesar esa foto.');
    } finally {
      setOptimizing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validatePhotoUpload(caption, previewDataUrl);
    if (!check.valid) {
      setFormError(check.error || 'Completa la foto y su descripción.');
      return;
    }
    const finalName = (currentGuest?.name || uploaderName).trim();
    if (finalName.length < 2) {
      setFormError('Escribe tu nombre o únete para firmar la foto.');
      return;
    }
    setFormError(null);
    setUploading(true);
    try {
      await onUploadPhoto({
        uploaderName: finalName,
        caption: caption.trim(),
        imageUrl: previewDataUrl,
      });
      setCaption('');
      setPreviewDataUrl('');
      setOptimizedMeta(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      playSuccessChime();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error al subir la foto.');
    } finally {
      setUploading(false);
    }
  };

  const handleVote = async (photoId: string) => {
    playSoftTap();
    await onToggleVote(photoId);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header + Filter Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-stone-200 dark:border-zinc-800 pb-4 sm:pb-5">
        <div>
          <h2 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-4xl">
            Galería en Vivo y Concurso
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400 sm:text-base">
            Sube fotos desde tu cámara en tiempo real y vota por la mejor toma de la fiesta. Cada voto suma +15 puntos al autor.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-stone-200/70 dark:bg-zinc-800 p-1">
          <button
            type="button"
            onClick={() => setViewMode('recent')}
            className={`min-h-[40px] rounded-lg px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
              viewMode === 'recent'
                ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Más Recientes
          </button>
          <button
            type="button"
            onClick={() => setViewMode('contest')}
            className={`min-h-[40px] rounded-lg px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
              viewMode === 'contest'
                ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Mejor Foto
          </button>
        </div>
      </div>

      {/* Upload Form + Top 3 Contest Leaders */}
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-12 items-stretch">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Compartir Foto Ahora
              </h3>
              <span className="font-mono text-xs font-semibold text-rose-700 dark:text-rose-400">
                +30 pts
              </span>
            </div>

            {!currentGuest && (
              <div>
                <label
                  htmlFor="photo-author"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Tu nombre
                </label>
                <input
                  id="photo-author"
                  type="text"
                  value={uploaderName}
                  onChange={(e) => setUploaderName(e.target.value)}
                  placeholder="Ej: Santi M, Noe G, Fulano T..."
                  className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
                />
              </div>
            )}

            <div>
              <input
                ref={fileInputRef}
                id="photo-file-input"
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="sr-only"
              />
              <label
                htmlFor="photo-file-input"
                className="flex min-h-[120px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950/60 p-4 text-center transition-colors hover:border-rose-400 hover:bg-rose-50/30 dark:hover:bg-rose-950/20"
              >
                {optimizing ? (
                  <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Optimizando foto sin perder nitidez...
                  </span>
                ) : previewDataUrl ? (
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={previewDataUrl}
                      alt="Vista previa de la foto"
                      className="max-h-40 rounded-lg object-contain"
                    />
                    {optimizedMeta && (
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {optimizedMeta.width}×{optimizedMeta.height} · {optimizedMeta.formatLabel} ·{' '}
                        {formatBytesCompact(optimizedMeta.optimizedBytes)}
                        {optimizedMeta.originalBytes > optimizedMeta.optimizedBytes
                          ? ` (de ${formatBytesCompact(optimizedMeta.originalBytes)})`
                          : ''}
                      </span>
                    )}
                  </div>
                ) : (
                  <>
                    <Camera className="h-7 w-7 text-rose-600 dark:text-rose-400" />
                    <span className="mt-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                      Elegir foto o abrir cámara
                    </span>
                    <span className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      Optimización automática en alta calidad para carga rápida
                    </span>
                  </>
                )}
              </label>
            </div>

            <div>
              <label
                htmlFor="photo-caption"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Descripción del momento
              </label>
              <input
                id="photo-caption"
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Ej. Brindis sorpresa en la mesa principal"
                maxLength={140}
                className="mt-1 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
              />
            </div>

            {formError && (
              <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-400">
                {formError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={uploading || optimizing}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            <span>{optimizing ? 'Optimizando...' : uploading ? 'Subiendo...' : 'Publicar en Galería'}</span>
          </button>
        </form>

        {/* Top 3 Best Photo Contest Leaders */}
        <div className="lg:col-span-7 rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
                <Award className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                <h3 className="text-lg font-semibold">Votación: Mejor Foto del Evento</h3>
              </div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {photos.length} fotos
              </span>
            </div>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Las 3 fotografías más votadas en este momento por los invitados.
            </p>
          </div>

          {topThree.length === 0 ? (
            <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950/60 p-6 text-center">
              <Award className="h-8 w-8 text-amber-500" />
              <p className="mt-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                El concurso está listo para empezar
              </p>
              <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
                Las 3 fotos más votadas de la noche aparecerán aquí en vivo en cuanto los invitados suban sus primeras capturas.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              {topThree.map((photo, idx) => {
                const hasVoted = photo.votedBy.includes(actorId);
                return (
                  <div
                    key={photo.id}
                    className="group flex flex-col justify-between rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxPhotoId(photo.id)}
                      className="relative aspect-[4/3] w-full overflow-hidden bg-stone-200 dark:bg-zinc-800 text-left"
                      aria-label={`Ampliar foto de ${photo.uploaderName}`}
                    >
                      <img
                        src={photo.imageUrl}
                        alt={photo.caption}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 py-2 text-white">
                        <span className="font-mono text-xs font-bold tabular-nums">
                          #{idx + 1} · {photo.votes} {photo.votes === 1 ? 'voto' : 'votos'}
                        </span>
                      </div>
                    </button>
                    <div className="p-3 space-y-2">
                      <p className="line-clamp-2 text-xs font-medium text-zinc-800 dark:text-zinc-200">
                        {photo.caption}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                          {photo.uploaderName}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleVote(photo.id)}
                          aria-pressed={hasVoted}
                          className={`flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                            hasVoted
                              ? 'bg-rose-600 text-white'
                              : 'border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <Heart className={`h-3.5 w-3.5 ${hasVoted ? 'fill-current' : ''}`} />
                          <span>{hasVoted ? 'Votada' : 'Votar'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Dynamic Photo Grid */}
      {displayedPhotos.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 sm:p-12 text-center">
          <ImagePlus className="mx-auto h-8 w-8 text-zinc-400 dark:text-zinc-500" />
          <p className="mt-3 text-base font-medium text-zinc-800 dark:text-zinc-200">
            Aún no hay fotos en la galería
          </p>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Sé el primero en capturar un momento de la fiesta.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {displayedPhotos.map((photo) => {
            const hasVoted = photo.votedBy.includes(actorId);
            return (
              <article
                key={photo.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100 dark:bg-zinc-800">
                  <img
                    src={photo.imageUrl}
                    alt={photo.caption}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <button
                    type="button"
                    onClick={() => setLightboxPhotoId(photo.id)}
                    aria-label={`Ver en grande: ${photo.caption}`}
                    className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950/65 text-white opacity-90 transition-opacity hover:bg-zinc-950"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4 sm:p-5 gap-3 sm:gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                        {photo.uploaderName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTimeEs(photo.createdAt)}</span>
                    </div>
                    <p className="mt-2 text-base font-medium leading-snug text-zinc-900 dark:text-zinc-100">
                      {photo.caption}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-stone-100 dark:border-zinc-800 pt-3">
                    <span className="font-mono text-sm font-semibold text-zinc-700 dark:text-zinc-300 tabular-nums">
                      {photo.votes} {photo.votes === 1 ? 'voto' : 'votos'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentGuest) {
                          onRequireJoin();
                        }
                        handleVote(photo.id);
                      }}
                      aria-pressed={hasVoted}
                      className={`flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                        hasVoted
                          ? 'bg-rose-600 text-white hover:bg-rose-700'
                          : 'border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-stone-100 dark:hover:bg-zinc-700'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${hasVoted ? 'fill-current' : ''}`} />
                      <span>{hasVoted ? 'Tu Voto' : 'Votar Foto'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada de fotografía"
          onClick={() => setLightboxPhotoId(null)}
        >
          <div
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl bg-white dark:bg-zinc-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxPhotoId(null)}
              aria-label="Cerrar vista ampliada"
              className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-950/75 text-white hover:bg-zinc-950"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="bg-zinc-950 flex max-h-[70vh] items-center justify-center overflow-hidden">
              <img
                src={lightboxPhoto.imageUrl}
                alt={lightboxPhoto.caption}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                  {lightboxPhoto.caption}
                </p>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  Foto de {lightboxPhoto.uploaderName} · {formatRelativeTimeEs(lightboxPhoto.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleVote(lightboxPhoto.id)}
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                <Heart className="h-4 w-4 fill-current" />
                <span className="tabular-nums">Votar ({lightboxPhoto.votes})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
