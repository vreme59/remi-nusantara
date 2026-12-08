import React, { useEffect, useRef, useState } from 'react';
import { preloadDeckAssets } from './utils/cardAssets';
import { useGameStore } from './store/gameStore';
import {
  clearDeepLinkRoomParam,
  getDeepLinkRoomCode,
  loadSavedActiveRoomCode,
  multiplayerClient,
  saveActiveRoomCode,
} from './utils/multiplayerClient';
import { voiceManager } from './utils/voiceManager';
import { OrientationGuard } from './components/OrientationGuard';
import { LoadingScreen } from './components/LoadingScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { GameTable } from './components/GameTable';
import { ToastOverlay } from './components/ToastOverlay';
import { SocialInviteToast } from './components/SocialInviteToast';
import { FriendsModal } from './components/modals/FriendsModal';

export function App() {
  const mode = useGameStore((s) => s.mode);
  const onlineView = useGameStore((s) => s.onlineView);
  const socketConnected = useGameStore((s) => s.socketConnected);
  const cardStyle = useGameStore((s) => s.settings.cardStyle);

  const setSocketConnected = useGameStore((s) => s.setSocketConnected);
  const syncOnlineState = useGameStore((s) => s.syncOnlineState);
  const handleOnlineAnimation = useGameStore((s) => s.handleOnlineAnimation);
  const joinOnlineRoom = useGameStore((s) => s.joinOnlineRoom);
  const showToast = useGameStore((s) => s.showToast);
  const receiveChatMessage = useGameStore((s) => s.receiveChatMessage);
  const syncVoiceStateFromManager = useGameStore((s) => s.syncVoiceStateFromManager);
  const syncSocialState = useGameStore((s) => s.syncSocialState);
  const pushSocialNotify = useGameStore((s) => s.pushSocialNotify);

  const [assetsReady, setAssetsReady] = useState(false);
  const [loadProgress, setLoadProgress] = useState({ loaded: 0, total: 57 });
  const initialAutoJoinDoneRef = useRef(false);

  useEffect(() => {
    let active = true;
    preloadDeckAssets(cardStyle, (loaded, total) => {
      if (active) setLoadProgress({ loaded, total });
    }).then(() => {
      if (active) setAssetsReady(true);
    });
    return () => {
      active = false;
    };
  }, [cardStyle]);

  useEffect(() => {
    // Preload juga gaya kartu alternatif di background agar ganti tema instan 0ms
    const otherStyle = cardStyle === 'pro4' ? 'classic' : 'pro4';
    const timer = setTimeout(() => {
      void preloadDeckAssets(otherStyle);
    }, 1500);

    voiceManager.setOnMicStateChange((enabled, perm) => {
      syncVoiceStateFromManager(enabled, perm);
    });

    multiplayerClient.connect({
      onConnectChange: (connected) => {
        setSocketConnected(connected);
      },
      onStateSync: (view) => {
        syncOnlineState(view);
      },
      onActionAnimation: (anim) => {
        handleOnlineAnimation(anim);
      },
      onErrorToast: (payload) => {
        if (payload.code === 'ROOM_NOT_FOUND' || payload.code === 'ROOM_FULL') {
          saveActiveRoomCode(null);
        }
        showToast(payload.message, 'rose');
      },
      onChatMessage: (msg) => {
        receiveChatMessage(msg);
      },
      onVoiceSignal: (signal) => {
        void voiceManager.handleSignal(signal);
      },
      onSocialSync: (social) => {
        syncSocialState(social);
      },
      onSocialNotify: (notify) => {
        pushSocialNotify(notify);
      },
    });

    return () => {
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!socketConnected || initialAutoJoinDoneRef.current) return;
    initialAutoJoinDoneRef.current = true;

    const deepLinkCode = getDeepLinkRoomCode();
    if (deepLinkCode) {
      clearDeepLinkRoomParam();
      joinOnlineRoom(deepLinkCode);
      return;
    }

    const savedRoom = loadSavedActiveRoomCode();
    if (savedRoom) {
      joinOnlineRoom(savedRoom);
    }
  }, [socketConnected, joinOnlineRoom]);

  const showLobby =
    mode === 'lobby' ||
    (mode === 'online' && (!onlineView || onlineView.status === 'lobby'));

  return (
    <>
      <OrientationGuard />
      <ToastOverlay />
      <SocialInviteToast />
      {!assetsReady && <LoadingScreen loaded={loadProgress.loaded} total={loadProgress.total} />}
      {showLobby ? <LobbyScreen /> : <GameTable />}
      <FriendsModal />
    </>
  );
}

export default App;
