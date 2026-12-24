import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CallSession } from '../types';
import { formatDuration } from '../utils/media';
import { UserAvatar } from './UserAvatar';
import { useI18n } from '../i18n';

export interface ActiveCallViewModel {
  session: CallSession;
  role: 'caller' | 'callee';
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micMuted: boolean;
  cameraOff: boolean;
  elapsedSec: number;
  minimized: boolean;
  error: string;
}

interface CallOverlayProps {
  incomingCall: CallSession | null;
  activeCall: ActiveCallViewModel | null;
  onAcceptIncoming: (call: CallSession) => Promise<void>;
  onDeclineIncoming: (call: CallSession) => Promise<void>;
  onEndActiveCall: () => Promise<void>;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleMinimize: () => void;
}

export function CallOverlay({
  incomingCall,
  activeCall,
  onAcceptIncoming,
  onDeclineIncoming,
  onEndActiveCall,
  onToggleMic,
  onToggleCamera,
  onToggleMinimize,
}: CallOverlayProps) {
  const { t } = useI18n();
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const hasRemoteVideo =
    activeCall?.session.kind === 'video' &&
    Boolean(activeCall.remoteStream?.getVideoTracks().some((t) => t.readyState === 'live'));

  useEffect(() => {
    if (localVideoRef.current && activeCall?.localStream) {
      localVideoRef.current.srcObject = activeCall.localStream;
    }
  }, [activeCall?.localStream, activeCall?.minimized, activeCall?.cameraOff]);

  useEffect(() => {
    if (!activeCall?.remoteStream) {
      setAutoplayBlocked(false);
      return;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = activeCall.remoteStream;
      void remoteVideoRef.current.play().catch(() => {});
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = activeCall.remoteStream;
      remoteAudioRef.current
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => setAutoplayBlocked(true));
    }
  }, [activeCall?.remoteStream, activeCall?.minimized, hasRemoteVideo]);

  const handleUnlockAudio = () => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => {});
    }
    if (remoteVideoRef.current) {
      void remoteVideoRef.current.play().catch(() => {});
    }
  };

  if (!incomingCall && !activeCall) return null;

  /* -------------------- Incoming Call Prompt -------------------- */
  if (incomingCall && !activeCall) {
    return (
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] right-4 z-50 w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] shadow-xl p-4 animate-modal-pop">
        <div className="flex items-center gap-3 mb-4">
          <UserAvatar
            name={incomingCall.callerName}
            src={incomingCall.callerPhotoURL}
            color={incomingCall.callerColor}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {incomingCall.kind === 'video' ? t('Входящий видеозвонок') : t('Входящий аудиозвонок')}
            </div>
            <div className="text-sm font-semibold text-neutral-950 dark:text-neutral-50 truncate">
              {incomingCall.callerName}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void onDeclineIncoming(incomingCall)}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 text-red-600 dark:text-red-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>{t('Отклонить')}</span>
          </button>
          <button
            type="button"
            onClick={() => void onAcceptIncoming(incomingCall)}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 text-xs font-medium cursor-pointer"
          >
            {incomingCall.kind === 'video' ? (
              <Video className="w-3.5 h-3.5" />
            ) : (
              <Phone className="w-3.5 h-3.5" />
            )}
            <span>{t('Ответить')}</span>
          </button>
        </div>
      </div>
    );
  }

  if (!activeCall) return null;

  const { session, role, micMuted, cameraOff, elapsedSec, minimized, error } = activeCall;
  const peerName = role === 'caller' ? session.calleeName : session.callerName;
  const peerPhoto = role === 'caller' ? session.calleePhotoURL : session.callerPhotoURL;
  const peerColor = role === 'caller' ? session.calleeColor : session.callerColor;

  const statusText = error
    ? error
    : session.status === 'ringing'
      ? role === 'caller'
        ? t('Вызов...')
        : t('Подключение...')
      : session.status === 'active'
        ? activeCall.remoteStream
          ? formatDuration(elapsedSec)
          : t('Соединение...')
        : t('Звонок завершён');

  /* -------------------- Minimized Floating Call Bar -------------------- */
  if (minimized) {
    return (
      <>
        <audio ref={remoteAudioRef} autoPlay playsInline className="sr-only" />
        <div className="fixed bottom-[max(5rem,calc(env(safe-area-inset-bottom)+4.5rem))] right-4 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] shadow-lg p-3 flex items-center gap-3 animate-modal-pop">
          <UserAvatar name={peerName} src={peerPhoto} color={peerColor} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-neutral-950 dark:text-neutral-100 truncate">
              {peerName}
            </div>
            <div className="text-[11px] font-mono-tabular text-neutral-500 dark:text-neutral-400 truncate">
              {statusText}
            </div>
          </div>

          {autoplayBlocked && (
            <button
              type="button"
              onClick={handleUnlockAudio}
              aria-label={t('Включить звук')}
              title={t('Включить звук')}
              className="w-8 h-8 rounded-lg bg-amber-500 text-white hover:bg-amber-600 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMic}
            aria-label={micMuted ? t('Включить микрофон') : t('Выключить микрофон')}
            className="w-8 h-8 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
          >
            {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onToggleMinimize}
            aria-label={t('Развернуть звонок')}
            className="w-8 h-8 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void onEndActiveCall()}
            aria-label={t('Завершить звонок')}
            className="w-8 h-8 rounded-lg bg-red-600 text-white hover:bg-red-700 flex items-center justify-center cursor-pointer shrink-0"
          >
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </>
    );
  }

  /* -------------------- Full Call Modal -------------------- */
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] bg-black/55">
      <audio ref={remoteAudioRef} autoPlay playsInline className="sr-only" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Звонок с {name}', { name: peerName })}
        className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] overflow-hidden shadow-2xl animate-modal-pop flex flex-col"
      >
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            {session.kind === 'video' ? t('Видеозвонок') : t('Аудиозвонок')}
          </div>
          <button
            type="button"
            onClick={onToggleMinimize}
            aria-label={t('Свернуть')}
            title={t('Свернуть')}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
        </div>

        <div className="relative flex-1 min-h-[280px] sm:min-h-[340px] flex flex-col items-center justify-center bg-neutral-50 dark:bg-[#0C0C0E] p-6">
          {hasRemoteVideo ? (
            <video
              ref={remoteVideoRef}
              autoPlay
              muted
              playsInline
              className="absolute inset-0 w-full h-full object-cover bg-black"
            />
          ) : (
            <div className="flex flex-col items-center text-center z-10">
              <div className={session.status === 'ringing' ? 'animate-pulse' : ''}>
                <UserAvatar name={peerName} src={peerPhoto} color={peerColor} size="xl" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-neutral-950 dark:text-neutral-50">
                {peerName}
              </h2>
              <p className="mt-1 text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400">
                {statusText}
              </p>
            </div>
          )}

          {hasRemoteVideo && (
            <div className="absolute top-3 left-3 z-10 px-3 py-1 rounded-lg bg-black/60 text-white text-xs font-medium font-mono-tabular">
              {peerName} · {statusText}
            </div>
          )}

          {session.kind === 'video' && activeCall.localStream && !cameraOff && (
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="absolute bottom-3 right-3 z-20 w-28 sm:w-36 aspect-video rounded-xl object-cover border border-white/25 bg-black -scale-x-100 shadow-lg"
            />
          )}
          {autoplayBlocked && (
            <button
              type="button"
              onClick={handleUnlockAudio}
              className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-medium shadow-lg hover:bg-amber-600 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{t('Включить звук')}</span>
            </button>
          )}
        </div>

        <div className="px-6 py-4 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={micMuted ? t('Включить микрофон') : t('Выключить микрофон')}
            title={micMuted ? t('Включить микрофон') : t('Выключить микрофон')}
            className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
              micMuted
                ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                : 'border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
            }`}
          >
            {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {session.kind === 'video' && (
            <button
              type="button"
              onClick={onToggleCamera}
              aria-label={cameraOff ? t('Включить камеру') : t('Выключить камеру')}
              title={cameraOff ? t('Включить камеру') : t('Выключить камеру')}
              className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                cameraOff
                  ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              {cameraOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => void onEndActiveCall()}
            aria-label={t('Завершить звонок')}
            title={t('Завершить звонок')}
            className="w-12 h-11 rounded-full bg-red-600 text-white hover:bg-red-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
