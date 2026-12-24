/**
 * Adaptive Procedural Cozy WebAudio Soundscape:
 * - Warm pastoral Palia harp/marimba chord progressions
 * - Live Weather Audio: Cozy soft Rain noise bed + occasional distant thunder rumble,
 *   delicate Winter snow chimes, gentle breeze!
 * - Surface-aware footsteps (grass, oak wood, cobblestone, crunchy snow!)
 * - Wildlife SFX: soft Chicken clucks, happy Chapaa/Deer chirps!
 * - Fishing splash, reel fanfare, page turns, glider swoop, dialogue & gift chimes!
 */
export class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
    this.rainGain = null;
    this.ambientTimer = null;
    this.weatherMode = 'sunny';
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.34;
    this.masterGain.connect(this.ctx.destination);

    this._setupRainBed();
    this._startAmbientLoop();
  }

  _setupRainBed() {
    // Looping warm brown/pink-filtered rainfall ambience
    const len = this.ctx.sampleRate * 3;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.08 * w) / 1.08;
      data[i] = last * 2.4;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.65;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;
    src.connect(filter);
    filter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    src.start();
  }

  setWeather(weatherId) {
    this.weatherMode = weatherId;
    if (!this.ctx || !this.rainGain) return;
    const targetRain = weatherId === 'rain' ? 0.32 : weatherId === 'snow' ? 0.06 : 0.0;
    this.rainGain.gain.setTargetAtTime(targetRain, this.ctx.currentTime, 0.8);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.34, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  playTone(freq, duration = 0.45, type = 'sine', volume = 0.13, delay = 0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.024);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  _startAmbientLoop() {
    if (this.ambientTimer) return;
    const sunnyChords = [
      [293.66, 369.99, 440.0, 587.33],
      [246.94, 329.63, 369.99, 493.88],
      [196.0, 293.66, 369.99, 493.88],
      [220.0, 277.18, 329.63, 440.0],
    ];
    const winterChords = [
      [392.0, 493.88, 587.33, 783.99],
      [329.63, 440.0, 523.25, 659.25],
      [293.66, 392.0, 493.88, 587.33],
      [349.23, 440.0, 523.25, 698.46],
    ];
    let idx = 0;
    const playBar = () => {
      if (!this.ctx || this.muted) return;
      const bank = (this.weatherMode === 'snow' || this.weatherMode === 'aurora') ? winterChords : sunnyChords;
      const chord = bank[idx % bank.length];
      const wave = this.weatherMode === 'snow' ? 'sine' : 'triangle';
      chord.forEach((n, i) => {
        this.playTone(n, 2.3, wave, 0.028, i * 0.42);
      });
      if (Math.random() > 0.35) {
        const spark = chord[Math.floor(Math.random() * chord.length)] * 2;
        this.playTone(spark, 1.5, 'sine', 0.02, 1.8);
      }
      idx++;
    };
    playBar();
    this.ambientTimer = setInterval(playBar, 4800);
  }

  playFootstep(surface = 'grass', sprinting = false) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (surface === 'wood') {
      this.playTone(124 + Math.random() * 26, 0.085, 'triangle', sprinting ? 0.11 : 0.07);
      return;
    }
    const len = Math.floor(this.ctx.sampleRate * (surface === 'snow' ? 0.095 : 0.06));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = surface === 'snow' ? 2100 : surface === 'stone' ? 1450 : 880;
    const g = this.ctx.createGain();
    g.gain.value = sprinting ? 0.085 : 0.048;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  playChickenCluck() {
    if (!this.ctx || this.muted) return;
    const base = 420 + Math.random() * 90;
    this.playTone(base, 0.08, 'triangle', 0.08, 0);
    this.playTone(base * 1.25, 0.09, 'triangle', 0.075, 0.085);
    this.playTone(base * 0.92, 0.11, 'sine', 0.06, 0.17);
  }

  playAnimalChirp() {
    if (!this.ctx || this.muted) return;
    this.playTone(640, 0.12, 'sine', 0.08, 0);
    this.playTone(880, 0.18, 'triangle', 0.08, 0.09);
  }

  playSplash() {
    if (!this.ctx || this.muted) return;
    this.playTone(540, 0.18, 'sine', 0.1, 0);
    this.playTone(360, 0.25, 'sine', 0.09, 0.07);
    this.playTone(720, 0.16, 'triangle', 0.07, 0.13);
  }

  playDialogueOpen() {
    this.playTone(523.25, 0.34, 'sine', 0.11, 0);
    this.playTone(659.25, 0.44, 'triangle', 0.1, 0.07);
    this.playTone(783.99, 0.56, 'sine', 0.09, 0.14);
  }

  playPageTurn() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.15);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI) * 0.65;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1650;
    const g = this.ctx.createGain();
    g.gain.value = 0.085;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  playDiscoveryFanfare() {
    [440, 554.37, 659.25, 880].forEach((f, i) => this.playTone(f, 0.65, 'triangle', 0.12, i * 0.085));
  }

  playGiftChime() {
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => this.playTone(f, 0.48, 'sine', 0.095, i * 0.065));
  }

  playGliderOpen() {
    this.playTone(300, 0.4, 'sine', 0.095, 0);
    this.playTone(470, 0.5, 'triangle', 0.085, 0.065);
  }

  playToolAction(kind = 'mine') {
    if (kind === 'mine') {
      this.playTone(980, 0.18, 'square', 0.05, 0);
      this.playTone(1480, 0.28, 'triangle', 0.09, 0.04);
    } else if (kind === 'chop') {
      this.playTone(175, 0.15, 'triangle', 0.13, 0);
      this.playTone(115, 0.18, 'sine', 0.1, 0.03);
    } else {
      this.playTone(700, 0.22, 'sine', 0.09, 0);
      this.playTone(960, 0.28, 'triangle', 0.08, 0.06);
    }
  }

  playClick() {
    this.playTone(587.33, 0.11, 'sine', 0.07, 0);
  }
}
