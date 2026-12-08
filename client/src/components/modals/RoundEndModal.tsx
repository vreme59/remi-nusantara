import React from 'react';
import { Card } from '@shared/types';
import { evaluateHandGroups, formatCardShort, orderValidGroup, validateGroup } from '@shared/validator';
import { useGameStore } from '../../store/gameStore';
import { PlayingCard } from '../PlayingCard';

export const RoundEndModal: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const onlineView = useGameStore((s) => s.onlineView);
  const activeModal = useGameStore((s) => s.activeModal);
  const roundEndData = useGameStore((s) => s.roundEndData);
  const round = useGameStore((s) => s.round);
  const wins = useGameStore((s) => s.wins);
  const totalDeadwood = useGameStore((s) => s.totalDeadwood);
  const settings = useGameStore((s) => s.settings);
  const startNewRound = useGameStore((s) => s.startNewRound);
  const requestOnlineRematch = useGameStore((s) => s.requestOnlineRematch);
  const exitToLobby = useGameStore((s) => s.exitToLobby);
  const socialState = useGameStore((s) => s.socialState);
  const sendFriendRequest = useGameStore((s) => s.sendFriendRequest);
  const respondFriendRequest = useGameStore((s) => s.respondFriendRequest);
  const openFriendsModal = useGameStore((s) => s.openFriendsModal);

  const friendIds = new Set((socialState?.friends ?? []).map((f) => f.id));
  const incomingIds = new Set((socialState?.incomingRequests ?? []).map((r) => r.id));
  const outgoingIds = new Set((socialState?.outgoingRequests ?? []).map((r) => r.id));

  if (activeModal !== 'round-end' || !roundEndData) return null;

  const {
    winner,
    winnerName,
    finishCard,
    playerRoundPts,
    botRoundPts,
    playerGroups,
    botGroups,
    onlinePlayers,
    onlineRevealed,
  } = roundEndData;
  const isPlayerWin = winner === 'player';
  const isOnline = mode === 'online' && Boolean(onlinePlayers && onlineRevealed);

  const playerEval = evaluateHandGroups(playerGroups, settings);
  const botEval = evaluateHandGroups(botGroups, settings);

  const ruleOpts = isOnline && onlineView ? onlineView.settings : settings;

  const renderGroups = (groups: Card[][], evalRes: ReturnType<typeof evaluateHandGroups>) =>
    groups.map((g, idx) => {
      const ev = evalRes.groupEvals[idx] || validateGroup(g, ruleOpts);
      const badgeCls =
        ev.type === 'PURE_4' || ev.type === 'PURE_3'
          ? 'bg-emerald-600/90 text-white'
          : ev.type === 'IMPURE_3'
          ? 'bg-sky-600/90 text-white'
          : 'bg-rose-900/90 text-rose-200';
      const ordered = ev.valid ? orderValidGroup(g, ruleOpts) : g;
      return (
        <div
          key={idx}
          className="bg-slate-900/85 border border-white/10 rounded-xl p-1.5 flex flex-col items-center gap-1"
        >
          <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full ${badgeCls}`}>
            {ev.label}
          </span>
          <div className="flex gap-1">
            {ordered.map((c) => (
              <PlayingCard
                key={c.id}
                card={c}
                cardStyle={settings.cardStyle}
                cardBack={settings.cardBack}
                jumboOverlay={settings.jumboOverlay}
                lowPerfMode={settings.lowPerfMode}
                className="w-10 h-14"
              />
            ))}
          </div>
        </div>
      );
    });

  const humanPlayers = onlinePlayers ? onlinePlayers.filter((p) => !p.isBot) : [];
  const rematchVotes = onlineView?.rematchVotes ?? [];
  const iVotedRematch = onlineView ? rematchVotes.includes(onlineView.myPlayerId) : false;

  return (
    <div className="fixed inset-0 z-50 bg-black/84 flex items-center justify-center p-3">
      <div className="bg-slate-900 border-2 border-amber-400/55 rounded-2xl max-w-3xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
        <div
          className={[
            'px-4 py-3 border-b border-white/15 flex items-center justify-between gap-3',
            isPlayerWin
              ? 'bg-gradient-to-r from-emerald-900 to-teal-900'
              : 'bg-gradient-to-r from-rose-950 to-slate-900',
          ].join(' ')}
        >
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-amber-300">
              {isPlayerWin
                ? `Anda Menang Ronde ${round}!`
                : `${winnerName || 'Bot'} Menang Ronde ${round}`}
            </h2>
            <p className="text-xs text-emerald-100/90 mt-0.5">
              {isPlayerWin
                ? `Susunan 4 Dasar Murni + 3 Dasar lengkap! Kartu penutup: ${formatCardShort(finishCard)}.`
                : `${winnerName || 'Bot'} menutup dengan kartu ${formatCardShort(finishCard)}. Siap balas di ronde berikutnya!`}
            </p>
          </div>
          <div className="text-3xl shrink-0">{isPlayerWin ? '🏆' : '🃏'}</div>
        </div>

        <div className="p-3 sm:p-4 overflow-y-auto space-y-3">
          {isOnline && onlinePlayers && onlineRevealed ? (
            <>
              <div
                className={`grid gap-2 ${
                  onlinePlayers.length <= 2
                    ? 'grid-cols-2'
                    : onlinePlayers.length === 3
                    ? 'grid-cols-3'
                    : 'grid-cols-2 sm:grid-cols-4'
                }`}
              >
                {onlinePlayers.map((p) => {
                  const rev = onlineRevealed[p.id];
                  const isWin = onlineView?.roundWinnerId === p.id;
                  const isMe = onlineView?.myPlayerId === p.id;
                  return (
                    <div
                      key={p.id}
                      className={[
                        'bg-slate-800/85 rounded-xl p-2 text-center border',
                        isWin
                          ? 'border-amber-400/70'
                          : isMe
                          ? 'border-emerald-500/40'
                          : 'border-white/10',
                      ].join(' ')}
                    >
                      <div className="text-[11px] font-bold text-slate-200 truncate">
                        {p.avatarId} {p.name} {isMe ? '(Anda)' : ''}
                      </div>
                      <div className="mt-0.5 flex items-baseline justify-center gap-1">
                        <span className="text-lg font-black text-white">{p.wins}</span>
                        <span className="text-[10px] text-slate-400 font-semibold">Menang</span>
                      </div>
                      <div className="text-[10px] text-slate-300">
                        Ronde:{' '}
                        <b className={rev?.roundDeadwood === 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          +{rev?.roundDeadwood ?? 0} pt
                        </b>{' '}
                        ({p.totalDeadwood} pt)
                      </div>
                      {!p.isBot && !isMe && (
                        <div className="mt-1.5 flex justify-center">
                          {friendIds.has(p.id) ? (
                            <button
                              type="button"
                              onClick={() => openFriendsModal(p.id)}
                              className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[9.5px] font-bold"
                            >
                              ✓ Teman • Pesan
                            </button>
                          ) : incomingIds.has(p.id) ? (
                            <button
                              type="button"
                              onClick={() => respondFriendRequest(p.id, true)}
                              className="px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[9.5px] font-extrabold"
                            >
                              Terima Teman
                            </button>
                          ) : outgoingIds.has(p.id) ? (
                            <span className="px-2 py-0.5 rounded-full bg-slate-900 text-slate-400 text-[9.5px] font-bold">
                              Permintaan Terkirim
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => sendFriendRequest(p.id, p.name)}
                              className="px-2.5 py-0.5 rounded-full bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/45 text-amber-200 text-[9.5px] font-extrabold"
                            >
                              + Tambah Teman
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {onlinePlayers.map((p) => {
                const rev = onlineRevealed[p.id];
                if (!rev) return null;
                const evalRes = evaluateHandGroups(rev.groups, ruleOpts);
                const isWin = onlineView?.roundWinnerId === p.id;
                const isMe = onlineView?.myPlayerId === p.id;
                return (
                  <div key={p.id} className="bg-black/35 border border-white/10 rounded-xl p-2.5">
                    <div className="text-[11px] font-extrabold uppercase text-amber-200 mb-1.5 flex items-center justify-between">
                      <span>
                        {p.avatarId} {p.name} {isMe ? '(Anda)' : ''}
                      </span>
                      <span className="text-slate-300 font-semibold normal-case">
                        {isWin
                          ? '✓ Valid Menang (0 pt)'
                          : `Kartu Mati: ${rev.roundDeadwood} pt${
                              evalRes.hasAnyPure ? '' : ' (Belum ada Murni)'
                            }`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">{renderGroups(rev.groups, evalRes)}</div>
                  </div>
                );
              })}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-slate-800/85 border border-emerald-500/35 rounded-xl p-2.5 text-center">
                  <div className="text-[11px] text-emerald-300 font-bold uppercase">Anda</div>
                  <div className="mt-0.5 flex items-baseline justify-center gap-1">
                    <span className="text-xl font-black text-white">{wins.player}</span>
                    <span className="text-[11px] text-slate-400 font-semibold">Menang</span>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Ronde Ini:{' '}
                    <b className={playerRoundPts === 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      +{playerRoundPts} pt
                    </b>{' '}
                    (Total: {totalDeadwood.player} pt)
                  </div>
                </div>

                <div className="bg-slate-800/85 border border-rose-500/35 rounded-xl p-2.5 text-center">
                  <div className="text-[11px] text-rose-300 font-bold uppercase">Bot Remi AI</div>
                  <div className="mt-0.5 flex items-baseline justify-center gap-1">
                    <span className="text-xl font-black text-white">{wins.bot}</span>
                    <span className="text-[11px] text-slate-400 font-semibold">Menang</span>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Ronde Ini:{' '}
                    <b className={botRoundPts === 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      +{botRoundPts} pt
                    </b>{' '}
                    (Total: {totalDeadwood.bot} pt)
                  </div>
                </div>
              </div>

              <div className="bg-black/35 border border-white/10 rounded-xl p-2.5">
                <div className="text-[11px] font-extrabold uppercase text-emerald-300 mb-1.5 flex items-center justify-between">
                  <span>Susunan Kartu Anda (13 Kartu)</span>
                  <span className="text-slate-300 font-semibold normal-case">
                    {isPlayerWin
                      ? '✓ Valid Menang (0 pt)'
                      : `Kartu Mati: ${playerRoundPts} pt${
                          playerEval.hasAnyPure ? '' : ' (Belum ada Murni)'
                        }`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">{renderGroups(playerGroups, playerEval)}</div>
              </div>

              <div className="bg-black/35 border border-white/10 rounded-xl p-2.5">
                <div className="text-[11px] font-extrabold uppercase text-amber-300 mb-1.5 flex items-center justify-between">
                  <span>Susunan Kartu Bot Remi AI (13 Kartu)</span>
                  <span className="text-slate-300 font-semibold normal-case">
                    {!isPlayerWin
                      ? '✓ Valid Menang (0 pt)'
                      : `Kartu Mati: ${botRoundPts} pt${
                          botEval.hasAnyPure ? '' : ' (Belum ada Murni)'
                        }`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">{renderGroups(botGroups, botEval)}</div>
              </div>
            </>
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-950 border-t border-white/10 flex items-center justify-between gap-2">
          {isOnline ? (
            <>
              <button
                onClick={exitToLobby}
                className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-bold transition"
              >
                Kembali ke Lobi
              </button>
              <button
                onClick={requestOnlineRematch}
                disabled={iVotedRematch}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg transition"
              >
                {iVotedRematch
                  ? `Menunggu Lawan (${rematchVotes.length}/${humanPlayers.length})`
                  : `Main Lagi / Rematch (${rematchVotes.length}/${humanPlayers.length})`}
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  onClick={exitToLobby}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-bold transition"
                >
                  Lobi
                </button>
                <button
                  onClick={() => startNewRound(true)}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-bold transition"
                >
                  Reset Skor
                </button>
              </div>
              <button
                onClick={() => startNewRound(false)}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg transition"
              >
                Ronde Berikutnya →
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
