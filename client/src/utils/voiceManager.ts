import { PlayerPublicInfo, VoiceSignalPayload } from '@shared/types';
import { multiplayerClient } from './multiplayerClient';

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

interface PeerSession {
  peerId: string;
  pc: RTCPeerConnection;
  sender: RTCRtpSender | null;
  makingOffer: boolean;
  ignoreOffer: boolean;
  remoteAudio: HTMLAudioElement | null;
  remoteStream: MediaStream | null;
  pendingIce: RTCIceCandidateInit[];
}

export type MicPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

class VoiceManager {
  private myPlayerId: string | null = null;
  private localStream: MediaStream | null = null;
  private micEnabled = false;
  private speakerEnabled = true;
  private permissionState: MicPermissionState = 'prompt';
  private permissionAskedThisGame = false;
  private peers = new Map<string, PeerSession>();
  private audioUnlockAttached = false;
  private onMicStateCallback: ((enabled: boolean, perm: MicPermissionState) => void) | null = null;

  public setOnMicStateChange(
    cb: (enabled: boolean, perm: MicPermissionState) => void
  ): void {
    this.onMicStateCallback = cb;
  }

  public getPermissionState(): MicPermissionState {
    return this.permissionState;
  }

  public isMicEnabled(): boolean {
    return this.micEnabled;
  }

  public isSpeakerEnabled(): boolean {
    return this.speakerEnabled;
  }

  private attachGlobalAudioUnlock(): void {
    if (this.audioUnlockAttached || typeof window === 'undefined') return;
    this.audioUnlockAttached = true;
    const unlock = () => {
      if (!this.speakerEnabled) return;
      for (const sess of this.peers.values()) {
        if (sess.remoteAudio && sess.remoteAudio.paused) {
          void sess.remoteAudio.play().catch(() => {});
        }
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
  }

  /**
   * Meminta izin mikrofon browser SEKALI di awal masuk room/game, lalu langsung mematikannya
   * (track.enabled = false) agar default Mic tetap OFF namun siap open mic 0ms saat diklik.
   */
  public async requestPermissionAtGameStart(): Promise<MicPermissionState> {
    this.attachGlobalAudioUnlock();
    if (this.permissionAskedThisGame) {
      return this.permissionState;
    }
    this.permissionAskedThisGame = true;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof RTCPeerConnection === 'undefined'
    ) {
      this.permissionState = 'unsupported';
      this.onMicStateCallback?.(this.micEnabled, this.permissionState);
      return this.permissionState;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.localStream = stream;
      this.permissionState = 'granted';
      this.applyLocalTrackMuteState();
      await this.attachLocalTrackToAllPeers();
    } catch {
      this.permissionState = 'denied';
      this.micEnabled = false;
    }
    this.onMicStateCallback?.(this.micEnabled, this.permissionState);
    return this.permissionState;
  }

  private applyLocalTrackMuteState(): void {
    if (!this.localStream) return;
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = this.micEnabled;
    }
  }

  private async attachLocalTrackToAllPeers(): Promise<void> {
    const track = this.localStream?.getAudioTracks()[0] ?? null;
    if (!track) return;

    for (const sess of this.peers.values()) {
      try {
        if (sess.sender) {
          await sess.sender.replaceTrack(track);
        } else {
          const transceivers = sess.pc.getTransceivers();
          const audioTrans = transceivers.find(
            (t) => t.sender?.track?.kind === 'audio' || t.receiver?.track?.kind === 'audio'
          );
          if (audioTrans) {
            audioTrans.direction = 'sendrecv';
            sess.sender = audioTrans.sender;
            await audioTrans.sender.replaceTrack(track);
          } else {
            sess.sender = sess.pc.addTrack(track, this.localStream!);
          }
        }
      } catch {
        // Ignore transient peer transition errors
      }
    }
  }

