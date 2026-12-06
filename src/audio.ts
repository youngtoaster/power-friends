export type SfxName =
  | 'morph'
  | 'demorph'
  | 'meow'
  | 'attack_slash'
  | 'attack_energy'
  | 'hit'
  | 'jump'
  | 'mech_summon'
  | 'combine'
  | 'chest_laser'
  | 'rescue'
  | 'explosion'
  | 'ui';

const SFX_FILES: Record<SfxName, string> = {
  morph: 'assets/audio/sfx_morph.wav',
  demorph: 'assets/audio/sfx_demorph.wav',
  meow: 'assets/audio/sfx_meow.wav',
  attack_slash: 'assets/audio/sfx_attack_slash.wav',
  attack_energy: 'assets/audio/sfx_attack_energy.wav',
  hit: 'assets/audio/sfx_hit.wav',
  jump: 'assets/audio/sfx_jump.wav',
  mech_summon: 'assets/audio/sfx_mech_summon.wav',
  combine: 'assets/audio/sfx_combine.wav',
  chest_laser: 'assets/audio/sfx_chest_laser.wav',
  rescue: 'assets/audio/sfx_rescue.wav',
  explosion: 'assets/audio/sfx_explosion.wav',
  ui: 'assets/audio/sfx_ui.wav',
};

export class GameAudio {
  private ctx: AudioContext | null = null;
  private buffers = new Map<SfxName, AudioBuffer>();
  private bgmEl: HTMLAudioElement | null = null;
  private unlocked = false;
  public muted = false;

  public unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        this.preloadAll();
      }
    } catch {
      // Ignore in headless environments without audio device
    }

    if (!this.bgmEl) {
      this.bgmEl = new Audio('assets/audio/hero_theme.mp3');
      this.bgmEl.loop = true;
      this.bgmEl.volume = this.muted ? 0 : 0.34;
    }
    if (!this.muted) {
      this.bgmEl.play().catch(() => {});
    }
  }

  private async preloadAll(): Promise<void> {
    if (!this.ctx) return;
    const entries = Object.entries(SFX_FILES) as [SfxName, string][];
    await Promise.all(
      entries.map(async ([name, url]) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const buf = await resp.arrayBuffer();
          if (this.ctx) {
            const decoded = await this.ctx.decodeAudioData(buf);
            this.buffers.set(name, decoded);
          }
        } catch {
          // Ignore individual audio fetch failures
        }
      })
    );
  }

  public play(name: SfxName, volume = 0.72): void {
    if (this.muted || !this.unlocked || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const buf = this.buffers.get(name);
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const gain = this.ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // Ignore playback errors
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.bgmEl) {
      this.bgmEl.volume = this.muted ? 0 : 0.34;
      if (!this.muted && this.unlocked) {
        this.bgmEl.play().catch(() => {});
      }
    }
    return this.muted;
  }
}
