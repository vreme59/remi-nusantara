import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

const QUICK_CHATS = [
  'Halo! 👋',
  'Cepat dikit ⏱️',
  'Mantap! 🔥',
  'Hampir jadi 👀',
  'Waduh! 😅',
  'GG! 🏆',
] as const;

export const ChatOverlay: React.FC = React.memo(() => {
  const mode = useGameStore((s) => s.mode);
  const onlineView = useGameStore((s) => s.onlineView);
  const mySessionToken = useGameStore((s) => s.profile.sessionToken);
  const chatMessages = useGameStore((s) => s.chatMessages);
  const floatingChats = useGameStore((s) => s.floatingChats);
  const chatOpen = useGameStore((s) => s.chatOpen);
  const toggleChat = useGameStore((s) => s.toggleChat);
  const sendChatMessage = useGameStore((s) => s.sendChatMessage);

  const [draft, setDraft] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const myId = mode === 'online' ? onlineView?.myPlayerId : mySessionToken;

  useEffect(() => {
    if (chatOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatOpen, chatMessages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    sendChatMessage(draft);
    setDraft('');
  };

  return (
    <>
      {/* Live Pop-up Chat Bubbles ("terus muncul" di meja saat pesan baru masuk) */}
      {!chatOpen && floatingChats.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-[106px] sm:top-14 left-2.5 sm:left-4 z-40 flex flex-col items-start gap-1.5 max-w-[78vw] sm:max-w-xs pointer-events-none"
        >
          {floatingChats.map((msg) => {
            const isMine = msg.senderId === myId;
            return (
              <div
                key={msg.id}
                className={[
                  'toast-enter pointer-events-auto cursor-pointer flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl border shadow-lg text-[11px] sm:text-xs leading-snug',
                  isMine
                    ? 'bg-emerald-950/92 border-emerald-400/55 text-emerald-50'
                    : 'bg-[#0a1016]/92 border-amber-400/50 text-slate-100',
                ].join(' ')}
                onClick={() => toggleChat(true)}
              >
                <span className="text-sm leading-none shrink-0">{msg.senderAvatar}</span>
                <div className="min-w-0">
                  <span className="font-extrabold text-amber-300 mr-1">{msg.senderName}:</span>
                  <span className="break-words">{msg.text}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Panel Drawer Obrolan Meja saat Tombol Chat Dibuka */}
      {chatOpen && (
        <div className="fixed top-[92px] sm:top-14 right-2.5 sm:right-4 z-50 w-[min(92vw,340px)] bg-[#0a1016]/96 border border-amber-400/45 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-slate-950/90 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Obrolan Meja</span>
            </div>
            <button
              type="button"
              onClick={() => toggleChat(false)}
              className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center text-xs font-bold"
              title="Tutup Obrolan"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-2.5 max-h-40 sm:max-h-48 overflow-y-auto space-y-1.5 text-xs">
            {chatMessages.length === 0 ? (
              <div className="text-center text-[11px] text-slate-400 py-4">
                Belum ada obrolan. Kirim sapaan cepat di bawah!
              </div>
            ) : (
              chatMessages.map((msg) => {
                const isMine = msg.senderId === myId;
                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-1.5 ${isMine ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isMine && (
                      <span className="text-sm leading-none mt-0.5 shrink-0">
                        {msg.senderAvatar}
                      </span>
                    )}
                    <div
                      className={[
                        'max-w-[82%] px-2.5 py-1.5 rounded-xl border text-[11px] leading-snug',
                        isMine
                          ? 'bg-emerald-900/75 border-emerald-400/45 text-emerald-50'
                          : 'bg-slate-800/90 border-white/10 text-slate-100',
                      ].join(' ')}
                    >
                      {!isMine && (
                        <div className="text-[9.5px] font-extrabold text-amber-300 mb-0.5">
                          {msg.senderName}
                        </div>
                      )}
                      <div className="break-words">{msg.text}</div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={listEndRef} />
          </div>

          {/* Tombol Chat Cepat 1-Tap */}
          <div className="px-2.5 py-1.5 border-t border-white/10 flex items-center gap-1 overflow-x-auto no-scrollbar">
            {QUICK_CHATS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => sendChatMessage(preset)}
                className="px-2 py-0.5 rounded-full bg-white/[0.08] hover:bg-amber-400/25 border border-white/15 text-[10px] font-bold text-amber-100 whitespace-nowrap shrink-0 active:scale-95"
              >
                {preset}
              </button>
            ))}
          </div>

          {/* Input Teks Chat */}
          <form
            onSubmit={handleSubmit}
            className="p-2 bg-slate-950/80 border-t border-white/10 flex items-center gap-1.5"
          >
            <input
              type="text"
              maxLength={140}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ketik pesan..."
              className="flex-1 min-w-0 bg-slate-900 border border-white/15 focus:border-amber-400 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none select-text"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className="w-8 h-8 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 flex items-center justify-center shrink-0 active:scale-95"
              title="Kirim Pesan"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
});

ChatOverlay.displayName = 'ChatOverlay';
