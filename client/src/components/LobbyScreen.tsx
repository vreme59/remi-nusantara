import React, { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Headphones,
  HelpCircle,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  Play,
  Plus,
  Trash2,
  UserPlus,
  Users,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { DEFAULT_ROOM_SETTINGS, RoomSettings } from '@shared/types';
import { useGameStore } from '../store/gameStore';
import { AVATAR_OPTIONS, multiplayerClient } from '../utils/multiplayerClient';
import { RulesModal } from './modals/RulesModal';

export const LobbyScreen: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const profile = useGameStore((s) => s.profile);
  const socketConnected = useGameStore((s) => s.socketConnected);
  const onlineView = useGameStore((s) => s.onlineView);

  const updateProfile = useGameStore((s) => s.updateProfile);
  const createOnlineRoom = useGameStore((s) => s.createOnlineRoom);
  const joinOnlineRoom = useGameStore((s) => s.joinOnlineRoom);
  const enterOfflineMode = useGameStore((s) => s.enterOfflineMode);
  const exitToLobby = useGameStore((s) => s.exitToLobby);
  const openModal = useGameStore((s) => s.openModal);
  const showToast = useGameStore((s) => s.showToast);
  const micEnabled = useGameStore((s) => s.micEnabled);
  const speakerEnabled = useGameStore((s) => s.speakerEnabled);
  const toggleMic = useGameStore((s) => s.toggleMic);
  const toggleSpeaker = useGameStore((s) => s.toggleSpeaker);
  const socialState = useGameStore((s) => s.socialState);
  const openFriendsModal = useGameStore((s) => s.openFriendsModal);
  const sendFriendRequest = useGameStore((s) => s.sendFriendRequest);
  const respondFriendRequest = useGameStore((s) => s.respondFriendRequest);

  const socialBadgeCount =
    (socialState?.unreadDmCount ?? 0) + (socialState?.incomingRequests.length ?? 0);
  const friendIds = useMemo(
    () => new Set((socialState?.friends ?? []).map((f) => f.id)),
    [socialState?.friends]
  );
  const incomingIds = useMemo(
    () => new Set((socialState?.incomingRequests ?? []).map((r) => r.id)),
    [socialState?.incomingRequests]
  );
  const outgoingIds = useMemo(
    () => new Set((socialState?.outgoingRequests ?? []).map((r) => r.id)),
    [socialState?.outgoingRequests]
  );

  const [draftSettings, setDraftSettings] = useState<RoomSettings>({ ...DEFAULT_ROOM_SETTINGS });
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const isInWaitingRoom = mode === 'online' && onlineView && onlineView.status === 'lobby';
  const me = useMemo(
    () => onlineView?.players.find((p) => p.id === onlineView.myPlayerId) ?? null,
    [onlineView]
  );
  const isHost = Boolean(me?.isHost);

  const handleCopyCode = async () => {
    if (!onlineView) return;
    const inviteUrl = `${window.location.origin}/?room=${onlineView.roomCode}`;
    const text = `Ayo mabar Remi 3•4 Dasar! Kode Room: ${onlineView.roomCode}\nLink langsung: ${inviteUrl}`;
    try {
      await navigator.clipboard.writeText(onlineView.roomCode);
      setCopied(true);
      showToast(`Kode ${onlineView.roomCode} disalin!`, 'emerald');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        showToast('Kode & link room disalin!', 'emerald');
        setTimeout(() => setCopied(false), 1800);
      } catch {
        showToast(`Kode Room: ${onlineView.roomCode}`, 'sky');
      }
    }
  };

  const handleCopyInviteLink = async () => {
    if (!onlineView) return;
    const inviteUrl = `${window.location.origin}/?room=${onlineView.roomCode}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      showToast('Link undangan disalin!', 'emerald');
    } catch {
      showToast(inviteUrl, 'sky');
    }
  };

  const whatsappHref = useMemo(() => {
    if (!onlineView) return '#';
    const inviteUrl = `${window.location.origin}/?room=${onlineView.roomCode}`;
    const msg =
      `Yuk mabar *Remi Nusantara 3•4 Dasar*! 🃏🏆\n` +
      `Kode Room: *${onlineView.roomCode}*\n` +
      `Klik link untuk langsung gabung:\n${inviteUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [onlineView]);

  return (
    <div className="w-dvw h-dvh overflow-hidden relative lounge-shell-emerald flex flex-col">
      {/* Meja Oval Felt Accent (tanpa blur) */}
      <div className="absolute inset-[6px] sm:inset-[12px] rounded-[42px] sm:rounded-[96px] lounge-felt-emerald border border-white/10 pointer-events-none">
        <div className="absolute inset-[6px] sm:inset-[10px] rounded-[36px] sm:rounded-[86px] border border-[#f5d07a]/20 pointer-events-none flex items-center justify-center">
          <div className="opacity-[0.05] select-none text-center">
            <div className="font-display text-3xl sm:text-5xl font-extrabold tracking-[0.25em] text-[#f5d07a]">
              REMI 3•4
            </div>
            <div className="text-[10px] sm:text-xs font-bold tracking-[0.35em] text-amber-100 mt-1">
              NUSANTARA LOUNGE
            </div>
          </div>
        </div>
      </div>

      {/* Konten Lobby Scrollable Rapi di Mobile Landscape */}
      <div className="relative z-10 w-full h-full safe-area-shell overflow-y-auto px-3 sm:px-6 py-2.5 sm:py-4 flex flex-col gap-2.5 sm:gap-3.5 max-w-5xl mx-auto">
        {/* Header Bar */}
        <header className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 font-black flex items-center justify-center text-sm sm:text-base shadow-md">
              🃏
            </div>
            <div>
              <h1 className="font-display text-sm sm:text-lg font-extrabold tracking-tight text-amber-300 leading-tight">
                REMI NUSANTARA: 3 &amp; 4 DASAR
              </h1>
              <p className="text-[10px] sm:text-xs text-emerald-100/75 leading-tight">
                Mabar Online Jarak Jauh &amp; Latihan Vs Bot AI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <div
              className={[
                'px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-bold border flex items-center gap-1.5',
                socketConnected
                  ? 'bg-[#0a1016]/90 border-emerald-400/50 text-emerald-300'
                  : 'bg-[#0a1016]/90 border-amber-400/50 text-amber-300',
              ].join(' ')}
            >
              {socketConnected ? (
                <>
                  <Wifi className="w-3 h-3" />
                  <span>Server Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3" />
                  <span>Offline / Menghubungkan...</span>
                </>
              )}
            </div>

            <button
              onClick={() => openFriendsModal()}
              className="relative h-7 sm:h-8 px-2.5 rounded-full bg-[#0a1016]/90 border border-white/15 hover:border-emerald-400/60 text-emerald-200 text-[10px] sm:text-xs font-bold flex items-center gap-1"
              title="Daftar Teman & Ajak Mabar"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Teman</span>
              {socialBadgeCount > 0 && (
                <span className="tabular-nums-ui px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-black leading-tight">
                  {socialBadgeCount > 9 ? '9+' : socialBadgeCount}
                </span>
              )}
            </button>

            <button
              onClick={() => openModal('rules')}
              className="h-7 sm:h-8 px-2.5 rounded-full bg-[#0a1016]/90 border border-white/15 hover:border-amber-300/60 text-amber-200 text-[10px] sm:text-xs font-bold flex items-center gap-1"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Aturan Main</span>
            </button>
          </div>
        </header>

        {isInWaitingRoom && onlineView ? (
          /* ======================== RUANG TUNGGU ROOM ======================== */
          <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-3">
            {/* Banner Kode Room + Undang WhatsApp */}
            <div className="bg-[#0a1016]/92 border border-[#f5d07a]/35 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg">
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-amber-200/75 font-bold">
                    Kode Room Mabar
                  </div>
                  <div className="font-mono text-2xl sm:text-3xl font-black tracking-[0.22em] text-amber-300 leading-none mt-1">
                    {onlineView.roomCode}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleCopyCode}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15 flex items-center gap-1.5 active:scale-95"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Tersalin' : 'Salin Kode'}</span>
                  </button>
                  <button
                    onClick={handleCopyInviteLink}
                    className="px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 text-amber-200 text-xs font-bold border border-white/10 active:scale-95"
                    title="Salin link langsung (?room=...)"
                  >
                    Link
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md active:scale-95"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Undang via WhatsApp</span>
                </a>
                <button
                  onClick={exitToLobby}
                  className="px-3 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1 active:scale-95"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>

            {/* Grid: Kursi Pemain + Aturan Room */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3 flex-1 min-h-0">
              {/* Daftar Kursi */}
              <div className="md:col-span-7 bg-[#0a1016]/88 border border-white/12 rounded-2xl p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between flex-wrap gap-1.5">
                  <div className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-amber-300" />
                    <span>
                      Pemain di Meja ({onlineView.players.length}/{onlineView.settings.maxPlayers})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void toggleMic()}
                      className={[
                        'px-2.5 py-1 rounded-full text-[10px] font-extrabold border flex items-center gap-1 active:scale-95',
                        micEnabled
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                          : 'bg-slate-900 text-slate-300 border-white/15 hover:border-white/30',
                      ].join(' ')}
                      title={micEnabled ? 'Matikan Mic Anda' : 'Nyalakan Open Mic Anda'}
                    >
                      {micEnabled ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                      <span>{micEnabled ? 'Mic ON' : 'Mic Mati'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleSpeaker}
                      className={[
                        'px-2.5 py-1 rounded-full text-[10px] font-extrabold border flex items-center gap-1 active:scale-95',
                        speakerEnabled
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-400/50'
                          : 'bg-rose-950/70 text-rose-200 border-rose-500/40',
                      ].join(' ')}
                      title={speakerEnabled ? 'Bisukan Suara Teman' : 'Nyalakan Speaker Suara Teman'}
                    >
                      {speakerEnabled ? (
                        <Headphones className="w-3 h-3" />
                      ) : (
                        <VolumeX className="w-3 h-3" />
                      )}
                      <span>{speakerEnabled ? 'Speaker ON' : 'Speaker Mati'}</span>
                    </button>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-500/35">
                      {onlineView.settings.maxPlayers === 2 ? '1 Dek Kartu' : '2 Dek Kartu'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Array.from({ length: onlineView.settings.maxPlayers }).map((_, seatIdx) => {
                    const occupant = onlineView.players[seatIdx];
                    if (!occupant) {
                      return (
                        <div
                          key={seatIdx}
                          className="rounded-xl border border-dashed border-white/15 bg-black/25 px-3 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="text-xs text-slate-400 font-semibold">
                            Kursi {seatIdx + 1} Kosong
                          </div>
                          {isHost && (
                            <button
                              onClick={() => multiplayerClient.addBot()}
                              className="px-2.5 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 text-[11px] font-bold flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Tambah Bot</span>
                            </button>
                          )}
                        </div>
                      );
                    }

                    const isMe = occupant.id === onlineView.myPlayerId;
                    return (
                      <div
                        key={occupant.id}
                        className={[
                          'rounded-xl border px-3 py-2 flex items-center justify-between gap-2',
                          isMe
                            ? 'bg-emerald-950/60 border-emerald-400/50'
                            : 'bg-slate-900/80 border-white/12',
                        ].join(' ')}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-slate-800 border border-white/20 flex items-center justify-center text-base shrink-0">
                            {occupant.avatarId}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-extrabold text-white truncate">
                                {occupant.name}
                              </span>
                              {isMe && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-200">
                                  Anda
                                </span>
                              )}
                              {occupant.isHost && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-400/25 text-amber-200">
                                  Host
                                </span>
                              )}
                              {occupant.isBot && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-500/25 text-sky-200 flex items-center gap-0.5">
                                  <Bot className="w-2.5 h-2.5" />
                                  Bot
                                </span>
                              )}
                              {!occupant.isBot && occupant.isMicOn && (
                                <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-400/40 flex items-center gap-0.5">
                                  <Mic className="w-2.5 h-2.5" />
                                  Open Mic
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {occupant.isBot
                                ? 'AI Siap Bermain'
                                : occupant.isConnected
                                ? 'Online • Siap'
                                : 'Menghubungkan ulang...'}
                            </div>
                          </div>
                        </div>

                        {isHost && occupant.isBot ? (
                          <button
                            onClick={() => multiplayerClient.removeBot(occupant.id)}
                            title="Hapus Bot"
                            className="p-1.5 rounded-lg bg-rose-900/50 hover:bg-rose-800 text-rose-200 border border-rose-500/30 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : !occupant.isBot && !isMe ? (
                          friendIds.has(occupant.id) ? (
                            <button
                              type="button"
                              onClick={() => openFriendsModal(occupant.id)}
                              className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold shrink-0"
                            >
                              ✓ Teman
                            </button>
                          ) : incomingIds.has(occupant.id) ? (
                            <button
                              type="button"
                              onClick={() => respondFriendRequest(occupant.id, true)}
                              className="px-2 py-1 rounded-lg bg-emerald-500 text-slate-950 text-[10px] font-extrabold shrink-0"
                            >
                              Terima
                            </button>
                          ) : outgoingIds.has(occupant.id) ? (
                            <span className="px-2 py-1 rounded-lg bg-slate-800 text-slate-400 text-[10px] font-bold shrink-0">
                              Terkirim
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => sendFriendRequest(occupant.id, occupant.name)}
                              className="px-2 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/45 text-amber-200 text-[10px] font-bold flex items-center gap-1 shrink-0"
                            >
                              <UserPlus className="w-3 h-3" />
                              <span>Teman</span>
                            </button>
                          )
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Panel Aturan Meja & Tombol Mulai */}
              <div className="md:col-span-5 bg-[#0a1016]/88 border border-white/12 rounded-2xl p-3 flex flex-col justify-between gap-2.5">
                <div className="space-y-2">
                  <div className="text-xs sm:text-sm font-extrabold text-amber-200">
                    Pengaturan Meja {isHost ? '(Host)' : '(Hanya Lihat)'}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-300 font-semibold">Kapasitas Pemain</span>
                    <div className="flex gap-1">
                      {([2, 3, 4] as const).map((n) => (
                        <button
                          key={n}
                          disabled={!isHost}
                          onClick={() => multiplayerClient.updateRoomSettings({ maxPlayers: n })}
                          className={[
                            'px-2.5 py-1 rounded-lg font-bold border text-[11px]',
                            onlineView.settings.maxPlayers === n
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-slate-800 text-slate-300 border-white/10 disabled:opacity-60',
                          ].join(' ')}
                        >
                          {n}P
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-300 font-semibold">Timer Giliran</span>
                    <div className="flex gap-1">
                      {[20, 25, 30, 45].map((sec) => (
                        <button
                          key={sec}
                          disabled={!isHost}
                          onClick={() =>
                            multiplayerClient.updateRoomSettings({ turnDurationSec: sec })
                          }
                          className={[
                            'px-2 py-1 rounded-lg font-bold border text-[11px] tabular-nums-ui',
                            onlineView.settings.turnDurationSec === sec
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-slate-800 text-slate-300 border-white/10 disabled:opacity-60',
                          ].join(' ')}
                        >
                          {sec}d
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px] sm:text-[11px]">
                    <button
                      disabled={!isHost}
                      onClick={() =>
                        multiplayerClient.updateRoomSettings({
                          useJokers: !onlineView.settings.useJokers,
                        })
                      }
                      className={[
                        'px-2 py-1.5 rounded-lg font-bold border text-center',
                        onlineView.settings.useJokers
                          ? 'bg-amber-400/20 border-amber-400/60 text-amber-200'
                          : 'bg-slate-900 border-white/10 text-slate-400',
                      ].join(' ')}
                    >
                      2 Joker {onlineView.settings.useJokers ? 'ON' : 'OFF'}
                    </button>
                    <button
                      disabled={!isHost}
                      onClick={() =>
                        multiplayerClient.updateRoomSettings({
                          allowSets: !onlineView.settings.allowSets,
                        })
                      }
                      className={[
                        'px-2 py-1.5 rounded-lg font-bold border text-center',
                        onlineView.settings.allowSets
                          ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                          : 'bg-slate-900 border-white/10 text-slate-400',
                      ].join(' ')}
                    >
                      Set / Tris {onlineView.settings.allowSets ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                {isHost ? (
                  <button
                    disabled={onlineView.players.length < 2}
                    onClick={() => multiplayerClient.startGame()}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-45 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.99]"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      {onlineView.players.length < 2
                        ? 'Minimal 2 Pemain (+ Tambah Bot atau Undang Teman)'
                        : 'Mulai Permainan Sekarang!'}
                    </span>
                  </button>
                ) : (
                  <div className="w-full py-2.5 rounded-xl bg-slate-900 border border-white/10 text-center text-xs font-bold text-amber-200">
                    Menunggu Host memulai permainan...
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* ======================== HALAMAN UTAMA LOBI ======================== */
          <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-3">
            {/* Profil Guest Cepat */}
            <div className="bg-[#0a1016]/90 border border-white/12 rounded-2xl px-3 py-2.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-slate-800 border border-amber-400/50 flex items-center justify-center text-xl shrink-0">
                  {profile.avatarId}
                </div>
                <div className="flex-1 min-w-0">
                  <label className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                    Nama Pemain
                  </label>
                  <input
                    type="text"
                    maxLength={18}
                    value={profile.name}
                    onChange={(e) => updateProfile({ name: e.target.value })}
                    placeholder="Nama kamu..."
                    className="w-full sm:w-44 bg-slate-900 border border-white/15 focus:border-amber-400 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-bold text-white outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-[10px] text-slate-400 font-bold mr-1">Avatar:</span>
                {AVATAR_OPTIONS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => updateProfile({ avatarId: av })}
                    className={[
                      'w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-sm sm:text-base border transition-transform active:scale-95',
                      profile.avatarId === av
                        ? 'bg-amber-400/25 border-amber-400 scale-105'
                        : 'bg-slate-900/90 border-white/10 hover:border-white/30',
                    ].join(' ')}
                  >
                    {av}
                  </button>
                ))}
              </div>
            </div>

            {/* 3 Kartu Mode Bermain */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 flex-1 min-h-0">
              {/* Kartu 1: Buat Room Mabar */}
              <div className="bg-[#0a1016]/90 border border-[#f5d07a]/35 rounded-2xl p-3 flex flex-col justify-between gap-2.5 shadow-lg">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm sm:text-base font-extrabold text-amber-300 flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      <span>Buat Room Mabar</span>
                    </h2>
                    <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                      ONLINE
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-semibold">Jumlah Pemain</span>
                    <div className="flex gap-1">
                      {([2, 3, 4] as const).map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() =>
                            setDraftSettings((prev) => ({ ...prev, maxPlayers: n }))
                          }
                          className={[
                            'px-2 py-0.5 rounded-lg font-bold border text-[11px]',
                            draftSettings.maxPlayers === n
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-slate-900 text-slate-300 border-white/10',
                          ].join(' ')}
                        >
                          {n}P
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-semibold">Timer</span>
                    <div className="flex gap-1">
                      {[20, 25, 30, 45].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() =>
                            setDraftSettings((prev) => ({ ...prev, turnDurationSec: sec }))
                          }
                          className={[
                            'px-1.5 py-0.5 rounded-lg font-bold border text-[10px] tabular-nums-ui',
                            draftSettings.turnDurationSec === sec
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-slate-900 text-slate-300 border-white/10',
                          ].join(' ')}
                        >
                          {sec}d
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftSettings((prev) => ({ ...prev, useJokers: !prev.useJokers }))
                      }
                      className={[
                        'py-1 rounded-lg font-bold border',
                        draftSettings.useJokers
                          ? 'bg-amber-400/20 border-amber-400/55 text-amber-200'
                          : 'bg-slate-900 border-white/10 text-slate-400',
                      ].join(' ')}
                    >
                      2 Joker {draftSettings.useJokers ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftSettings((prev) => ({ ...prev, allowSets: !prev.allowSets }))
                      }
                      className={[
                        'py-1 rounded-lg font-bold border',
                        draftSettings.allowSets
                          ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                          : 'bg-slate-900 border-white/10 text-slate-400',
                      ].join(' ')}
                    >
                      Set / Tris {draftSettings.allowSets ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => createOnlineRoom(draftSettings)}
                  className="w-full py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md active:scale-[0.99]"
                >
                  Buat Room &amp; Undang Teman
                </button>
              </div>

              {/* Kartu 2: Gabung Kode Room */}
              <div className="bg-[#0a1016]/90 border border-sky-400/35 rounded-2xl p-3 flex flex-col justify-between gap-2.5 shadow-lg">
                <div className="space-y-2">
                  <h2 className="font-display text-sm sm:text-base font-extrabold text-sky-300 flex items-center gap-1.5">
                    <UserPlus className="w-4 h-4" />
                    <span>Gabung Kode Room</span>
                  </h2>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    Masukkan kode 5 huruf/angka dari teman, atau langsung klik link WhatsApp undangan.
                  </p>
                  <input
                    type="text"
                    maxLength={5}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && joinCode.trim().length >= 4) {
                        joinOnlineRoom(joinCode);
                      }
                    }}
                    placeholder="CONTOH: K7M2P"
                    className="w-full bg-slate-900 border border-white/20 focus:border-sky-400 rounded-xl px-3 py-2 text-center font-mono text-base sm:text-lg font-black tracking-[0.25em] text-amber-200 uppercase outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => joinOnlineRoom(joinCode)}
                  disabled={joinCode.trim().length < 4}
                  className="w-full py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md active:scale-[0.99]"
                >
                  Gabung ke Room
                </button>
              </div>

              {/* Kartu 3: Latihan Offline Vs Bot */}
              <div className="bg-[#0a1016]/90 border border-emerald-400/35 rounded-2xl p-3 flex flex-col justify-between gap-2.5 shadow-lg">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm sm:text-base font-extrabold text-emerald-300 flex items-center gap-1.5">
                      <Bot className="w-4 h-4" />
                      <span>Latihan Offline</span>
                    </h2>
                    <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-white/10 text-slate-200">
                      1v1 AI
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    Main cepat langsung lawan <b>Bot Remi AI</b> di perangkatmu tanpa perlu koneksi server atau timer giliran.
                  </p>
                  <div className="text-[10px] text-emerald-200/80 bg-emerald-950/50 border border-emerald-500/25 rounded-xl px-2.5 py-1.5">
                    • 100% Aturan Murni: As(1)-10 / J-Q-K-A, Tutup wajib As / Joker.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={enterOfflineMode}
                  className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md active:scale-[0.99]"
                >
                  Main Offline (Vs Bot)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <RulesModal />
    </div>
  );
};