  public async setMicEnabled(next: boolean): Promise<{ ok: boolean; reason?: string }> {
    this.attachGlobalAudioUnlock();
    if (!next) {
      this.micEnabled = false;
      this.applyLocalTrackMuteState();
      multiplayerClient.sendVoiceState(false);
      this.onMicStateCallback?.(false, this.permissionState);
      return { ok: true };
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      this.permissionState = 'unsupported';
      this.micEnabled = false;
      this.onMicStateCallback?.(false, 'unsupported');
      return { ok: false, reason: 'Browser ini tidak mendukung akses mikrofon.' };
    }

    // Jika belum punya stream aktif (mis. sebelumnya ditolak / belum sempat diminta), minta sekarang
    if (!this.localStream || this.localStream.getAudioTracks().every((t) => t.readyState === 'ended')) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        this.localStream = stream;
        this.permissionState = 'granted';
      } catch {
        this.permissionState = 'denied';
        this.micEnabled = false;
        multiplayerClient.sendVoiceState(false);
        this.onMicStateCallback?.(false, 'denied');
        return {
          ok: false,
          reason: 'Izin mikrofon ditolak browser — suara teman tetap terdengar lewat speaker.',
        };
      }
    }

    this.micEnabled = true;
    this.applyLocalTrackMuteState();
    await this.attachLocalTrackToAllPeers();
    multiplayerClient.sendVoiceState(true);
    this.onMicStateCallback?.(true, this.permissionState);
    return { ok: true };
  }

  public setSpeakerEnabled(next: boolean): void {
    this.speakerEnabled = next;
    for (const sess of this.peers.values()) {
      if (sess.remoteAudio) {
        sess.remoteAudio.muted = !next;
        sess.remoteAudio.volume = next ? 1 : 0;
        if (next && sess.remoteAudio.paused) {
          void sess.remoteAudio.play().catch(() => {});
        }
      }
    }
  }

  public syncRoomPeers(myPlayerId: string, players: PlayerPublicInfo[]): void {
    this.attachGlobalAudioUnlock();
    this.myPlayerId = myPlayerId;

    const activeHumanIds = new Set(
      players
        .filter((p) => p.id !== myPlayerId && !p.isBot && p.isConnected)
        .map((p) => p.id)
    );

    // Tutup koneksi peer yang sudah keluar / terputus
    for (const [peerId] of this.peers) {
      if (!activeHumanIds.has(peerId)) {
        this.closePeer(peerId);
      }
    }

    // Buka koneksi WebRTC untuk pemain manusia baru di room (meskipun Mic masih OFF -> siap terima suara!)
    for (const peerId of activeHumanIds) {
      if (!this.peers.has(peerId)) {
        this.createPeer(peerId);
      }
    }
  }

  private createPeer(peerId: string): PeerSession | null {
    if (typeof RTCPeerConnection === 'undefined' || !this.myPlayerId) return null;

    const pc = new RTCPeerConnection(ICE_CONFIG);
    const sess: PeerSession = {
      peerId,
      pc,
      sender: null,
      makingOffer: false,
      ignoreOffer: false,
      remoteAudio: null,
      remoteStream: null,
      pendingIce: [],
    };
    this.peers.set(peerId, sess);

    const localTrack = this.localStream?.getAudioTracks()[0] ?? null;
    if (localTrack && this.localStream) {
      sess.sender = pc.addTrack(localTrack, this.localStream);
    } else {
      // Tetap siap mendengar suara lawan meski kita belum/tidak mengaktifkan mikrofon
      const trans = pc.addTransceiver('audio', { direction: 'sendrecv' });
      sess.sender = trans.sender;
    }

    pc.onicecandidate = (evt) => {
      if (evt.candidate) {
        multiplayerClient.sendVoiceSignal(peerId, 'ice', evt.candidate.toJSON());
      }
    };

    pc.onnegotiationneeded = async () => {
      // Hindari tabrakan offer awal: hanya peer dengan ID lebih kecil yang memulai offer pertama,
      // atau siapa pun saat sudah punya remoteDescription (renegotiate).
      if (!pc.currentRemoteDescription && this.myPlayerId && this.myPlayerId > peerId) {
        return;
      }
      try {
        sess.makingOffer = true;
        await pc.setLocalDescription();
        if (pc.localDescription) {
          multiplayerClient.sendVoiceSignal(peerId, 'offer', pc.localDescription.toJSON());
        }
      } catch {
        // Abaikan kegagalan negosiasi sementara
      } finally {
        sess.makingOffer = false;
      }
    };

    pc.ontrack = (evt) => {
      const stream = evt.streams?.[0] ?? new MediaStream([evt.track]);
      sess.remoteStream = stream;
      if (!sess.remoteAudio && typeof document !== 'undefined') {
        const audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        audio.style.display = 'none';
        document.body.appendChild(audio);
        sess.remoteAudio = audio;
      }
      if (sess.remoteAudio) {
        sess.remoteAudio.srcObject = stream;
        sess.remoteAudio.muted = !this.speakerEnabled;
        sess.remoteAudio.volume = this.speakerEnabled ? 1 : 0;
        if (this.speakerEnabled) {
          void sess.remoteAudio.play().catch(() => {});
        }
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        pc.restartIce?.();
      }
    };

    return sess;
  }

  public async handleSignal(payload: VoiceSignalPayload): Promise<void> {
    if (!this.myPlayerId || payload.fromPlayerId === this.myPlayerId) return;
    let sess = this.peers.get(payload.fromPlayerId);
    if (!sess) {
      sess = this.createPeer(payload.fromPlayerId) ?? undefined;
    }
    if (!sess) return;

    const { pc } = sess;
    const polite = this.myPlayerId > payload.fromPlayerId;

    try {
      if (payload.signalType === 'offer' || payload.signalType === 'answer') {
        const desc = payload.data as RTCSessionDescriptionInit;
        const offerCollision =
          desc.type === 'offer' && (sess.makingOffer || pc.signalingState !== 'stable');
        sess.ignoreOffer = !polite && offerCollision;
        if (sess.ignoreOffer) return;

        await pc.setRemoteDescription(desc);
        while (sess.pendingIce.length > 0) {
          const ice = sess.pendingIce.shift()!;
          await pc.addIceCandidate(ice).catch(() => {});
        }

        if (desc.type === 'offer') {
          await pc.setLocalDescription();
          if (pc.localDescription) {
            multiplayerClient.sendVoiceSignal(
              payload.fromPlayerId,
              'answer',
              pc.localDescription.toJSON()
            );
          }
        }
      } else if (payload.signalType === 'ice') {
        const cand = payload.data as RTCIceCandidateInit;
        if (pc.remoteDescription) {
          await pc.addIceCandidate(cand).catch(() => {});
        } else {
          sess.pendingIce.push(cand);
        }
      }
    } catch {
      // Abaikan sinyal usang saat peer berganti koneksi
    }
  }

  private closePeer(peerId: string): void {
    const sess = this.peers.get(peerId);
    if (!sess) return;
    try {
      sess.pc.onicecandidate = null;
      sess.pc.ontrack = null;
      sess.pc.onnegotiationneeded = null;
      sess.pc.close();
    } catch {
      // Ignore
    }
    if (sess.remoteAudio) {
      try {
        sess.remoteAudio.pause();
        sess.remoteAudio.srcObject = null;
        sess.remoteAudio.remove();
      } catch {
        // Ignore
      }
    }
    this.peers.delete(peerId);
  }

  /** Dipanggil saat keluar room / kembali ke lobi */
  public cleanup(): void {
    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }
    this.micEnabled = false;
    this.myPlayerId = null;
    this.permissionAskedThisGame = false;
    this.onMicStateCallback?.(false, this.permissionState);
  }
}

export const voiceManager = new VoiceManager();
