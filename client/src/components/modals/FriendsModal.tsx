import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Gamepad2,
  MessageSquare,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

type FriendsTab = 'friends' | 'recent' | 'requests';

function formatRelativeTime(ts: number): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return 'baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  return `${Math.floor(diffHr / 24)} hr lalu`;
}

export const FriendsModal: React.FC = () => {
  const activeModal = useGameStore((s) => s.activeModal);
  const closeModals = useGameStore((s) => s.closeModals);
  const socialState = useGameStore((s) => s.socialState);
  const onlineView = useGameStore((s) => s.onlineView);
  const mode = useGameStore((s) => s.mode);
  const activeDmFriendId = useGameStore((s) => s.activeDmFriendId);
  const setActiveDmFriend = useGameStore((s) => s.setActiveDmFriend);
  const sendFriendRequest = useGameStore((s) => s.sendFriendRequest);
  const respondFriendRequest = useGameStore((s) => s.respondFriendRequest);
  const removeFriend = useGameStore((s) => s.removeFriend);
  const sendDirectMessage = useGameStore((s) => s.sendDirectMessage);
  const inviteFriendToMabar = useGameStore((s) => s.inviteFriendToMabar);
  const acceptMabarInvite = useGameStore((s) => s.acceptMabarInvite);

  const [tab, setTab] = useState<FriendsTab>('friends');
  const [dmText, setDmText] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const friends = socialState?.friends ?? [];
  const incomingRequests = socialState?.incomingRequests ?? [];
  const outgoingRequests = socialState?.outgoingRequests ?? [];
  const recentPlayers = socialState?.recentPlayers ?? [];
  const messagesByPeer = socialState?.messagesByPeer ?? {};

  const friendIds = useMemo(() => new Set(friends.map((f) => f.id)), [friends]);
  const incomingIds = useMemo(
    () => new Set(incomingRequests.map((r) => r.id)),
    [incomingRequests]
  );
  const outgoingIds = useMemo(
    () => new Set(outgoingRequests.map((r) => r.id)),
    [outgoingRequests]
  );

  const activeFriend = useMemo(
    () => friends.find((f) => f.id === activeDmFriendId) ?? null,
    [friends, activeDmFriendId]
  );
  const activeMessages = activeFriend ? (messagesByPeer[activeFriend.id] ?? []) : [];

  useEffect(() => {
    if (activeModal === 'friends' && activeFriend) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeModal, activeFriend, activeMessages.length]);

  if (activeModal !== 'friends') return null;

  const currentRoomCode = mode === 'online' ? onlineView?.roomCode ?? null : null;

  const handleSendDm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFriend || !dmText.trim()) return;
    sendDirectMessage(activeFriend.id, dmText, null);
    setDmText('');
  };

  return (
    <div
      onClick={closeModals}
      className="fixed inset-0 z-[75] bg-black/82 flex items-center justify-center p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 border border-amber-400/45 rounded-2xl max-w-lg w-full max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950 border-b border-white/10">
          <div className="flex items-center gap-2">
            {activeFriend ? (
              <button
                type="button"
                onClick={() => setActiveDmFriend(null)}
                className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
                title="Kembali ke Daftar Teman"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <Users className="w-4 h-4 text-amber-300" />
            )}
            <h2 className="font-display text-sm sm:text-base font-bold text-amber-300 truncate">
              {activeFriend
                ? `${activeFriend.avatarId} ${activeFriend.name}`
                : 'Teman & Ajak Mabar'}
            </h2>
            {activeFriend && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  activeFriend.isOnline
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {activeFriend.isOnline
                  ? activeFriend.roomCode
                    ? `Di Room ${activeFriend.roomCode}`
                    : 'Online'
                  : 'Offline'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={closeModals}
            className="text-slate-400 hover:text-white text-lg font-bold px-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {activeFriend ? (
          /* ======================== PANEL DM & AJAK MABAR ======================== */
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-3 py-2 bg-emerald-950/45 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="text-[11px] text-emerald-100/90">
                {currentRoomCode
                  ? `Undang ${activeFriend.name} langsung masuk ke Room ${currentRoomCode}:`
                  : `Buat room baru & kirim link undangan otomatis ke ${activeFriend.name}:`}
              </div>
              <button
                type="button"
                onClick={() => inviteFriendToMabar(activeFriend.id, activeFriend.name)}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shrink-0 shadow active:scale-95"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>
                  {currentRoomCode ? `Ajak ke ${currentRoomCode}` : 'Buat Room & Ajak'}
                </span>
              </button>
            </div>

            <div className="flex-1 min-h-[180px] max-h-[46dvh] overflow-y-auto p-3 space-y-2 text-xs">
              {activeMessages.length === 0 ? (
                <div className="text-center text-slate-400 py-8 text-xs">
                  Belum ada pesan dengan {activeFriend.name}. Sapa atau ajak mabar sekarang!
                </div>
              ) : (
                activeMessages.map((m) => {
                  const isMine = m.fromId === socialState?.myId;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={[
                          'max-w-[85%] rounded-2xl px-3 py-2 border space-y-1.5',
                          isMine
                            ? 'bg-emerald-900/70 border-emerald-400/45 text-emerald-50'
                            : 'bg-slate-800/90 border-white/15 text-slate-100',
                        ].join(' ')}
                      >
                        <div className="break-words leading-snug">{m.text}</div>
                        {m.inviteRoomCode && (
                          <button
                            type="button"
                            onClick={() => acceptMabarInvite(m.inviteRoomCode!)}
                            className="w-full px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-[11px] flex items-center justify-center gap-1.5 active:scale-95"
                          >
                            <Gamepad2 className="w-3.5 h-3.5" />
                            <span>Gabung Room {m.inviteRoomCode}</span>
                          </button>
                        )}
                      </div>
                      <span className="text-[9px] text-slate-500 mt-0.5 px-1">
                        {formatRelativeTime(m.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={handleSendDm}
              className="p-2.5 bg-slate-950 border-t border-white/10 flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={180}
                value={dmText}
                onChange={(e) => setDmText(e.target.value)}
                placeholder={`Tulis pesan untuk ${activeFriend.name}...`}
                className="flex-1 min-w-0 bg-slate-900 border border-white/15 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white outline-none select-text"
              />
              <button
                type="submit"
                disabled={!dmText.trim()}
                className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 font-extrabold text-xs flex items-center gap-1 shrink-0 active:scale-95"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Kirim</span>
              </button>
            </form>
          </div>
        ) : (
          /* ======================== TAB TEMAN / PERNAH MAIN / PERMINTAAN ======================== */
          <>
            <div className="grid grid-cols-3 bg-slate-950/70 border-b border-white/10 p-1.5 gap-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setTab('friends')}
                className={[
                  'py-1.5 rounded-xl transition',
                  tab === 'friends'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:bg-white/5',
                ].join(' ')}
              >
                Teman ({friends.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('recent')}
                className={[
                  'py-1.5 rounded-xl transition',
                  tab === 'recent'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:bg-white/5',
                ].join(' ')}
              >
                Pernah Main ({recentPlayers.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('requests')}
                className={[
                  'py-1.5 rounded-xl transition relative',
                  tab === 'requests'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:bg-white/5',
                ].join(' ')}
              >
                Permintaan ({incomingRequests.length})
                {incomingRequests.length > 0 && tab !== 'requests' && (
                  <span className="ml-1 inline-block w-2 h-2 rounded-full bg-rose-500" />
                )}
              </button>
            </div>

            <div className="p-3 overflow-y-auto space-y-2 flex-1 min-h-[220px] max-h-[60dvh]">
              {tab === 'friends' && (
                <>
                  {friends.length === 0 ? (
                    <div className="text-center text-xs text-slate-400 py-8 space-y-2">
                      <div>Belum ada teman terdaftar.</div>
                      <div className="text-[11px] text-slate-500">
                        Main mabar dulu atau buka tab <b>Pernah Main</b> untuk menambah teman yang
                        pernah bermain bersamamu!
                      </div>
                    </div>
                  ) : (
                    friends.map((f) => {
                      const msgs = messagesByPeer[f.id] ?? [];
                      const unread = msgs.filter(
                        (m) => m.toId === socialState?.myId && !m.read
                      ).length;
                      return (
                        <div
                          key={f.id}
                          className="bg-slate-800/80 border border-white/10 rounded-xl p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative w-9 h-9 rounded-full bg-slate-900 border border-white/15 flex items-center justify-center text-lg shrink-0">
                              {f.avatarId}
                              <span
                                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-slate-900 ${
                                  f.isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                                }`}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-white truncate">
                                {f.name}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {f.isOnline
                                  ? f.roomCode
                                    ? `Online • Di Room ${f.roomCode}`
                                    : 'Online • Siap Mabar'
                                  : `Offline • ${formatRelativeTime(f.lastSeenAt)}`}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => inviteFriendToMabar(f.id, f.name)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold flex items-center gap-1"
                              title="Ajak Mabar"
                            >
                              <Gamepad2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Ajak</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveDmFriend(f.id)}
                              className="relative px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/45 text-sky-200 text-[11px] font-bold flex items-center gap-1"
                              title="Kirim Pesan"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Pesan</span>
                              {unread > 0 && (
                                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-black">
                                  {unread}
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFriend(f.id)}
                              className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-500/30"
                              title="Hapus Teman"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </>
              )}

              {tab === 'recent' && (
                <>
                  {recentPlayers.length === 0 ? (
                    <div className="text-center text-xs text-slate-400 py-8">
                      Belum ada riwayat pemain manusia yang pernah main barengmu di server ini.
                    </div>
                  ) : (
                    recentPlayers.map((rp) => {
                      const isFriend = friendIds.has(rp.id);
                      const isInReq = incomingIds.has(rp.id);
                      const isOutReq = outgoingIds.has(rp.id);
                      return (
                        <div
                          key={rp.id}
                          className="bg-slate-800/80 border border-white/10 rounded-xl p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative w-9 h-9 rounded-full bg-slate-900 border border-white/15 flex items-center justify-center text-lg shrink-0">
                              {rp.avatarId}
                              {rp.isOnline && (
                                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-slate-900" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-white truncate">
                                {rp.name}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                Terakhir mabar: {formatRelativeTime(rp.lastPlayedAt)}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0">
                            {isFriend ? (
                              <button
                                type="button"
                                onClick={() => setActiveDmFriend(rp.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold flex items-center gap-1"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>Teman</span>
                              </button>
                            ) : isInReq ? (
                              <button
                                type="button"
                                onClick={() => respondFriendRequest(rp.id, true)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-extrabold"
                              >
                                Terima
                              </button>
                            ) : isOutReq ? (
                              <span className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-slate-400 text-[11px] font-bold">
                                Terkirim
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => sendFriendRequest(rp.id, rp.name)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold flex items-center gap-1"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                <span>+ Teman</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </>
              )}

              {tab === 'requests' && (
                <>
                  {incomingRequests.length === 0 && outgoingRequests.length === 0 ? (
                    <div className="text-center text-xs text-slate-400 py-8">
                      Tidak ada permintaan berteman saat ini.
                    </div>
                  ) : (
                    <>
                      {incomingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="bg-emerald-950/40 border border-emerald-400/35 rounded-xl p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xl">{req.avatarId}</span>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-white truncate">
                                {req.name}
                              </div>
                              <div className="text-[10px] text-emerald-200">
                                Mengirim permintaan berteman
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => respondFriendRequest(req.id, true)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" />
                              <span>Terima</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => respondFriendRequest(req.id, false)}
                              className="px-2 py-1 rounded-lg bg-rose-900/70 hover:bg-rose-800 text-rose-200 text-[11px] font-bold"
                            >
                              Tolak
                            </button>
                          </div>
                        </div>
                      ))}
                      {outgoingRequests.map((out) => (
                        <div
                          key={out.id}
                          className="bg-slate-800/60 border border-white/10 rounded-xl p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xl">{out.avatarId}</span>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-white truncate">
                                {out.name}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                Menunggu persetujuan teman...
                              </div>
                            </div>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-bold">
                            Pending
                          </span>
                        </div>
                      ))}
                    </>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
