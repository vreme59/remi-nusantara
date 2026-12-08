import React from 'react';
import { Check, Gamepad2, MessageSquare, UserPlus, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

export const SocialInviteToast: React.FC = React.memo(() => {
  const notifications = useGameStore((s) => s.socialNotifications);
  const dismissSocialNotify = useGameStore((s) => s.dismissSocialNotify);
  const respondFriendRequest = useGameStore((s) => s.respondFriendRequest);
  const acceptMabarInvite = useGameStore((s) => s.acceptMabarInvite);
  const openFriendsModal = useGameStore((s) => s.openFriendsModal);
  const inviteFriendToMabar = useGameStore((s) => s.inviteFriendToMabar);

  if (notifications.length === 0) return null;

  return (
    <div className="fixed top-14 right-2.5 sm:right-4 z-[72] flex flex-col gap-2 w-[min(92vw,330px)] pointer-events-none">
      {notifications.map((n) => (
        <div
          key={n.id}
          className="toast-enter pointer-events-auto bg-[#0a1016]/96 border border-amber-400/65 rounded-2xl p-3 shadow-2xl flex flex-col gap-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xl leading-none shrink-0">{n.fromUser.avatarId}</span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-amber-300 truncate flex items-center gap-1">
                  {n.kind === 'FRIEND_REQUEST' && <UserPlus className="w-3.5 h-3.5 shrink-0" />}
                  {n.kind === 'MABAR_INVITE' && <Gamepad2 className="w-3.5 h-3.5 shrink-0" />}
                  {n.kind === 'DIRECT_MESSAGE' && (
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{n.fromUser.name}</span>
                </div>
                <div className="text-[11px] text-slate-100 leading-snug break-words mt-0.5">
                  {n.message}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissSocialNotify(n.id)}
              className="text-slate-400 hover:text-white p-0.5 shrink-0"
              title="Tutup"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-1.5">
            {n.kind === 'FRIEND_REQUEST' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    respondFriendRequest(n.fromUser.id, false);
                    dismissSocialNotify(n.id);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-200 text-[11px] font-bold"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  onClick={() => {
                    respondFriendRequest(n.fromUser.id, true);
                    dismissSocialNotify(n.id);
                  }}
                  className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1"
                >
                  <Check className="w-3 h-3" />
                  <span>Terima Teman</span>
                </button>
              </>
            )}

            {n.kind === 'MABAR_INVITE' && n.inviteRoomCode && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    dismissSocialNotify(n.id);
                    openFriendsModal(n.fromUser.id);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-[11px] font-bold"
                >
                  Balas
                </button>
                <button
                  type="button"
                  onClick={() => acceptMabarInvite(n.inviteRoomCode!, n.id)}
                  className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1"
                >
                  <Gamepad2 className="w-3.5 h-3.5" />
                  <span>Gabung {n.inviteRoomCode}</span>
                </button>
              </>
            )}

            {n.kind === 'DIRECT_MESSAGE' && (
              <button
                type="button"
                onClick={() => {
                  dismissSocialNotify(n.id);
                  openFriendsModal(n.fromUser.id);
                }}
                className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold"
              >
                Balas Pesan
              </button>
            )}

            {n.kind === 'FRIEND_ACCEPTED' && (
              <button
                type="button"
                onClick={() => {
                  dismissSocialNotify(n.id);
                  inviteFriendToMabar(n.fromUser.id, n.fromUser.name);
                }}
                className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>Ajak Mabar</span>
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
});

SocialInviteToast.displayName = 'SocialInviteToast';
