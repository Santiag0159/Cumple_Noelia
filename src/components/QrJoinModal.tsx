import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Monitor,
  Moon,
  QrCode,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sun,
  UserPlus,
  X,
} from 'lucide-react';
import type { AdminStatus, AvatarPaletteKey, GenderKey, Guest, PartyConfig } from '../types/party.ts';
import { GENDER_OPTIONS, type ThemePreference, validateGuestName } from '../utils/partyLogic.ts';

interface QrJoinModalProps {
  open: boolean;
  onClose: () => void;
  config: PartyConfig;
  currentGuest: Guest | null;
  adminStatus: AdminStatus;
  initialTab?: 'join' | 'qr' | 'host';
  themePreference: ThemePreference;
  onChangeTheme: (pref: ThemePreference) => void;
  onJoin: (payload: {
    name: string;
    gender: GenderKey;
    avatarColor: AvatarPaletteKey;
    funFact?: string;
  }) => Promise<unknown>;
  onUpdateConfig: (payload: {
    honoreeName: string;
    partyTitle: string;
    welcomeNote: string;
  }) => Promise<void>;
  onResetParty: () => Promise<void>;
  onClaimAdmin: (password: string) => Promise<void>;
  onLoginAdmin: (password: string) => Promise<void>;
  onLogoutAdmin: () => Promise<void>;
  onExportBackup: () => Promise<void>;
}

const AVATAR_OPTIONS: Array<{ key: AvatarPaletteKey; label: string; bg: string }> = [
  { key: 'rose', label: 'Rosa Rubí', bg: 'bg-rose-600' },
  { key: 'coral', label: 'Coral', bg: 'bg-orange-500' },
  { key: 'amber', label: 'Ámbar', bg: 'bg-amber-600' },
  { key: 'gold', label: 'Dorado', bg: 'bg-yellow-600' },
  { key: 'emerald', label: 'Esmeralda', bg: 'bg-emerald-600' },
  { key: 'teal', label: 'Turquesa', bg: 'bg-teal-700' },
  { key: 'cyan', label: 'Cian', bg: 'bg-cyan-600' },
  { key: 'cobalt', label: 'Cobalto', bg: 'bg-blue-700' },
  { key: 'indigo', label: 'Índigo', bg: 'bg-indigo-600' },
  { key: 'plum', label: 'Ciruela', bg: 'bg-purple-700' },
  { key: 'fuchsia', label: 'Fucsia', bg: 'bg-fuchsia-600' },
  { key: 'slate', label: 'Grafito', bg: 'bg-zinc-700' },
];

