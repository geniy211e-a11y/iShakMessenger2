import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CallKind, CallSession, CallStatus, PublicUser } from '../types';
import { sanitizeStoredImageUrl } from '../utils/media';
import { createClientId } from './messengerService';
import { tr } from '../i18n';

function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  const turnUrls = import.meta.env.VITE_TURN_URLS as string | undefined;
  const turnUsername = import.meta.env.VITE_TURN_USERNAME as string | undefined;
  const turnCredential = import.meta.env.VITE_TURN_CREDENTIAL as string | undefined;
  if (turnUrls && turnUrls.trim()) {
    const urls = turnUrls
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      servers.push({
        urls,
        ...(turnUsername ? { username: turnUsername } : {}),
        ...(turnCredential ? { credential: turnCredential } : {}),
      });
    }
  }
  return servers;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: buildIceServers(),
  iceCandidatePoolSize: 4,
};

function normalizeHexColor(raw?: string | null): string {
  return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#27272A';
}

export function createCallPeerConnection(): RTCPeerConnection {
  return new RTCPeerConnection(ICE_SERVERS);
}

export function parseSafeSdp(raw: string): RTCSessionDescriptionInit | null {
  if (typeof raw !== 'string' || !raw || raw.length > 32768) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RTCSessionDescriptionInit>;
    if (
      parsed &&
      typeof parsed === 'object' &&
      (parsed.type === 'offer' || parsed.type === 'answer' || parsed.type === 'pranswer') &&
      typeof parsed.sdp === 'string' &&
      parsed.sdp.length > 0
    ) {
      return { type: parsed.type, sdp: parsed.sdp };
    }
  } catch {
    // malformed SDP JSON
  }
  return null;
}

export function parseSafeIceCandidate(raw: string): RTCIceCandidateInit | null {
  if (typeof raw !== 'string' || !raw || raw.length > 4096) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RTCIceCandidateInit>;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.candidate === 'string' &&
      parsed.candidate.length > 0
    ) {
      return {
        candidate: parsed.candidate,
        sdpMid: typeof parsed.sdpMid === 'string' || parsed.sdpMid === null ? parsed.sdpMid : undefined,
        sdpMLineIndex:
          typeof parsed.sdpMLineIndex === 'number' || parsed.sdpMLineIndex === null
            ? parsed.sdpMLineIndex
            : undefined,
        usernameFragment:
          typeof parsed.usernameFragment === 'string' || parsed.usernameFragment === null
            ? parsed.usernameFragment
            : undefined,
      };
    }
  } catch {
    // malformed ICE candidate JSON
  }
  return null;
}

export async function createCallSessionDoc(params: {
  chatId: string;
  caller: PublicUser;
  callee: PublicUser;
  kind: CallKind;
  offer: RTCSessionDescriptionInit;
}): Promise<string> {
  const callId = createClientId('call');
  const path = `calls/${callId}`;
  const offerJson = JSON.stringify({ type: params.offer.type, sdp: params.offer.sdp });
  if (offerJson.length > 32768) {
    throw new Error(tr('Параметры звонка превышают допустимый размер'));
  }
  try {
    await setDoc(doc(db, 'calls', callId), {
      id: callId,
      chatId: params.chatId,
      callerId: params.caller.uid,
      callerName: (params.caller.displayName || tr('Пользователь')).slice(0, 60),
      callerPhotoURL: sanitizeStoredImageUrl(params.caller.photoURL),
      callerColor: normalizeHexColor(params.caller.avatarColor),
      calleeId: params.callee.uid,
      calleeName: (params.callee.displayName || tr('Пользователь')).slice(0, 60),
      calleePhotoURL: sanitizeStoredImageUrl(params.callee.photoURL),
      calleeColor: normalizeHexColor(params.callee.avatarColor),
      participantIds: [params.caller.uid, params.callee.uid],
      kind: params.kind,
      status: 'ringing',
      offer: offerJson,
      answer: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    } satisfies CallSession);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  return callId;
}

export async function acceptCallSessionDoc(
  callId: string,
  answer: RTCSessionDescriptionInit,
): Promise<void> {
  const path = `calls/${callId}`;
  const answerJson = JSON.stringify({ type: answer.type, sdp: answer.sdp });
  if (answerJson.length > 32768) {
    throw new Error(tr('Параметры ответа превышают допустимый размер'));
  }
  try {
    await updateDoc(doc(db, 'calls', callId), {
      answer: answerJson,
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCallStatus(callId: string, status: CallStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Call doc might already be ended or deleted
  }
}

export async function deleteCallSessionDoc(callId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'calls', callId));
  } catch {
    // Ignore if already deleted or active
  }
}

export async function sendCallIceCandidate(
  callId: string,
  role: 'caller' | 'callee',
  senderId: string,
  candidate: RTCIceCandidate,
): Promise<void> {
  const subcol = role === 'caller' ? 'callerCandidates' : 'calleeCandidates';
  try {
    await addDoc(collection(db, 'calls', callId, subcol), {
      senderId,
      candidate: JSON.stringify(candidate.toJSON()),
    });
  } catch {
    // Ignore transient candidate failures when call is closing
  }
}

export function subscribeCallSession(
  callId: string,
  onChange: (session: CallSession | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'calls', callId),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange(snap.data() as CallSession);
    },
    () => {
      onChange(null);
    },
  );
}

export function subscribeCallCandidates(
  callId: string,
  remoteRole: 'caller' | 'callee',
  onCandidate: (candidate: RTCIceCandidateInit) => void,
): Unsubscribe {
  const subcol = remoteRole === 'caller' ? 'callerCandidates' : 'calleeCandidates';
  const seen = new Set<string>();
  return onSnapshot(
    collection(db, 'calls', callId, subcol),
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== 'added' || seen.has(change.doc.id)) return;
        seen.add(change.doc.id);
        const raw = change.doc.data().candidate;
        if (typeof raw === 'string') {
          const safeCandidate = parseSafeIceCandidate(raw);
          if (safeCandidate) {
            onCandidate(safeCandidate);
          }
        }
      });
    },
    () => {
      // Non-fatal ICE listener error
    },
  );
}

export function startRingtone(): () => void {
  let stopped = false;
  let timerId: number | null = null;
  let ctx: AudioContext | null = null;

  const playChime = () => {
    if (stopped) return;
    try {
      if (!ctx) {
        ctx = new AudioContext();
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const playTone = (freq: number, start: number, dur: number) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.06, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      };
      playTone(523.25, now, 0.22);
      playTone(659.25, now + 0.24, 0.28);
    } catch {
      // AudioContext blocked before gesture
    }
  };

  playChime();
  timerId = window.setInterval(playChime, 2400);

  return () => {
    stopped = true;
    if (timerId !== null) window.clearInterval(timerId);
    if (ctx) {
      void ctx.close().catch(() => {});
      ctx = null;
    }
  };
}
