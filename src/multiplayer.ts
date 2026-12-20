import { CatId, FormMode } from './types';

export interface NetStatePayload {
  type: 'state';
  senderId: string;
  team?: 'cats' | 'dogs';
  catId: CatId;
  form: FormMode;
  x: number;
  y: number;
  z: number;
  yaw: number;
  giantActive: boolean;
  score: number;
  attackSeq: number;
}

export type NetCallback = (payload: NetStatePayload) => void;

export class MultiplayerLink {
  public readonly localId = Math.random().toString(36).slice(2, 8).toUpperCase();
  public connected = false;
  public statusText = 'Offline (Solo / Local Ready)';
  public peerCatId: CatId | null = null;
  public isGuest = false;

  private bc: BroadcastChannel | null = null;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private onState: NetCallback;
  private onStatusChange: () => void;
  private onDisconnect?: () => void;

  constructor(onState: NetCallback, onStatusChange: () => void, onDisconnect?: () => void) {
    this.onState = onState;
    this.onStatusChange = onStatusChange;
    this.onDisconnect = onDisconnect;
  }

  public startTabLink(): void {
    try {
      if (this.bc) this.bc.close();
      this.bc = new BroadcastChannel('power_friends_sync');
      this.bc.onmessage = (ev) => {
        const data = ev.data as NetStatePayload;
        if (data && data.type === 'state' && data.senderId !== this.localId) {
          if (this.dc?.readyState === 'open') return;
          // Tabs have no offer/answer roles. Select a stable host for roster and slot conflicts.
          this.isGuest = this.localId > data.senderId;
          if (!this.connected) {
            this.connected = true;
            this.statusText = `Same-Device Link (${data.senderId})`;
            this.onStatusChange();
          }
          this.peerCatId = data.catId;
          this.onState(data);
        }
      };
      if (!this.connected) {
        this.statusText = `Local Room Ready (${this.localId})`;
        this.onStatusChange();
      }
    } catch {
      this.statusText = 'Local Sync Unavailable';
      this.onStatusChange();
    }
  }

  private assertRtcAvailable(): void {
    if (typeof RTCPeerConnection === 'undefined') {
      throw new Error('Online P2P requires WebRTC support in this runtime');
    }
  }

  private getIceServers(): RTCIceServer[] {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return [];
    }
    return [{ urls: 'stun:stun.l.google.com:19302' }];
  }

  public async createHostOffer(): Promise<string> {
    this.assertRtcAvailable();
    this.closeRtc();
    this.isGuest = false;
    const pc = new RTCPeerConnection({ iceServers: this.getIceServers() });
    this.pc = pc;
    const dc = pc.createDataChannel('power_friends_sync', { ordered: false, maxRetransmits: 0 });
    this.setupDataChannel(dc);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.waitIceComplete(pc);
    this.statusText = 'Invite Code Ready — Send to Friend';
    this.onStatusChange();
    return btoa(JSON.stringify(pc.localDescription));
  }

  public async acceptOfferCreateAnswer(offerCode: string): Promise<string> {
    this.assertRtcAvailable();
    const cleaned = offerCode.trim();
    if (!cleaned) {
      throw new Error('Paste the Host Invite Code first');
    }
    let desc: RTCSessionDescriptionInit;
    try {
      desc = JSON.parse(atob(cleaned)) as RTCSessionDescriptionInit;
    } catch {
      throw new Error('Invalid Invite Code format');
    }
    if (!desc || desc.type !== 'offer' || !desc.sdp) {
      throw new Error('Code is not a valid Host Invite Code');
    }

    this.closeRtc();
    this.isGuest = true;
    const pc = new RTCPeerConnection({ iceServers: this.getIceServers() });
    this.pc = pc;
    pc.ondatachannel = (ev) => {
      this.setupDataChannel(ev.channel);
    };

    await pc.setRemoteDescription(desc);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitIceComplete(pc);
    this.statusText = 'Reply Code Ready — Send Back to Host';
    this.onStatusChange();
    return btoa(JSON.stringify(pc.localDescription));
  }

  public async completeHostConnection(answerCode: string): Promise<void> {
    if (!this.pc) throw new Error('Generate a Host Invite Code first');
    const cleaned = answerCode.trim();
    if (!cleaned) throw new Error('Paste the Friend Reply Code first');

    let desc: RTCSessionDescriptionInit;
    try {
      desc = JSON.parse(atob(cleaned)) as RTCSessionDescriptionInit;
    } catch {
      throw new Error('Invalid Reply Code format');
    }
    if (!desc || desc.type !== 'answer' || !desc.sdp) {
      throw new Error('Code is not a valid Reply Code');
    }

    await this.pc.setRemoteDescription(desc);
    this.statusText = 'Connecting P2P...';
    this.onStatusChange();
  }

  private setupDataChannel(dc: RTCDataChannel): void {
    this.dc = dc;
    dc.onopen = () => {
      this.connected = true;
      this.statusText = 'Online Co-op Connected';
      this.onStatusChange();
    };
    dc.onclose = () => {
      this.connected = false;
      this.peerCatId = null;
      this.statusText = 'Friend Disconnected';
      this.onDisconnect?.();
      this.onStatusChange();
    };
    dc.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data) as NetStatePayload;
        if (data && data.type === 'state' && data.senderId !== this.localId) {
          this.peerCatId = data.catId;
          this.onState(data);
        }
      } catch {
        // Ignore malformed packets
      }
    };
  }

  private waitIceComplete(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const timeout = setTimeout(resolve, 2200);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timeout);
          resolve();
        }
      };
    });
  }

  public sendState(payload: Omit<NetStatePayload, 'type' | 'senderId'>): void {
    const msg: NetStatePayload = {
      type: 'state',
      senderId: this.localId,
      ...payload,
    };
    if (this.bc) {
      try {
        this.bc.postMessage(msg);
      } catch {
        // Ignore
      }
    }
    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify(msg));
      } catch {
        // Ignore
      }
    }
  }

  public closeRtc(): void {
    const wasConnected = this.connected;
    if (this.dc) {
      try { this.dc.close(); } catch {}
      this.dc = null;
    }
    if (this.pc) {
      try { this.pc.close(); } catch {}
      this.pc = null;
    }
    this.connected = false;
    this.peerCatId = null;
    if (wasConnected) {
      this.onDisconnect?.();
    }
  }

  public dispose(): void {
    this.closeRtc();
    if (this.bc) {
      try { this.bc.close(); } catch {}
      this.bc = null;
    }
    this.statusText = 'Offline';
  }
}