export const QrJoinModal: React.FC<QrJoinModalProps> = ({
  open,
  onClose,
  config,
  currentGuest,
  adminStatus,
  initialTab = 'join',
  themePreference,
  onChangeTheme,
  onJoin,
  onUpdateConfig,
  onResetParty,
  onClaimAdmin,
  onLoginAdmin,
  onLogoutAdmin,
  onExportBackup,
}) => {
  const [tab, setTab] = useState<'join' | 'qr' | 'host'>(initialTab);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  // Guest form state
  const [name, setName] = useState(currentGuest?.name || '');
  const [gender, setGender] = useState<GenderKey>(currentGuest?.gender || 'hombre');
  const [avatarColor, setAvatarColor] = useState<AvatarPaletteKey>(
    currentGuest?.avatarColor || 'rose',
  );
  const [funFact, setFunFact] = useState(currentGuest?.funFact || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Admin auth state
  const [adminPassword, setAdminPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [adminSubmitting, setAdminSubmitting] = useState(false);

  // Host config state
  const [honoreeName, setHonoreeName] = useState(config.honoreeName);
  const [partyTitle, setPartyTitle] = useState(config.partyTitle);
  const [welcomeNote, setWelcomeNote] = useState(config.welcomeNote);
  const [hostSaved, setHostSaved] = useState(false);
  const [hostError, setHostError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setTab(initialTab);
    setConfirmReset(false);
    setAdminAuthError(null);
    setHostError(null);
  }, [initialTab, open]);

  useEffect(() => {
    if (currentGuest) {
      setName(currentGuest.name);
      setGender(currentGuest.gender || 'hombre');
      setAvatarColor(currentGuest.avatarColor);
      setFunFact(currentGuest.funFact);
    }
  }, [currentGuest]);

  useEffect(() => {
    setHonoreeName(config.honoreeName);
    setPartyTitle(config.partyTitle);
    setWelcomeNote(config.welcomeNote);
  }, [config]);

  const joinUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?join=1` : 'https://fiesta.local/?join=1';

  useEffect(() => {
    if (!open) return;
    QRCode.toDataURL(joinUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#18181B', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [open, joinUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleGuestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateGuestName(name);
    if (!check.valid) {
      setFormError(check.error || 'Nombre inválido.');
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      await onJoin({ name: name.trim(), gender, avatarColor, funFact: funFact.trim() });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No pudimos registrarte.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = adminPassword.trim();
    if (!clean) {
      setAdminAuthError('Ingresa la contraseña de administrador.');
      return;
    }
    setAdminAuthError(null);
    setAdminSubmitting(true);
    try {
      if (adminStatus.mode === 'claim') {
        await onClaimAdmin(clean);
      } else {
        await onLoginAdmin(clean);
      }
      setAdminPassword('');
      setShowPassword(false);
    } catch (err) {
      setAdminAuthError(err instanceof Error ? err.message : 'No se pudo validar la contraseña.');
    } finally {
      setAdminSubmitting(false);
    }
  };

  const handleHostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHostError(null);
    setSubmitting(true);
    try {
      await onUpdateConfig({ honoreeName, partyTitle, welcomeNote });
      setHostSaved(true);
      setTimeout(() => setHostSaved(false), 2200);
    } catch (err) {
      setHostError(err instanceof Error ? err.message : 'No se pudieron guardar los cambios.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportBackup = async () => {
    setHostError(null);
    try {
      await onExportBackup();
    } catch (err) {
      setHostError(err instanceof Error ? err.message : 'No se pudo descargar el respaldo.');
    }
  };

  const handleResetConfirm = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setHostError(null);
    try {
      await onResetParty();
      setConfirmReset(false);
    } catch (err) {
      setHostError(err instanceof Error ? err.message : 'No se pudo reiniciar la fiesta.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/60 dark:bg-black/75 sm:items-center sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="relative w-full max-w-xl rounded-t-3xl sm:rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xl sm:p-8 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-zinc-800 pb-4">
          <div>
            <h2
              id="qr-modal-title"
              className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 sm:text-2xl"
            >
              {tab === 'qr'
                ? 'Código QR de la Fiesta'
                : tab === 'host'
                  ? 'Panel de Anfitrión'
                  : currentGuest
                    ? 'Tu Perfil en la Fiesta'
                    : 'Únete desde tu Celular'}
            </h2>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 sm:text-sm">
              Sala {config.roomCode} · Sincronización en vivo
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-rose-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Segmented Tab Bar */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-stone-100 dark:bg-zinc-800 p-1">
          <button
            type="button"
            onClick={() => setTab('join')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm ${
              tab === 'join'
                ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            <span>Mi Perfil</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('qr')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm ${
              tab === 'qr'
                ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <QrCode className="h-4 w-4" />
            <span>Mostrar QR</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('host')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm ${
              tab === 'host'
                ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            {adminStatus.isAdmin ? (
              <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            ) : (
              <Settings className="h-4 w-4" />
            )}
            <span>Anfitrión</span>
          </button>
        </div>

        {tab === 'join' && (
          <form onSubmit={handleGuestSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="guest-name"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Tu nombre o apodo
              </label>
              <input
                id="guest-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Santi M, Noe G, Fulano T..."
                maxLength={28}
                className="mt-1.5 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-3 text-base text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-rose-600 focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Elige un género
              </span>
              <div
                role="radiogroup"
                aria-label="Elige un género"
                className="mt-1.5 grid grid-cols-2 gap-2.5"
              >
                {GENDER_OPTIONS.map((opt) => {
                  const selected = gender === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setGender(opt.key)}
                      className={`flex min-h-[46px] items-center justify-center rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
                        selected
                          ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
                          : 'border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-500'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                Competirás en tiempo real contra otros invitados de tu mismo género en el Quiz de 10s.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  Color de tu ficha
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {AVATAR_OPTIONS.find((o) => o.key === avatarColor)?.label}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-6 gap-2.5 sm:flex sm:flex-wrap">
                {AVATAR_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setAvatarColor(opt.key)}
                    aria-label={opt.label}
                    aria-pressed={avatarColor === opt.key}
                    className={`flex h-11 w-11 items-center justify-center rounded-full ${opt.bg} text-white transition-transform ${
                      avatarColor === opt.key
                        ? 'ring-2 ring-zinc-900 dark:ring-white ring-offset-2 dark:ring-offset-zinc-900 scale-105'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    {avatarColor === opt.key && <Check className="h-5 w-5" />}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="guest-fact"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Dato curioso para romper el hielo (opcional)
              </label>
              <input
                id="guest-fact"
                type="text"
                value={funFact}
                onChange={(e) => setFunFact(e.target.value)}
                placeholder="Ej. Amo el café helado o sé hacer magia"
                maxLength={90}
                className="mt-1.5 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-3 text-base text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-rose-600 focus:outline-none"
              />
            </div>

            {/* Optional Theme Appearance Selector */}
            <div className="border-t border-stone-200 dark:border-zinc-800 pt-4">
              <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Apariencia (Modo Día / Noche)
              </span>
              <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-stone-100 dark:bg-zinc-800 p-1">
                {(
                  [
                    { key: 'system', label: 'Sistema', Icon: Monitor },
                    { key: 'light', label: 'Claro', Icon: Sun },
                    { key: 'dark', label: 'Noche', Icon: Moon },
                  ] as const
                ).map(({ key, label, Icon }) => {
                  const active = themePreference === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onChangeTheme(key)}
                      className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-sm'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-400">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] w-full rounded-xl bg-rose-600 px-5 py-3.5 text-base font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
            >
              {submitting
                ? 'Guardando...'
                : currentGuest
                  ? 'Actualizar mi Perfil'
                  : 'Entrar a la Fiesta'}
            </button>
          </form>
        )}

        {tab === 'qr' && (
          <div className="mt-5 flex flex-col items-center text-center">
            <div className="rounded-2xl border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-white p-4">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`Código QR para unirse al cumpleaños de ${config.honoreeName}`}
                  className="h-52 w-52 rounded-lg bg-white p-2 sm:h-56 sm:w-56"
                />
              ) : (
                <div className="flex h-52 w-52 items-center justify-center text-sm text-zinc-500">
                  Generando código QR...
                </div>
              )}
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Comparte este QR o el enlace directo. Al escanear con la cámara de su celular entrarán directo a jugar, subir fotos y dejar mensajes para {config.honoreeName}.
            </p>
            <div className="mt-4 flex w-full items-center gap-2 rounded-xl border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 px-3 py-2">
              <span className="flex-1 truncate font-mono text-xs text-zinc-700 dark:text-zinc-300">
                {joinUrl}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:hover:bg-rose-700 whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copiado' : 'Copiar'}</span>
              </button>
            </div>
          </div>
        )}

        {tab === 'host' && (
          <div className="mt-5 space-y-6">
            {!adminStatus.isAdmin ? (
              <form
                onSubmit={handleAdminAuthSubmit}
                className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-5 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 dark:bg-rose-600 text-white">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                      {adminStatus.mode === 'claim'
                        ? 'Configurar Contraseña de Administrador'
                        : 'Acceso Exclusivo de Administrador'}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-sm">
                      {adminStatus.mode === 'claim'
                        ? 'Solo 1 persona podrá agregar, editar o eliminar preguntas, retos, misiones o reiniciar la fiesta. Define aquí tu clave por única vez (mínimo 6 caracteres).'
                        : 'Ingresa la contraseña de administrador para gestionar los juegos, editar los bancos de preguntas y configurar la fiesta.'}
                    </p>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-password-input"
                    className="block text-xs font-medium text-zinc-800 dark:text-zinc-200"
                  >
                    Contraseña de administrador
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="admin-password-input"
                      type={showPassword ? 'text' : 'password'}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder={
                        adminStatus.mode === 'claim'
                          ? 'Elige una contraseña segura...'
                          : 'Ingresa tu contraseña...'
                      }
                      autoComplete="current-password"
                      className="w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 py-3 pl-4 pr-12 text-base text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-rose-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {adminAuthError && (
                  <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-400">
                    {adminAuthError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={adminSubmitting}
                  className="min-h-[48px] w-full rounded-xl bg-zinc-900 dark:bg-rose-600 px-5 py-3 text-sm font-semibold text-white hover:bg-zinc-800 dark:hover:bg-rose-700 disabled:opacity-60"
                >
                  {adminSubmitting
                    ? 'Verificando...'
                    : adminStatus.mode === 'claim'
                      ? 'Guardar Contraseña y Entrar'
                      : 'Desbloquear Panel Admin'}
                </button>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300 sm:text-sm">
                    <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                    <span>Sesión de Administrador activa</span>
                  </div>
                  <button
                    type="button"
                    onClick={onLogoutAdmin}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Cerrar Sesión</span>
                  </button>
                </div>

                <form onSubmit={handleHostSubmit} className="space-y-4">
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Personaliza el nombre y mensaje que verán los invitados al entrar desde su celular. Además, ya puedes editar los bancos de Quiz, Animales, Duelo y Misiones.
                  </p>
                  <div>
                    <label
                      htmlFor="host-honoree"
                      className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
                    >
                      Nombre de la cumpleañera
                    </label>
                    <input
                      id="host-honoree"
                      type="text"
                      value={honoreeName}
                      onChange={(e) => setHonoreeName(e.target.value)}
                      maxLength={32}
                      className="mt-1.5 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-2.5 text-base text-zinc-900 dark:text-zinc-100 focus:border-rose-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="host-title"
                      className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
                    >
                      Título de la celebración
                    </label>
                    <input
                      id="host-title"
                      type="text"
                      value={partyTitle}
                      onChange={(e) => setPartyTitle(e.target.value)}
                      maxLength={60}
                      className="mt-1.5 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-2.5 text-base text-zinc-900 dark:text-zinc-100 focus:border-rose-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="host-note"
                      className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
                    >
                      Mensaje de bienvenida
                    </label>
                    <textarea
                      id="host-note"
                      rows={3}
                      value={welcomeNote}
                      onChange={(e) => setWelcomeNote(e.target.value)}
                      maxLength={220}
                      className="mt-1.5 w-full rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-2.5 text-base text-zinc-900 dark:text-zinc-100 focus:border-rose-600 focus:outline-none"
                    />
                  </div>
                  {hostError && (
                    <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-400">
                      {hostError}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {hostSaved ? (
                      <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                        Cambios guardados
                      </span>
                    ) : (
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        Se guarda en el servidor
                      </span>
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[44px] rounded-xl bg-zinc-900 dark:bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 dark:hover:bg-rose-700 whitespace-nowrap"
                    >
                      Guardar Cambios
                    </button>
                  </div>
                </form>

                <div className="border-t border-stone-200 dark:border-zinc-800 pt-5 space-y-3">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Datos y Respaldo de la Fiesta
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Descarga un respaldo con todas las fotos, mensajes y puntajes, o reinicia invitados, fotos y deseos a cero conservando tus preguntas y retos personalizados.
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={handleExportBackup}
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
                    >
                      <Download className="h-4 w-4" />
                      <span>Descargar Respaldo</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetConfirm}
                      className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap ${
                        confirmReset
                          ? 'bg-rose-600 text-white hover:bg-rose-700'
                          : 'border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70'
                      }`}
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>{confirmReset ? 'Confirmar Reinicio a 0' : 'Reiniciar Fiesta a 0'}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
