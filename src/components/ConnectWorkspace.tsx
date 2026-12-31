import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Search,
  Send,
  Users,
} from 'lucide-react';
import { apiRequest, getAuthToken } from '../lib/api';
import type { Language, UserProfile } from '../types/hassan';

interface ConnectWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onRequireAuth: () => void;
}

interface DirectoryUser {
  id: string;
  name: string;
  email: string;
  online: boolean;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

interface DirectMessage {
  id: string;
  senderId: string;
  recipientId: string;
  content: string;
  createdAt: string;
  readAt: string | null;
}

interface IncomingCallState {
  fromUserId: string;
  fromUserName: string;
  fromUserEmail: string;
  offer: RTCSessionDescriptionInit;
}

type CallStatus = 'idle' | 'calling' | 'ringing' | 'active';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }],
};

export const ConnectWorkspace: React.FC<ConnectWorkspaceProps> = ({ language, user, onRequireAuth }) => {
  const isUr = language === 'ur';

  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selectedPeer, setSelectedPeer] = useState<DirectoryUser | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [callStatus, setCallStatus] = useState<CallStatus>('idle');
  const [callPeer, setCallPeer] = useState<{ id: string; name: string } | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallState | null>(null);
  const [muted, setMuted] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [callNote, setCallNote] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const selectedPeerIdRef = useRef<string | null>(null);
  const callPeerIdRef = useRef<string | null>(null);
  const callTimerRef = useRef<number | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);

  useEffect(() => {
    selectedPeerIdRef.current = selectedPeer?.id || null;
  }, [selectedPeer]);

  useEffect(() => {
    callPeerIdRef.current = callPeer?.id || null;
  }, [callPeer]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const stopCallTimer = () => {
    if (callTimerRef.current !== null) {
      window.clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
  };

  const cleanupCall = useCallback(() => {
    stopCallTimer();
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // Ignore close error
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    pendingIceRef.current = [];
    setCallStatus('idle');
    setCallPeer(null);
    setIncomingCall(null);
    setMuted(false);
    setCallSeconds(0);
  }, []);

  const loadDirectory = useCallback(
    async (q = '') => {
      if (!user) return;
      setLoadingUsers(true);
      try {
        const res = await apiRequest<{ users: DirectoryUser[] }>(
          `/api/social/users${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`
        );
        setUsers(res.users);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load people list.');
      } finally {
        setLoadingUsers(false);
      }
    },
    [user]
  );

  useEffect(() => {
    if (user) {
      void loadDirectory(searchQuery);
    }
  }, [user, searchQuery, loadDirectory]);

  const openConversation = async (peer: DirectoryUser) => {
    setError(null);
    setSelectedPeer(peer);
    setLoadingMessages(true);
    try {
      const res = await apiRequest<{ peer: DirectoryUser; messages: DirectMessage[] }>(
        `/api/social/messages/${encodeURIComponent(peer.id)}`
      );
      setMessages(res.messages);
      setUsers((prev) =>
        prev.map((u) => (u.id === peer.id ? { ...u, unreadCount: 0, online: res.peer.online } : u))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load conversation.');
    } finally {
      setLoadingMessages(false);
    }
  };

  const sendSignal = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const createPeerConnection = useCallback(
    (peerId: string) => {
      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendSignal({ type: 'call:ice', toUserId: peerId, candidate: ev.candidate.toJSON() });
        }
      };

      pc.ontrack = (ev) => {
        const [stream] = ev.streams;
        if (remoteAudioRef.current && stream) {
          remoteAudioRef.current.srcObject = stream;
          remoteAudioRef.current.play().catch(() => {});
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setCallStatus('active');
          setCallNote(null);
          stopCallTimer();
          setCallSeconds(0);
          callTimerRef.current = window.setInterval(() => setCallSeconds((s) => s + 1), 1000);
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected' || pc.connectionState === 'closed') {
          cleanupCall();
        }
      };

      return pc;
    },
    [cleanupCall, sendSignal]
  );

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    const queue = [...pendingIceRef.current];
    pendingIceRef.current = [];
    for (const c of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // Ignore stale ICE
      }
    }
  }, []);

  // Real-time WebSocket connection for presence, live DMs, and WebRTC signaling
  useEffect(() => {
    unmountedRef.current = false;
    if (!user) return;

    const connect = () => {
      const token = getAuthToken();
      if (!token || unmountedRef.current) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/connect?token=${encodeURIComponent(token)}`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!unmountedRef.current) setWsConnected(true);
      };

      ws.onmessage = async (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');

        if (type === 'connect:ready' && Array.isArray(msg.onlineUserIds)) {
          const onlineSet = new Set(msg.onlineUserIds.map(String));
          setUsers((prev) => prev.map((u) => ({ ...u, online: onlineSet.has(u.id) })));
          setSelectedPeer((prev) => (prev ? { ...prev, online: onlineSet.has(prev.id) } : prev));
          return;
        }

        if (type === 'presence:update') {
          const uid = String(msg.userId || '');
          const online = Boolean(msg.online);
          setUsers((prev) => prev.map((u) => (u.id === uid ? { ...u, online } : u)));
          setSelectedPeer((prev) => (prev && prev.id === uid ? { ...prev, online } : prev));
          return;
        }

        if (type === 'dm:new' && msg.message && typeof msg.message === 'object') {
          const dm = msg.message as DirectMessage;
          const activeId = selectedPeerIdRef.current;
          const belongsToActive =
            activeId &&
            ((dm.senderId === user.id && dm.recipientId === activeId) ||
              (dm.senderId === activeId && dm.recipientId === user.id));
          if (belongsToActive) {
            setMessages((prev) => (prev.some((m) => m.id === dm.id) ? prev : [...prev, dm]));
          }
          const otherId = dm.senderId === user.id ? dm.recipientId : dm.senderId;
          setUsers((prev) => {
            const exists = prev.some((u) => u.id === otherId);
            if (!exists && msg.fromUser && typeof msg.fromUser === 'object') {
              const fu = msg.fromUser as { id: string; name: string; email: string };
              return [
                {
                  id: fu.id,
                  name: fu.name,
                  email: fu.email,
                  online: true,
                  lastMessage: dm.content,
                  lastMessageAt: dm.createdAt,
                  unreadCount: dm.senderId === activeId ? 0 : 1,
                },
                ...prev,
              ];
            }
            return prev.map((u) =>
              u.id === otherId
                ? {
                    ...u,
                    lastMessage: dm.content,
                    lastMessageAt: dm.createdAt,
                    unreadCount:
                      dm.senderId === user.id || dm.senderId === activeId ? 0 : u.unreadCount + 1,
                  }
                : u
            );
          });
          return;
        }

        if (type === 'call:offer' && msg.offer) {
          const fromUserId = String(msg.fromUserId || '');
          const fromUserName = String(msg.fromUserName || 'User');
          const fromUserEmail = String(msg.fromUserEmail || '');
          if (pcRef.current || callPeerIdRef.current) {
            sendSignal({ type: 'call:busy', toUserId: fromUserId });
            return;
          }
          pendingIceRef.current = [];
          setIncomingCall({
            fromUserId,
            fromUserName,
            fromUserEmail,
            offer: msg.offer as RTCSessionDescriptionInit,
          });
          setCallStatus('ringing');
          setCallPeer({ id: fromUserId, name: fromUserName });
          return;
        }

        if (type === 'call:answer' && msg.answer && pcRef.current) {
          try {
            await pcRef.current.setRemoteDescription(
              new RTCSessionDescription(msg.answer as RTCSessionDescriptionInit)
            );
            await flushPendingIce(pcRef.current);
          } catch {
            cleanupCall();
          }
          return;
        }

        if (type === 'call:ice' && msg.candidate) {
          const cand = msg.candidate as RTCIceCandidateInit;
          if (pcRef.current && pcRef.current.remoteDescription) {
            try {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(cand));
            } catch {
              // Ignore stale ICE
            }
          } else {
            pendingIceRef.current.push(cand);
          }
          return;
        }

        if (type === 'call:offline') {
          setCallNote(isUr ? 'یہ صارف اس وقت آن لائن نہیں ہے۔' : 'This user is currently offline.');
          cleanupCall();
          return;
        }

        if (type === 'call:busy') {
          setCallNote(isUr ? 'صارف کسی اور کال پر مصروف ہے۔' : 'User is busy on another call.');
          cleanupCall();
          return;
        }

        if (type === 'call:decline') {
          setCallNote(isUr ? 'کال مسترد کر دی گئی۔' : 'Call was declined.');
          cleanupCall();
          return;
        }

        if (type === 'call:end') {
          cleanupCall();
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!unmountedRef.current) {
          reconnectTimerRef.current = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();
    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
      cleanupCall();
    };
  }, [user, cleanupCall, flushPendingIce, isUr, sendSignal]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!selectedPeer || !content || sending) return;
    setSending(true);
    setError(null);
    setDraft('');
    try {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'dm:send', recipientId: selectedPeer.id, content }));
      } else {
        const res = await apiRequest<{ message: DirectMessage }>('/api/social/messages', {
          method: 'POST',
          body: JSON.stringify({ recipientId: selectedPeer.id, content }),
        });
        setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      }
    } catch (err) {
      setDraft(content);
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const getMicStream = async (): Promise<MediaStream> => {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      return await navigator.mediaDevices.getUserMedia({ audio: true });
    }
  };

  const startVoiceCallTo = async (peer: DirectoryUser) => {
    setError(null);
    setCallNote(null);
    if (!peer.online) {
      setCallNote(
        isUr
          ? `${peer.name} ابھی آف لائن ہیں۔ آن لائن آنے پر کال کریں یا ابھی میسج بھیجیں۔`
          : `${peer.name} is offline right now. Send a message or call when they are online.`
      );
      return;
    }
    try {
      const stream = await getMicStream();
      localStreamRef.current = stream;
      setCallPeer({ id: peer.id, name: peer.name });
      setCallStatus('calling');
      const pc = createPeerConnection(peer.id);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendSignal({ type: 'call:offer', toUserId: peer.id, offer });
    } catch {
      setError(
        isUr
          ? 'مائیکروفون کی اجازت نہ مل سکی۔ براؤزر سیٹنگ میں مائیک آن کریں۔'
          : 'Microphone permission denied. Please allow microphone access to make calls.'
      );
      cleanupCall();
    }
  };

  const acceptIncomingCall = async () => {
    if (!incomingCall) return;
    setError(null);
    setCallNote(null);
    try {
      const stream = await getMicStream();
      localStreamRef.current = stream;
      const pc = createPeerConnection(incomingCall.fromUserId);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      await pc.setRemoteDescription(new RTCSessionDescription(incomingCall.offer));
      await flushPendingIce(pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendSignal({ type: 'call:answer', toUserId: incomingCall.fromUserId, answer });
      setIncomingCall(null);
      setCallStatus('active');
      stopCallTimer();
      setCallSeconds(0);
      callTimerRef.current = window.setInterval(() => setCallSeconds((s) => s + 1), 1000);
    } catch {
      setError(isUr ? 'کال کنیکٹ نہ ہو سکی (مائیک کی اجازت چیک کریں)۔' : 'Could not accept call. Check microphone permissions.');
      sendSignal({ type: 'call:decline', toUserId: incomingCall.fromUserId });
      cleanupCall();
    }
  };

  const declineIncomingCall = () => {
    if (incomingCall) {
      sendSignal({ type: 'call:decline', toUserId: incomingCall.fromUserId });
    }
    cleanupCall();
  };

  const endActiveCall = () => {
    if (callPeerIdRef.current) {
      sendSignal({ type: 'call:end', toUserId: callPeerIdRef.current });
    }
    cleanupCall();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (!user) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] p-10 text-center space-y-4">
        <Users className="w-10 h-10 text-indigo-500 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          {isUr ? 'ایک دوسرے سے بات، میسج اور کال' : 'People, Direct Chat & Voice Calls'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          {isUr
            ? 'دوسرے صارفین کو میسج کرنے اور آپس میں براہِ راست وائس کال پر بات کرنے کے لیے لاگ ان یا اکاؤنٹ بنائیں۔'
            : 'Sign in to message other registered users in real time and place free peer-to-peer voice calls.'}
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium cursor-pointer"
        >
          {isUr ? 'لاگ ان / اکاؤنٹ بنائیں' : 'Sign In / Create Account'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Top Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {isUr ? 'میسج اور کال — ایک دوسرے سے بات کریں' : 'People, Messaging & Voice Calls'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isUr
              ? 'رجسٹرڈ صارفین کے ساتھ مفت ریئل ٹائم میسجنگ اور لائیو وائس کال۔'
              : 'Free real-time direct messaging and browser-to-browser voice calls.'}
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {wsConnected ? (isUr ? 'لائیو کنکشن فعال' : 'Live connection ready') : isUr ? 'کنیکٹ ہو رہا ہے...' : 'Connecting...'}
        </div>
      </div>

      {/* Incoming / Active Call Strip */}
      {callStatus !== 'idle' && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/80 text-white p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <PhoneIncoming className="w-5 h-5 text-emerald-400" />
            <div>
              <div className="text-sm font-semibold">
                {callStatus === 'ringing'
                  ? isUr
                    ? `${callPeer?.name} کی کال آ رہی ہے...`
                    : `Incoming call from ${callPeer?.name}...`
                  : callStatus === 'calling'
                    ? isUr
                      ? `${callPeer?.name} کو کال ملا رہے ہیں...`
                      : `Calling ${callPeer?.name}...`
                    : isUr
                      ? `${callPeer?.name} کے ساتھ کال جاری · ${formatTimer(callSeconds)}`
                      : `In call with ${callPeer?.name} · ${formatTimer(callSeconds)}`}
              </div>
              <div className="text-xs text-emerald-200/80">
                {muted ? (isUr ? 'آپ کا مائیک میوٹ ہے' : 'Your microphone is muted') : isUr ? 'آواز براہِ راست جا رہی ہے' : 'Live peer-to-peer audio'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {callStatus === 'ringing' ? (
              <>
                <button
                  type="button"
                  onClick={() => void acceptIncomingCall()}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                  <span>{isUr ? 'اٹھائیں' : 'Accept'}</span>
                </button>
                <button
                  type="button"
                  onClick={declineIncomingCall}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>{isUr ? 'کاٹیں' : 'Decline'}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleMute}
                  className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {muted ? <MicOff className="w-4 h-4 text-rose-300" /> : <Mic className="w-4 h-4" />}
                  <span>{muted ? (isUr ? 'ان میوٹ' : 'Unmute') : isUr ? 'میوٹ' : 'Mute'}</span>
                </button>
                <button
                  type="button"
                  onClick={endActiveCall}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>{isUr ? 'کال بند کریں' : 'End Call'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {(error || callNote) && (
        <div className="px-4 py-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs">
          {error || callNote}
        </div>
      )}

      {/* Split Directory + Chat View */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4 min-h-[540px]">
        {/* Users Directory */}
        <aside className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isUr ? 'نام یا ای میل تلاش کریں...' : 'Search name or email...'}
                className="w-full ps-8 pe-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {loadingUsers ? (
              <div className="p-6 text-center text-xs text-slate-400 inline-flex items-center justify-center gap-2 w-full">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isUr ? 'تلاش...' : 'Loading...'}</span>
              </div>
            ) : users.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {isUr ? 'ابھی کوئی اور صارف نہیں ملا۔' : 'No other registered users found yet.'}
              </div>
            ) : (
              users.map((u) => {
                const isSelected = selectedPeer?.id === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => void openConversation(u)}
                    className={`w-full p-3 text-start transition-colors cursor-pointer flex items-center justify-between gap-2.5 ${
                      isSelected
                        ? 'bg-indigo-600/10 dark:bg-indigo-500/15'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {u.name}
                        </span>
                        <span className={`text-[10px] ${u.online ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-400'}`}>
                          {u.online ? (isUr ? 'آن لائن' : 'Online') : (isUr ? 'آف لائن' : 'Offline')}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {u.lastMessage || u.email}
                      </div>
                    </div>
                    {u.unreadCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-mono tabular-nums shrink-0">
                        {u.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Chat Thread */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] flex flex-col overflow-hidden">
          {!selectedPeer ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-400" />
              <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {isUr ? 'کسی صارف کو منتخب کریں' : 'Select someone to start chatting or calling'}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                {isUr
                  ? 'بائیں لسٹ سے نام چن کر براہِ راست میسج بھیجیں یا وائس کال کریں۔'
                  : 'Choose a user from the directory to exchange instant messages or start a live voice call.'}
              </p>
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {selectedPeer.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {selectedPeer.online ? (isUr ? 'آن لائن · کال کے لیے دستیاب' : 'Online · Ready for call') : selectedPeer.email}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={callStatus !== 'idle'}
                  onClick={() => void startVoiceCallTo(selectedPeer)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{isUr ? 'وائس کال کریں' : 'Voice Call'}</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[340px] max-h-[480px]">
                {loadingMessages ? (
                  <div className="text-center text-xs text-slate-400 py-8">
                    <Loader2 className="w-4 h-4 animate-spin inline me-1.5" />
                    {isUr ? 'میسجز لوڈ ہو رہے ہیں...' : 'Loading messages...'}
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center text-xs text-slate-400 py-10">
                    {isUr ? 'ابھی کوئی میسج نہیں — سلام لکھ کر آغاز کریں!' : 'No messages yet — say hello!'}
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === user.id;
                    return (
                      <div key={m.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[78%] rounded-xl px-3.5 py-2.5 text-sm ${
                            isMine
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>
                          <div className={`text-[10px] mt-1 tabular-nums ${isMine ? 'text-indigo-200' : 'text-slate-400'}`}>
                            {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={handleSendMessage} className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={isUr ? 'اپنا میسج لکھیں...' : 'Write a message...'}
                  className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span>{isUr ? 'بھیجیں' : 'Send'}</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
