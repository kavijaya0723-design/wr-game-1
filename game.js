(() => {
  'use strict';

  // =========================================================================
  // CONFIG & CONSTANTS
  // =========================================================================
  const TILE = 48;
  const MAP_W = 48;
  const MAP_H = 36;
  const WORLD_W = MAP_W * TILE;
  const WORLD_H = MAP_H * TILE;

  const TILE_TYPES = {
    GRASS: 0,
    PATH: 1,
    COBBLE: 2,
    WOOD: 3,
    SLATE: 4,
    GRAVE_DIRT: 5,
    WALL_STONE: 6,
    WALL_WOOD: 7,
    FENCE: 8,
    FOREST: 9,
    WATER: 10,
    DOOR_LOCKED: 11,
    GATE_LOCKED: 12,
    GATE_OPEN: 13
  };

  const SOLID_TILES = new Set([
    TILE_TYPES.WALL_STONE,
    TILE_TYPES.WALL_WOOD,
    TILE_TYPES.FENCE,
    TILE_TYPES.FOREST,
    TILE_TYPES.WATER,
    TILE_TYPES.DOOR_LOCKED,
    TILE_TYPES.GATE_LOCKED
  ]);

  const OPAQUE_TILES = new Set([
    TILE_TYPES.WALL_STONE,
    TILE_TYPES.WALL_WOOD,
    TILE_TYPES.FOREST,
    TILE_TYPES.DOOR_LOCKED
  ]);

  // =========================================================================
  // DOM REFERENCES
  // =========================================================================
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  const mapCanvas = document.getElementById('map-canvas');
  const mapCtx = mapCanvas.getContext('2d');

  const ui = {
    hud: document.getElementById('hud'),
    hearts: document.getElementById('hearts-display'),
    staminaBar: document.getElementById('stamina-bar'),
    oilBar: document.getElementById('oil-bar'),
    wardCount: document.getElementById('ward-count'),
    keyChip: document.getElementById('key-chip'),
    keyStatus: document.getElementById('key-status'),
    lanternChip: document.getElementById('lantern-chip'),
    lanternStatus: document.getElementById('lantern-status'),
    relicCount: document.getElementById('relic-count'),
    relicSlots: {
      chalice: document.getElementById('relic-chalice'),
      bell: document.getElementById('relic-bell'),
      effigy: document.getElementById('relic-effigy')
    },
    objective: document.getElementById('objective-strip'),
    areaBanner: document.getElementById('area-banner'),
    subtitle: document.getElementById('subtitle-box'),
    hidingBadge: document.getElementById('hiding-badge'),
    compassNeedle: document.getElementById('compass-needle'),
    compassLabel: document.getElementById('compass-label'),
    dangerPulse: document.getElementById('danger-pulse'),
    damageFlash: document.getElementById('damage-flash'),
    lightningFlash: document.getElementById('lightning-flash'),
    titleScreen: document.getElementById('title-screen'),
    noteModal: document.getElementById('note-modal'),
    noteTitle: document.getElementById('note-title'),
    noteBody: document.getElementById('note-body'),
    noteSig: document.getElementById('note-signature'),
    mapModal: document.getElementById('map-modal'),
    pauseModal: document.getElementById('pause-modal'),
    gameoverScreen: document.getElementById('gameover-screen'),
    victoryScreen: document.getElementById('victory-screen'),
    goRelics: document.getElementById('go-relics'),
    goTime: document.getElementById('go-time'),
    goNotes: document.getElementById('go-notes'),
    goReason: document.getElementById('gameover-reason'),
    vicRelics: document.getElementById('vic-relics'),
    vicTime: document.getElementById('vic-time'),
    vicNotes: document.getElementById('vic-notes'),
    btnStart: document.getElementById('btn-start'),
    btnRetry: document.getElementById('btn-retry'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnResume: document.getElementById('btn-resume'),
    btnRestartPause: document.getElementById('btn-restart-pause'),
    btnCloseNote: document.getElementById('btn-close-note'),
    btnMap: document.getElementById('btn-map'),
    btnCloseMap: document.getElementById('btn-close-map'),
    btnMute: document.getElementById('btn-mute'),
    btnPause: document.getElementById('btn-pause')
  };

  // =========================================================================
  // UTILITY FUNCTIONS
  // =========================================================================
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const lerp = (a, b, t) => a + (b - a) * t;

  function hash2D(x, y) {
    let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function tileAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return TILE_TYPES.FOREST;
    return world.tiles[ty][tx];
  }

  function isSolidPixel(px, py) {
    return SOLID_TILES.has(tileAt(Math.floor(px / TILE), Math.floor(py / TILE)));
  }

  function isOpaquePixel(px, py) {
    return OPAQUE_TILES.has(tileAt(Math.floor(px / TILE), Math.floor(py / TILE)));
  }

  function lineOfSight(x1, y1, x2, y2) {
    const d = dist(x1, y1, x2, y2);
    if (d < 4) return true;
    const steps = Math.ceil(d / 16);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (isOpaquePixel(lerp(x1, x2, t), lerp(y1, y2, t))) return false;
    }
    return true;
  }

  function angleDiff(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // =========================================================================
  // PROCEDURAL WEB AUDIO ENGINE
  // =========================================================================
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.started = false;
      this.windGain = null;
      this.droneOsc = null;
      this.heartbeatTimer = 0;
    }

    init() {
      if (this.started) {
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);
      this.started = true;
      this._startAmbience();
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
      }
      return this.muted;
    }

    _startAmbience() {
      // Filtered brown/pink noise wind loop
      const bufSize = this.ctx.sampleRate * 3;
      const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.8;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 175;
      filter.Q.value = 0.85;

      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 95;
      lfo.connect(lfoGain).connect(filter.frequency);

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.22;

      noise.connect(filter).connect(this.windGain).connect(this.master);
      noise.start();
      lfo.start();

      // Low eerie harmonic drone
      this.droneOsc = this.ctx.createOscillator();
      this.droneOsc.type = 'triangle';
      this.droneOsc.frequency.value = 46;
      const dFilter = this.ctx.createBiquadFilter();
      dFilter.type = 'lowpass';
      dFilter.frequency.value = 110;
      const dGain = this.ctx.createGain();
      dGain.gain.value = 0.08;
      this.droneOsc.connect(dFilter).connect(dGain).connect(this.master);
      this.droneOsc.start();
    }

    updateHeartbeat(dt, tension) {
      if (!this.started || this.muted || tension < 0.15) {
        this.heartbeatTimer = 0;
        return;
      }
      const interval = lerp(1.15, 0.34, tension);
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = interval;
        this._beat(0.18 + tension * 0.35, 52 + tension * 10);
        setTimeout(() => this._beat(0.12 + tension * 0.25, 44 + tension * 8), 140);
      }
    }

    _beat(vol, freq) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(28, t + 0.13);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.2);
    }

    playStep(surface, sprinting) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const dur = 0.07;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const baseFreq = surface === 'wood' ? 320 : surface === 'stone' ? 680 : 420;
      filter.frequency.value = baseFreq + (Math.random() - 0.5) * 90;
      filter.Q.value = surface === 'stone' ? 2.2 : 1.1;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(sprinting ? 0.13 : 0.065, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(filter).connect(g).connect(this.master);
      src.start(t);
    }

    playLanternClick(on) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(on ? 520 : 340, t);
      osc.frequency.exponentialRampToValueAtTime(on ? 880 : 180, t + 0.05);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.07);
    }

    playPickup() {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      [440, 660].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t + i * 0.07);
        g.gain.setValueAtTime(0.001, t + i * 0.07);
        g.gain.linearRampToValueAtTime(0.14, t + i * 0.07 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.35);
        osc.connect(g).connect(this.master);
        osc.start(t + i * 0.07);
        osc.stop(t + i * 0.07 + 0.38);
      });
    }

    playRelic() {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const chord = [220, 261.63, 329.63, 440, 659.25];
      chord.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, t + idx * 0.06);
        g.gain.setValueAtTime(0.001, t + idx * 0.06);
        g.gain.linearRampToValueAtTime(0.11, t + idx * 0.06 + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.06 + 1.8);
        osc.connect(g).connect(this.master);
        osc.start(t + idx * 0.06);
        osc.stop(t + idx * 0.06 + 1.9);
      });
    }

    playDoorUnlock() {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.linearRampToValueAtTime(68, t + 0.55);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(filter).connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.68);
    }

    playSaltWard() {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, t);
      osc.frequency.exponentialRampToValueAtTime(160, t + 0.75);
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.82);

      // Shimmer chord
      [587.33, 880, 1174.66].forEach((f) => {
        const o = this.ctx.createOscillator();
        const og = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t);
        og.gain.setValueAtTime(0.08, t);
        og.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        o.connect(og).connect(this.master);
        o.start(t);
        o.stop(t + 0.92);
      });
    }

    playAlertSting() {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      [185, 196, 261.6].forEach((f) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.62, t + 0.9);
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 620;
        filter.Q.value = 2;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.09, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
        osc.connect(filter).connect(g).connect(this.master);
        osc.start(t);
        osc.stop(t + 1.0);
      });
    }

    playDamage() {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.45);
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.52);

      // Harsh screech burst
      const s = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      s.type = 'square';
      s.frequency.setValueAtTime(640, t);
      s.frequency.exponentialRampToValueAtTime(180, t + 0.25);
      sg.gain.setValueAtTime(0.11, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      s.connect(sg).connect(this.master);
      s.start(t);
      s.stop(t + 0.3);
    }

    playThunder() {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const dur = 2.2;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.04 * w) / 1.04;
        data[i] = last * 4.5 * Math.exp(-i / (this.ctx.sampleRate * 0.9));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.42, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter).connect(g).connect(this.master);
      src.start(t);
    }

    playVictory() {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const notes = [261.63, 329.63, 392.0, 523.25, 659.25];
      notes.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t + i * 0.14);
        g.gain.setValueAtTime(0.001, t + i * 0.14);
        g.gain.linearRampToValueAtTime(0.14, t + i * 0.14 + 0.1);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.14 + 2.8);
        osc.connect(g).connect(this.master);
        osc.start(t + i * 0.14);
        osc.stop(t + i * 0.14 + 2.9);
      });
    }
  }

  const audio = new AudioEngine();

  // =========================================================================
  // PROCEDURAL TILE TEXTURE CACHE
  // =========================================================================
  const tileSprites = {};

  function buildTileSprites() {
    const mk = (drawFn) => {
      const c = document.createElement('canvas');
      c.width = TILE;
      c.height = TILE;
      drawFn(c.getContext('2d'));
      return c;
    };

    tileSprites.grass = [0, 1, 2].map((variant) => mk((g) => {
      g.fillStyle = variant === 0 ? '#18241d' : variant === 1 ? '#1a271f' : '#16211b';
      g.fillRect(0, 0, TILE, TILE);
      for (let i = 0; i < 24; i++) {
        const x = hash2D(i + variant * 13, 3.1) * TILE;
        const y = hash2D(7.3, i + variant * 17) * TILE;
        g.fillStyle = i % 2 === 0 ? 'rgba(42, 62, 46, 0.45)' : 'rgba(9, 15, 11, 0.45)';
        g.fillRect(x, y, 2, 4);
      }
      if (variant === 2) {
        g.fillStyle = 'rgba(72, 92, 62, 0.25)';
        g.beginPath();
        g.arc(14, 30, 6, 0, Math.PI * 2);
        g.fill();
      }
    }));

    tileSprites.path = mk((g) => {
      g.fillStyle = '#2d261f';
      g.fillRect(0, 0, TILE, TILE);
      for (let i = 0; i < 32; i++) {
        const x = hash2D(i * 2.1, 9.7) * TILE;
        const y = hash2D(4.4, i * 1.9) * TILE;
        g.fillStyle = i % 3 === 0 ? 'rgba(84, 70, 56, 0.35)' : 'rgba(18, 14, 11, 0.35)';
        g.fillRect(x, y, 3, 2);
      }
    });

    tileSprites.cobble = mk((g) => {
      g.fillStyle = '#1b1d22';
      g.fillRect(0, 0, TILE, TILE);
      const stones = [
        [2, 2, 19, 13], [24, 2, 21, 13],
        [2, 18, 12, 12], [17, 18, 28, 12],
        [2, 33, 22, 13], [27, 33, 18, 13]
      ];
      stones.forEach(([x, y, w, h], i) => {
        g.fillStyle = i % 2 === 0 ? '#32353d' : '#2c3037';
        g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(255,255,255,0.06)';
        g.fillRect(x + 1, y + 1, w - 2, 2);
      });
    });

    tileSprites.wood = mk((g) => {
      g.fillStyle = '#2d2018';
      g.fillRect(0, 0, TILE, TILE);
      for (let y = 0; y < TILE; y += 12) {
        g.fillStyle = y % 24 === 0 ? '#38271c' : '#312219';
        g.fillRect(0, y + 1, TILE, 10);
        g.fillStyle = 'rgba(0,0,0,0.45)';
        g.fillRect(0, y, TILE, 1);
        g.fillStyle = 'rgba(255,220,180,0.04)';
        g.fillRect(0, y + 2, TILE, 1);
      }
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(18, 0, 1, 24);
      g.fillRect(36, 24, 1, 24);
    });

    tileSprites.slate = mk((g) => {
      g.fillStyle = '#20242c';
      g.fillRect(0, 0, TILE, TILE);
      g.strokeStyle = 'rgba(10, 12, 16, 0.7)';
      g.lineWidth = 2;
      g.strokeRect(1, 1, TILE / 2 - 2, TILE / 2 - 2);
      g.strokeRect(TILE / 2 + 1, 1, TILE / 2 - 2, TILE / 2 - 2);
      g.strokeRect(1, TILE / 2 + 1, TILE / 2 - 2, TILE / 2 - 2);
      g.strokeRect(TILE / 2 + 1, TILE / 2 + 1, TILE / 2 - 2, TILE / 2 - 2);
      g.fillStyle = 'rgba(160, 180, 210, 0.05)';
      g.fillRect(3, 3, 18, 4);
      g.fillRect(27, 27, 16, 4);
    });

    tileSprites.graveDirt = mk((g) => {
      g.fillStyle = '#1b1d1c';
      g.fillRect(0, 0, TILE, TILE);
      for (let i = 0; i < 20; i++) {
        g.fillStyle = i % 2 === 0 ? 'rgba(54, 62, 58, 0.35)' : 'rgba(8, 10, 10, 0.4)';
        g.fillRect(hash2D(i, 5) * TILE, hash2D(3, i) * TILE, 4, 3);
      }
    });

    tileSprites.wallStone = mk((g) => {
      g.fillStyle = '#1c1e24';
      g.fillRect(0, 0, TILE, TILE);
      // Top cap
      g.fillStyle = '#363943';
      g.fillRect(0, 0, TILE, 26);
      // Brick courses on south face
      g.fillStyle = '#252831';
      g.fillRect(0, 26, TILE, 22);
      g.strokeStyle = 'rgba(0,0,0,0.55)';
      g.lineWidth = 1.5;
      g.strokeRect(1, 26, 22, 11);
      g.strokeRect(23, 26, 24, 11);
      g.strokeRect(1, 37, 14, 10);
      g.strokeRect(15, 37, 22, 10);
      g.fillStyle = 'rgba(200, 215, 240, 0.08)';
      g.fillRect(0, 0, TILE, 3);
    });

    tileSprites.wallWood = mk((g) => {
      g.fillStyle = '#2a1d14';
      g.fillRect(0, 0, TILE, TILE);
      g.fillStyle = '#402c1e';
      g.fillRect(0, 0, TILE, 22);
      for (let x = 0; x < TILE; x += 8) {
        g.fillStyle = x % 16 === 0 ? '#332216' : '#2a1c12';
        g.fillRect(x, 22, 7, 26);
      }
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(0, 21, TILE, 2);
      g.fillStyle = 'rgba(255, 210, 165, 0.07)';
      g.fillRect(0, 0, TILE, 3);
    });

    tileSprites.forest = mk((g) => {
      g.fillStyle = '#0e1511';
      g.fillRect(0, 0, TILE, TILE);
      g.fillStyle = '#0b120e';
      g.beginPath();
      g.arc(24, 24, 22, 0, Math.PI * 2);
      g.fill();
    });
  }

  // =========================================================================
  // WORLD DATA & MAP BUILDER
  // =========================================================================
  const ZONES = [
    { name: 'Village Square', x: 18, y: 12, w: 12, h: 10 },
    { name: 'Old Manor', x: 4, y: 7, w: 11, h: 12 },
    { name: 'Forgotten Chapel', x: 33, y: 7, w: 11, h: 13 },
    { name: 'Abandoned Well', x: 12, y: 23, w: 11, h: 9 },
    { name: 'Cursed Cemetery', x: 30, y: 22, w: 14, h: 11 },
    { name: 'Sealed North Gate', x: 20, y: 1, w: 8, h: 5 }
  ];

  const world = {
    tiles: [],
    props: [],        // decorative trees, tombstones, pews, tables, etc.
    braziers: [],     // flickering safe light sources
    pickups: [],      // relics, key, oil, wards
    notes: [],        // lore notes
    hidingSpots: [],  // wardrobes, ivy hedges
    wisps: [],        // eerie floating wisps
    gatePos: { x: 24 * TILE, y: 3.5 * TILE },
    chapelDoorTiles: [],
    gateTiles: [],
    patrolPoints: []
  };

  function buildWorld() {
    world.tiles = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(TILE_TYPES.GRASS));
    world.props = [];
    world.braziers = [];
    world.pickups = [];
    world.notes = [];
    world.hidingSpots = [];
    world.wisps = [];
    world.chapelDoorTiles = [];
    world.gateTiles = [];

    const fillRect = (x, y, w, h, t) => {
      for (let ty = y; ty < y + h; ty++) {
        for (let tx = x; tx < x + w; tx++) {
          if (tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H) world.tiles[ty][tx] = t;
        }
      }
    };

    const wallBox = (x, y, w, h, wallT, floorT) => {
      fillRect(x, y, w, h, floorT);
      for (let tx = x; tx < x + w; tx++) {
        world.tiles[y][tx] = wallT;
        world.tiles[y + h - 1][tx] = wallT;
      }
      for (let ty = y; ty < y + h; ty++) {
        world.tiles[ty][x] = wallT;
        world.tiles[ty][x + w - 1] = wallT;
      }
    };

    // 1. Forest border perimeter
    fillRect(0, 0, MAP_W, 2, TILE_TYPES.FOREST);
    fillRect(0, MAP_H - 2, MAP_W, 2, TILE_TYPES.FOREST);
    fillRect(0, 0, 2, MAP_H, TILE_TYPES.FOREST);
    fillRect(MAP_W - 2, 0, 2, MAP_H, TILE_TYPES.FOREST);

    // Rounded thick corners
    fillRect(2, 2, 2, 3, TILE_TYPES.FOREST);
    fillRect(MAP_W - 4, 2, 2, 3, TILE_TYPES.FOREST);
    fillRect(2, MAP_H - 5, 3, 3, TILE_TYPES.FOREST);
    fillRect(MAP_W - 5, MAP_H - 5, 3, 3, TILE_TYPES.FOREST);

    // Stone north wall flanking the Sealed Gate
    fillRect(16, 2, 6, 1, TILE_TYPES.WALL_STONE);
    fillRect(26, 2, 6, 1, TILE_TYPES.WALL_STONE);
    fillRect(22, 2, 4, 1, TILE_TYPES.GATE_LOCKED);
    for (let tx = 22; tx <= 25; tx++) {
      world.gateTiles.push({ tx, ty: 2 });
    }
    fillRect(22, 0, 4, 2, TILE_TYPES.PATH);

    // 2. Cobblestone Village Square & Connecting Roads
    fillRect(20, 14, 8, 6, TILE_TYPES.COBBLE);
    fillRect(22, 3, 4, 11, TILE_TYPES.COBBLE);   // North road to Gate
    fillRect(14, 15, 6, 2, TILE_TYPES.PATH);     // West road to Manor
    fillRect(28, 15, 6, 2, TILE_TYPES.PATH);     // East road to Chapel
    fillRect(23, 20, 2, 8, TILE_TYPES.PATH);     // South spine road
    fillRect(17, 26, 14, 2, TILE_TYPES.PATH);    // South crossroad Well <-> Cemetery
    fillRect(36, 19, 2, 5, TILE_TYPES.PATH);     // Chapel <-> Cemetery path

    // 3. Old Manor (West)
    wallBox(5, 8, 10, 10, TILE_TYPES.WALL_WOOD, TILE_TYPES.WOOD);
    // Interior divider wall
    for (let ty = 9; ty < 14; ty++) world.tiles[ty][10] = TILE_TYPES.WALL_WOOD;
    // Doorways (East main door & South door)
    fillRect(14, 15, 1, 2, TILE_TYPES.WOOD);
    fillRect(9, 17, 2, 1, TILE_TYPES.WOOD);
    // Porch steps
    fillRect(14, 14, 1, 1, TILE_TYPES.COBBLE);

    // 4. Forgotten Chapel (East)
    wallBox(34, 8, 9, 11, TILE_TYPES.WALL_STONE, TILE_TYPES.SLATE);
    // Locked main South door
    fillRect(37, 18, 2, 1, TILE_TYPES.DOOR_LOCKED);
    world.chapelDoorTiles.push({ tx: 37, ty: 18 }, { tx: 38, ty: 18 });
    // Narrow west doorway? No — keep Chapel locked behind Rusted Key!
    // Add a second locked arch note feel by giving path straight to the door
    fillRect(37, 19, 2, 2, TILE_TYPES.COBBLE);
    fillRect(34, 15, 1, 2, TILE_TYPES.WALL_STONE); // solid stone wall with stained window prop

    // 5. Abandoned Well & Ruined Cottage (Southwest)
    fillRect(14, 24, 7, 6, TILE_TYPES.PATH);
    wallBox(6, 24, 6, 6, TILE_TYPES.WALL_WOOD, TILE_TYPES.WOOD);
    fillRect(11, 26, 1, 2, TILE_TYPES.WOOD); // East doorway

    // 6. Cursed Cemetery (Southeast)
    fillRect(31, 23, 12, 9, TILE_TYPES.GRAVE_DIRT);
    // Iron fence border with wide open gates on North & West
    for (let tx = 31; tx < 43; tx++) {
      if (tx !== 36 && tx !== 37) world.tiles[23][tx] = TILE_TYPES.FENCE;
      world.tiles[31][tx] = TILE_TYPES.FENCE;
    }
    for (let ty = 23; ty < 32; ty++) {
      if (ty !== 26 && ty !== 27) world.tiles[ty][31] = TILE_TYPES.FENCE;
      world.tiles[ty][42] = TILE_TYPES.FENCE;
    }

    // 7. Decorative Props
    // Forest trees along edges & scenic clearings
    const addTree = (tx, ty, dead = true, scale = 1) => {
      world.props.push({ type: dead ? 'dead_tree' : 'pine_tree', x: (tx + 0.5) * TILE, y: (ty + 0.8) * TILE, scale });
    };

    for (let tx = 2; tx < MAP_W - 2; tx += 3) {
      if (tx < 20 || tx > 27) addTree(tx, 1, true, 1.05 + hash2D(tx, 1) * 0.25);
      addTree(tx, MAP_H - 2, false, 1.05 + hash2D(tx, 9) * 0.25);
    }
    for (let ty = 4; ty < MAP_H - 3; ty += 3) {
      addTree(1, ty, ty % 2 === 0, 1.1);
      addTree(MAP_W - 2, ty, ty % 2 === 1, 1.1);
    }
    // Scenic village trees (not blocking roads or buildings)
    [
      [17, 6], [19, 9], [28, 6], [30, 10], [18, 21], [28, 21],
      [4, 21], [10, 4], [29, 28], [44, 6], [16, 12], [26, 29]
    ].forEach(([tx, ty], i) => addTree(tx, ty, i % 3 !== 0, 0.92 + hash2D(tx, ty) * 0.25));

    // Square dry fountain
    world.props.push({ type: 'fountain', x: 24 * TILE, y: 16.5 * TILE, r: 34 });

    // Manor interior furniture
    world.props.push({ type: 'table', x: 12.2 * TILE, y: 12 * TILE });
    world.props.push({ type: 'bookshelf', x: 6.5 * TILE, y: 9.2 * TILE });
    world.props.push({ type: 'fireplace', x: 7.5 * TILE, y: 8.9 * TILE });

    // Chapel pews & altar
    for (let r = 0; r < 3; r++) {
      world.props.push({ type: 'pew', x: 36.2 * TILE, y: (12.8 + r * 1.45) * TILE });
      world.props.push({ type: 'pew', x: 40.2 * TILE, y: (12.8 + r * 1.45) * TILE });
    }
    world.props.push({ type: 'altar', x: 38.5 * TILE, y: 10.2 * TILE });

    // Well
    world.props.push({ type: 'well', x: 17.5 * TILE, y: 27 * TILE });

    // Cemetery tombstones & bone altar
    const graves = [
      [33, 25], [35, 25], [39, 25], [41, 25],
      [33, 28], [35, 29], [39, 29], [41, 28],
      [34, 30], [40, 30]
    ];
    graves.forEach(([tx, ty], i) => {
      world.props.push({
        type: 'tombstone',
        x: (tx + 0.5) * TILE,
        y: (ty + 0.65) * TILE,
        tilt: (hash2D(tx, ty) - 0.5) * 0.24,
        cross: i % 3 === 0
      });
    });
    world.props.push({ type: 'bone_altar', x: 37.5 * TILE, y: 27.6 * TILE });

    // 8. Flickering Braziers (Safe Zones — Wraith fears sanctified fire!)
    const addBrazier = (tx, ty, radius = 155, safe = true, color = '#f0a243') => {
      world.braziers.push({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, radius, safe, color, phase: Math.random() * 10 });
    };
    addBrazier(23.5, 17.5, 195, true);    // Village Square main campfire brazier
    addBrazier(21, 3.2, 130, true);       // North Gate left
    addBrazier(26, 3.2, 130, true);       // North Gate right
    addBrazier(15.5, 15.8, 125, false);   // Manor porch lamp
    addBrazier(36.3, 19.2, 120, false);   // Chapel entrance left
    addBrazier(39.7, 19.2, 120, false);   // Chapel entrance right
    addBrazier(16, 25.5, 155, true);      // Abandoned Well safe brazier
    addBrazier(7.5, 9.5, 130, false, '#ff8d3b');     // Manor hearth glow
    addBrazier(38, 10.2, 160, false, '#ffd584');     // Chapel altar candles
    addBrazier(37, 27.6, 145, false, '#7ad0e0');     // Cemetery spirit brazier

    // 9. Hiding Spots (Wardrobes & Dense Ivy Hedges)
    world.hidingSpots.push(
      { id: 'hide_manor', kind: 'wardrobe', label: 'Oak Wardrobe', x: 13.1 * TILE, y: 9.4 * TILE },
      { id: 'hide_cottage', kind: 'wardrobe', label: 'Dusty Closet', x: 7.4 * TILE, y: 25.4 * TILE },
      { id: 'hide_square', kind: 'hedge', label: 'Dark Ivy Hedge', x: 20.6 * TILE, y: 12.6 * TILE },
      { id: 'hide_chapel_out', kind: 'hedge', label: 'Overgrown Hedge', x: 32.4 * TILE, y: 18.6 * TILE },
      { id: 'hide_cemetery', kind: 'hedge', label: 'Crypt Bush', x: 32.2 * TILE, y: 29.8 * TILE }
    );

    // 10. Pickups (3 Relics + Rusted Key + Oil Flasks + Salt Wards)
    world.pickups.push(
      // Relics
      { id: 'chalice', kind: 'relic', name: 'Silver Chalice', x: 7.5 * TILE, y: 11.4 * TILE, collected: false, color: '#e8d08e', glyph: '♆' },
      { id: 'bell', kind: 'relic', name: 'Sacred Bell', x: 38.5 * TILE, y: 11.4 * TILE, collected: false, color: '#f2c86b', glyph: '⍥' },
      { id: 'effigy', kind: 'relic', name: 'Bone Effigy', x: 37.5 * TILE, y: 26.8 * TILE, collected: false, color: '#9ee4ee', glyph: '☠' },

      // Chapel Key near Abandoned Well
      { id: 'chapel_key', kind: 'key', name: 'Rusted Chapel Key', x: 19.1 * TILE, y: 27.6 * TILE, collected: false, color: '#f5d061' },

      // Oil Flasks
      { id: 'oil_1', kind: 'oil', name: 'Lantern Oil', x: 26.4 * TILE, y: 14.6 * TILE, collected: false },
      { id: 'oil_2', kind: 'oil', name: 'Lantern Oil', x: 12.6 * TILE, y: 14.6 * TILE, collected: false },
      { id: 'oil_3', kind: 'oil', name: 'Lantern Oil', x: 9.2 * TILE, y: 27.5 * TILE, collected: false },
      { id: 'oil_4', kind: 'oil', name: 'Lantern Oil', x: 40.6 * TILE, y: 16.5 * TILE, collected: false },
      { id: 'oil_5', kind: 'oil', name: 'Lantern Oil', x: 34.4 * TILE, y: 26.4 * TILE, collected: false },

      // Salt Wards
      { id: 'ward_1', kind: 'ward', name: 'Salt Ward', x: 11.8 * TILE, y: 10.6 * TILE, collected: false },
      { id: 'ward_2', kind: 'ward', name: 'Salt Ward', x: 35.6 * TILE, y: 10.4 * TILE, collected: false },
      { id: 'ward_3', kind: 'ward', name: 'Salt Ward', x: 40.8 * TILE, y: 29.8 * TILE, collected: false }
    );

    // 11. Lore Notes
    world.notes.push(
      {
        id: 'note_square',
        x: 22.1 * TILE, y: 15.2 * TILE, read: false,
        title: 'Watchman’s Notice',
        body: 'The iron gate seals itself whenever the bell tolls twelve. Only three relics can shatter the iron curse: the Silver Chalice from the Old Manor, the Sacred Bell inside the Chapel, and the Bone Effigy buried in the Cemetery. Keep to the lit braziers — the Hollow Wraith despises sacred flame.',
        sig: '— Night Watchman Thomas, Oct 1894'
      },
      {
        id: 'note_manor',
        x: 11.4 * TILE, y: 13.0 * TILE, read: false,
        title: 'Lady Blackwood’s Diary',
        body: 'My husband locked the Chalice in the west parlor before the fog swallowed the lane. Tonight I heard tall footsteps scraping past the floorboards. When I snuffed the lantern, it wandered right past my wardrobe. Extinguish your light if you hear the heartbeat...',
        sig: '— Evelyn Blackwood'
      },
      {
        id: 'note_well',
        x: 15.4 * TILE, y: 27.6 * TILE, read: false,
        title: 'The Caretaker’s Warning',
        body: 'Father Alder barred the Chapel doors before he vanished. In his haste, he dropped the Rusted Chapel Key beside the stone well. If you carry Salt Wards, cast one when the Wraith closes in — pale salt burns its shadow.',
        sig: '— Old Martin, Groundskeeper'
      },
      {
        id: 'note_cemetery',
        x: 34.4 * TILE, y: 24.4 * TILE, read: false,
        title: 'Gravedigger’s Epitaph',
        body: 'Each relic torn from Oakhaven wakes the curse a little more. The mist thickens, the sky bleeds, and the Wraith remembers how to run. Do not linger once you hold all three — sprint straight for the North Gate.',
        sig: '— Carved on a cracked slate'
      }
    );

    // 12. Eerie Floating Wisps
    for (let i = 0; i < 18; i++) {
      const inGrave = i < 8;
      world.wisps.push({
        x: inGrave ? (32 + Math.random() * 10) * TILE : (5 + Math.random() * 38) * TILE,
        y: inGrave ? (24 + Math.random() * 7) * TILE : (5 + Math.random() * 26) * TILE,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 0.6,
        color: inGrave ? '114, 214, 228' : '240, 198, 120',
        size: inGrave ? 3.5 : 2.3
      });
    }

    // 13. Wraith Patrol Waypoints
    world.patrolPoints = [
      { x: 24 * TILE, y: 8.5 * TILE },
      { x: 17 * TILE, y: 15.5 * TILE },
      { x: 11 * TILE, y: 15.8 * TILE },
      { x: 24 * TILE, y: 22.5 * TILE },
      { x: 20 * TILE, y: 26.8 * TILE },
      { x: 30 * TILE, y: 26.8 * TILE },
      { x: 36 * TILE, y: 24.8 * TILE },
      { x: 31 * TILE, y: 16 * TILE },
      { x: 38 * TILE, y: 20.5 * TILE }
    ];
  }

  // =========================================================================
  // GAME STATE
  // =========================================================================
  const keys = {};
  const mouse = { x: 0, y: 0, moved: false };

  let mode = 'title'; // 'title' | 'playing' | 'paused' | 'note' | 'map' | 'gameover' | 'victory'
  let elapsed = 0;
  let globalTime = 0;
  let currentZone = '';
  let subtitleTimer = 0;
  let shakeTime = 0;
  let shakeMag = 0;
  let lightningAlpha = 0;
  let lightningTimer = 11;
  let thunderDelay = -1;
  let stepTimer = 0;
  let hitFlashAlpha = 0;
  let wardRings = [];
  let particles = [];
  let fogBands = [];

  const camera = { x: 24 * TILE, y: 17 * TILE, viewX: 0, viewY: 0 };
  let lastRenderedHp = -1;

  const player = {
    x: 24 * TILE,
    y: 18.6 * TILE,
    r: 13,
    angle: -Math.PI / 2,
    hp: 3,
    maxHp: 3,
    stamina: 100,
    oil: 100,
    lanternOn: true,
    wards: 2,
    hasKey: false,
    relics: new Set(),
    notesRead: new Set(),
    hiding: null,
    invuln: 0,
    sprinting: false,
    moving: false,
    stepPhase: 0,
    wardCooldown: 0
  };

  const wraith = {
    x: 33 * TILE,
    y: 25 * TILE,
    r: 15,
    angle: 0,
    state: 'PATROL', // 'PATROL' | 'INVESTIGATE' | 'CHASE' | 'STUNNED' | 'RETREAT'
    patrolIdx: 0,
    targetX: 24 * TILE,
    targetY: 22 * TILE,
    stateTimer: 0,
    stunTimer: 0,
    alertPlayed: false,
    hoverPhase: 0,
    lastKnownPlayerSeen: 0
  };

  function initAtmosphere() {
    particles = [];
    for (let i = 0; i < 65; i++) {
      particles.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        vx: (Math.random() - 0.5) * 16,
        vy: -6 - Math.random() * 14,
        r: 1 + Math.random() * 1.8,
        a: 0.18 + Math.random() * 0.42
      });
    }
    fogBands = [];
    for (let i = 0; i < 14; i++) {
      fogBands.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        w: 260 + Math.random() * 240,
        h: 70 + Math.random() * 60,
        speed: 8 + Math.random() * 16,
        a: 0.04 + Math.random() * 0.045
      });
    }
  }

  function resetGame() {
    buildWorld();
    elapsed = 0;
    currentZone = '';
    subtitleTimer = 0;
    shakeTime = 0;
    hitFlashAlpha = 0;
    lightningAlpha = 0;
    lightningTimer = 9 + Math.random() * 8;
    thunderDelay = -1;
    wardRings = [];

    player.x = 24 * TILE;
    player.y = 18.6 * TILE;
    player.angle = -Math.PI / 2;
    player.hp = 3;
    player.stamina = 100;
    player.oil = 100;
    player.lanternOn = true;
    player.wards = 2;
    player.hasKey = false;
    player.relics.clear();
    player.notesRead.clear();
    player.hiding = null;
    player.invuln = 0;
    player.wardCooldown = 0;

    wraith.x = 34 * TILE;
    wraith.y = 26 * TILE;
    wraith.state = 'PATROL';
    wraith.patrolIdx = 4;
    wraith.stunTimer = 0;
    wraith.stateTimer = 0;
    wraith.alertPlayed = false;

    camera.x = player.x;
    camera.y = player.y;

    updateHUD();
    showSubtitle('Midnight in Oakhaven. Claim the 3 Cursed Relics and shatter the seal at the North Gate.', 6.5);
  }

  // =========================================================================
  // UI HELPERS
  // =========================================================================
  function showSubtitle(text, duration = 4.2) {
    ui.subtitle.textContent = text;
    ui.subtitle.classList.remove('hidden');
    subtitleTimer = duration;
  }

  function triggerAreaBanner(name) {
    ui.areaBanner.textContent = name;
    ui.areaBanner.classList.remove('hidden');
    ui.areaBanner.style.animation = 'none';
    void ui.areaBanner.offsetWidth;
    ui.areaBanner.style.animation = '';
  }

  function setShake(duration, mag) {
    shakeTime = Math.max(shakeTime, duration);
    shakeMag = Math.max(shakeMag, mag);
  }

  function updateHUD() {
    // Hearts (only rebuild DOM when HP changes)
    if (lastRenderedHp !== player.hp) {
      lastRenderedHp = player.hp;
      let hHtml = '';
      for (let i = 0; i < player.maxHp; i++) {
        hHtml += `<span class="heart ${i < player.hp ? '' : 'empty'}">♥</span>`;
      }
      ui.hearts.innerHTML = hHtml;
    }

    ui.staminaBar.style.width = `${clamp(player.stamina, 0, 100)}%`;
    ui.oilBar.style.width = `${clamp(player.oil, 0, 100)}%`;
    ui.oilBar.classList.toggle('low', player.oil < 25);

    ui.wardCount.textContent = String(player.wards);
    ui.keyChip.classList.toggle('locked', !player.hasKey);
    ui.keyChip.classList.toggle('active', player.hasKey);
    ui.keyStatus.textContent = player.hasKey ? 'Chapel Key' : 'No Key';

    ui.lanternChip.classList.toggle('active', player.lanternOn && player.oil > 0);
    ui.lanternStatus.textContent = player.oil <= 0 ? 'EMPTY' : player.lanternOn ? 'ON' : 'OFF';

    const rc = player.relics.size;
    ui.relicCount.textContent = `${rc} / 3`;
    ui.relicSlots.chalice.classList.toggle('found', player.relics.has('chalice'));
    ui.relicSlots.bell.classList.toggle('found', player.relics.has('bell'));
    ui.relicSlots.effigy.classList.toggle('found', player.relics.has('effigy'));

    ui.hidingBadge.classList.toggle('hidden', !player.hiding);

    if (rc >= 3) {
      ui.objective.textContent = 'All 3 Relics gathered! Escape through the North Gate!';
    } else {
      ui.objective.textContent = `Find the Cursed Relics (${rc}/3) — ${player.hasKey ? 'Unlock the Chapel' : 'Search Manor, Well & Cemetery'}.`;
    }
  }

  function updateCompass() {
    let target = world.gatePos;
    let label = 'North Gate';

    if (player.relics.size < 3) {
      let best = Infinity;
      world.pickups.forEach((p) => {
        if (p.collected) return;
        if (p.kind === 'relic') {
          const d = dist(player.x, player.y, p.x, p.y);
          if (d < best) {
            best = d;
            target = p;
            label = p.name;
          }
        }
      });
      // If nearest relic is Sacred Bell and player doesn't have the Chapel key yet, point to key!
      if (target && target.id === 'bell' && !player.hasKey) {
        const keyPickup = world.pickups.find((p) => p.id === 'chapel_key' && !p.collected);
        if (keyPickup) {
          target = keyPickup;
          label = 'Chapel Key';
        }
      }
    }

    const ang = Math.atan2(target.y - player.y, target.x - player.x) + Math.PI / 2;
    ui.compassNeedle.style.transform = `translate(-50%, -100%) rotate(${ang}rad)`;
    ui.compassLabel.textContent = label;
  }

  function drawMiniMap() {
    const mw = mapCanvas.width;
    const mh = mapCanvas.height;
    const sx = mw / MAP_W;
    const sy = mh / MAP_H;

    mapCtx.fillStyle = '#12100d';
    mapCtx.fillRect(0, 0, mw, mh);

    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const t = world.tiles[ty][tx];
        if (t === TILE_TYPES.FOREST) mapCtx.fillStyle = '#0e1711';
        else if (t === TILE_TYPES.GRASS) mapCtx.fillStyle = '#1d271e';
        else if (t === TILE_TYPES.PATH || t === TILE_TYPES.COBBLE) mapCtx.fillStyle = '#3d352a';
        else if (t === TILE_TYPES.WOOD) mapCtx.fillStyle = '#4c3626';
        else if (t === TILE_TYPES.SLATE) mapCtx.fillStyle = '#2d333d';
        else if (t === TILE_TYPES.GRAVE_DIRT) mapCtx.fillStyle = '#242725';
        else if (t === TILE_TYPES.WALL_STONE || t === TILE_TYPES.WALL_WOOD) mapCtx.fillStyle = '#6f6556';
        else if (t === TILE_TYPES.FENCE) mapCtx.fillStyle = '#4d4c49';
        else if (t === TILE_TYPES.DOOR_LOCKED) mapCtx.fillStyle = '#d19b3d';
        else if (t === TILE_TYPES.GATE_LOCKED) mapCtx.fillStyle = '#72c4d4';
        else if (t === TILE_TYPES.GATE_OPEN) mapCtx.fillStyle = '#a6f2e2';
        mapCtx.fillRect(tx * sx, ty * sy, Math.ceil(sx), Math.ceil(sy));
      }
    }

    // Labels
    mapCtx.fillStyle = 'rgba(232, 220, 194, 0.78)';
    mapCtx.font = 'bold 11px Georgia, serif';
    mapCtx.textAlign = 'center';
    mapCtx.fillText('OLD MANOR', 10 * sx, 13 * sy);
    mapCtx.fillText('CHAPEL', 38.5 * sx, 14 * sy);
    mapCtx.fillText('SQUARE', 24 * sx, 17 * sy);
    mapCtx.fillText('WELL', 17.5 * sx, 26 * sy);
    mapCtx.fillText('CEMETERY', 37 * sx, 29 * sy);
    mapCtx.fillText('NORTH GATE', 24 * sx, 1.4 * sy);

    // Safe braziers
    world.braziers.forEach((b) => {
      if (!b.safe) return;
      mapCtx.fillStyle = '#f08a3b';
      mapCtx.beginPath();
      mapCtx.arc((b.x / TILE) * sx, (b.y / TILE) * sy, 4, 0, Math.PI * 2);
      mapCtx.fill();
    });

    // Hiding spots
    world.hidingSpots.forEach((h) => {
      mapCtx.fillStyle = '#6b9e78';
      mapCtx.fillRect((h.x / TILE) * sx - 3, (h.y / TILE) * sy - 3, 6, 6);
    });

    // Uncollected relics & key
    world.pickups.forEach((p) => {
      if (p.collected) return;
      if (p.kind === 'relic') {
        mapCtx.fillStyle = '#e5c16c';
        mapCtx.beginPath();
        mapCtx.arc((p.x / TILE) * sx, (p.y / TILE) * sy, 5.5, 0, Math.PI * 2);
        mapCtx.fill();
      } else if (p.kind === 'key') {
        mapCtx.fillStyle = '#ffe07d';
        mapCtx.beginPath();
        mapCtx.arc((p.x / TILE) * sx, (p.y / TILE) * sy, 4, 0, Math.PI * 2);
        mapCtx.fill();
      }
    });

    // Gate marker
    mapCtx.fillStyle = '#72c4d4';
    mapCtx.beginPath();
    mapCtx.arc(24 * sx, 2.5 * sy, 5, 0, Math.PI * 2);
    mapCtx.fill();

    // Player marker
    mapCtx.fillStyle = '#ffffff';
    mapCtx.beginPath();
    mapCtx.arc((player.x / TILE) * sx, (player.y / TILE) * sy, 4.5, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.strokeStyle = '#000';
    mapCtx.lineWidth = 1.5;
    mapCtx.stroke();
  }

  // =========================================================================
  // COLLISION & MOVEMENT
  // =========================================================================
  function moveWithCollisions(ent, dx, dy) {
    const r = ent.r;
    const test = (nx, ny) => (
      !isSolidPixel(nx - r, ny - r) &&
      !isSolidPixel(nx + r, ny - r) &&
      !isSolidPixel(nx - r, ny + r) &&
      !isSolidPixel(nx + r, ny + r)
    );
    if (test(ent.x + dx, ent.y)) ent.x += dx;
    if (test(ent.x, ent.y + dy)) ent.y += dy;
  }

  function surfaceUnder(x, y) {
    const t = tileAt(Math.floor(x / TILE), Math.floor(y / TILE));
    if (t === TILE_TYPES.WOOD) return 'wood';
    if (t === TILE_TYPES.COBBLE || t === TILE_TYPES.SLATE) return 'stone';
    return 'grass';
  }

  // =========================================================================
  // INTERACTIONS & ACTIONS
  // =========================================================================
  function getNearestInteractable() {
    if (player.hiding) {
      return { kind: 'exit_hide', x: player.hiding.x, y: player.hiding.y, label: '[E] Step Out' };
    }
    const maxD = 62;
    let best = null;
    let bestD = maxD;

    const consider = (item, kind, label, x, y) => {
      const d = dist(player.x, player.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = { kind, item, label, x, y };
      }
    };

    // Pickups
    world.pickups.forEach((p) => {
      if (p.collected) return;
      consider(p, 'pickup', `[E] Take ${p.name}`, p.x, p.y);
    });

    // Notes
    world.notes.forEach((n) => {
      consider(n, 'note', `[E] Read ${n.title}`, n.x, n.y);
    });

    // Hiding spots
    world.hidingSpots.forEach((h) => {
      consider(h, 'hide', `[E] Hide in ${h.label}`, h.x, h.y);
    });

    // Locked Chapel Door
    if (world.chapelDoorTiles.length > 0) {
      const dx = 38 * TILE;
      const dy = 18.5 * TILE;
      if (dist(player.x, player.y, dx, dy) < 76) {
        consider(null, 'chapel_door', player.hasKey ? '[E] Unlock Chapel Door' : '[E] Locked — Needs Chapel Key', dx, dy);
      }
    }

    // North Gate
    if (dist(player.x, player.y, world.gatePos.x, world.gatePos.y - 24) < 88) {
      consider(
        null,
        'gate',
        player.relics.size >= 3 ? '[E] Break Curse & Escape' : `[E] Sealed (${player.relics.size}/3 Relics)`,
        world.gatePos.x,
        world.gatePos.y - 24
      );
    }

    return best;
  }

  function handleInteract() {
    if (mode === 'note') {
      closeNote();
      return;
    }
    if (mode !== 'playing') return;

    const inter = getNearestInteractable();
    if (!inter) return;

    if (inter.kind === 'exit_hide') {
      player.hiding = null;
      audio.playLanternClick(false);
      updateHUD();
      return;
    }

    if (inter.kind === 'hide') {
      player.hiding = inter.item;
      player.sprinting = false;
      audio.playLanternClick(false);
      showSubtitle(`You slip inside the ${inter.item.label}. Keep quiet until the footsteps pass.`, 3.2);
      updateHUD();
      return;
    }

    if (inter.kind === 'note') {
      const n = inter.item;
      n.read = true;
      player.notesRead.add(n.id);
      ui.noteTitle.textContent = n.title;
      ui.noteBody.textContent = n.body;
      ui.noteSig.textContent = n.sig;
      ui.noteModal.classList.remove('hidden');
      mode = 'note';
      audio.playPickup();
      return;
    }

    if (inter.kind === 'pickup') {
      const p = inter.item;
      p.collected = true;
      if (p.kind === 'relic') {
        player.relics.add(p.id);
        audio.playRelic();
        setShake(0.45, 7);
        lightningAlpha = 0.6;
        showSubtitle(`Claimed the ${p.name}! (${player.relics.size}/3) — The village trembles with rage...`, 5.0);
        if (player.relics.size === 3) {
          showSubtitle('All 3 Cursed Relics gathered! Run to the North Gate to break the seal!', 6.0);
        }
        // Wraith wakes up closer and angrier when a relic is taken!
        if (wraith.state === 'PATROL') {
          wraith.state = 'INVESTIGATE';
          wraith.targetX = p.x;
          wraith.targetY = p.y;
          wraith.stateTimer = 8;
        }
      } else if (p.kind === 'key') {
        player.hasKey = true;
        audio.playPickup();
        showSubtitle('Found the Rusted Chapel Key! The Forgotten Chapel door to the east can now be opened.', 5.0);
      } else if (p.kind === 'oil') {
        player.oil = Math.min(100, player.oil + 48);
        audio.playPickup();
        showSubtitle('Refilled Lantern Oil (+48%).', 2.8);
      } else if (p.kind === 'ward') {
        player.wards += 1;
        audio.playPickup();
        showSubtitle('Collected a Salt Ward! Press Space / Q to stun the Wraith.', 3.2);
      }
      updateHUD();
      return;
    }

    if (inter.kind === 'chapel_door') {
      if (player.hasKey) {
        world.chapelDoorTiles.forEach(({ tx, ty }) => {
          world.tiles[ty][tx] = TILE_TYPES.SLATE;
        });
        world.chapelDoorTiles = [];
        audio.playDoorUnlock();
        setShake(0.25, 4);
        showSubtitle('The Rusted Key turns with a heavy shriek. The Chapel door swings open.', 4.0);
      } else {
        audio.playLanternClick(false);
        showSubtitle('Locked tight. The Caretaker’s note mentioned a key near the Abandoned Well.', 4.2);
      }
      return;
    }

    if (inter.kind === 'gate') {
      if (player.relics.size >= 3) {
        world.gateTiles.forEach(({ tx, ty }) => {
          world.tiles[ty][tx] = TILE_TYPES.GATE_OPEN;
        });
        audio.playVictory();
        mode = 'victory';
        ui.hud.classList.add('hidden');
        ui.victoryScreen.classList.remove('hidden');
        ui.vicRelics.textContent = `${player.relics.size} / 3`;
        ui.vicTime.textContent = formatTime(elapsed);
        ui.vicNotes.textContent = `${player.notesRead.size} / ${world.notes.length}`;
      } else {
        audio.playLanternClick(false);
        showSubtitle(`Three rune locks bind the gate. You still need ${3 - player.relics.size} more Relic(s).`, 4.0);
      }
    }
  }

  function useSaltWard() {
    if (mode !== 'playing' || player.wards <= 0 || player.wardCooldown > 0 || player.hiding) return;
    player.wards -= 1;
    player.wardCooldown = 1.0;
    audio.playSaltWard();
    setShake(0.32, 6);
    wardRings.push({ x: player.x, y: player.y, r: 10, maxR: 260, a: 1 });

    const d = dist(player.x, player.y, wraith.x, wraith.y);
    if (d < 275) {
      wraith.state = 'STUNNED';
      wraith.stunTimer = 4.6;
      wraith.alertPlayed = false;
      const pushAngle = Math.atan2(wraith.y - player.y, wraith.x - player.x);
      moveWithCollisions(wraith, Math.cos(pushAngle) * 56, Math.sin(pushAngle) * 56);
      showSubtitle('The Salt Ward blasts the Wraith back into the mist!', 3.2);
    } else {
      showSubtitle('A ring of sacred salt flares into the dark.', 2.2);
    }
    updateHUD();
  }

  function closeNote() {
    ui.noteModal.classList.add('hidden');
    if (mode === 'note') mode = 'playing';
  }

  function toggleMap() {
    if (mode === 'playing') {
      mode = 'map';
      drawMiniMap();
      ui.mapModal.classList.remove('hidden');
    } else if (mode === 'map') {
      mode = 'playing';
      ui.mapModal.classList.add('hidden');
    }
  }

  function togglePause() {
    if (mode === 'playing') {
      mode = 'paused';
      ui.pauseModal.classList.remove('hidden');
    } else if (mode === 'paused') {
      mode = 'playing';
      ui.pauseModal.classList.add('hidden');
    }
  }

  // =========================================================================
  // UPDATE LOOP
  // =========================================================================
  function isInSafeZone(x, y) {
    return world.braziers.some((b) => b.safe && dist(x, y, b.x, b.y) < b.radius * 0.52);
  }

  function updatePlayer(dt) {
    if (player.invuln > 0) player.invuln -= dt;
    if (player.wardCooldown > 0) player.wardCooldown -= dt;

    if (player.hiding) {
      player.stamina = Math.min(100, player.stamina + 26 * dt);
      player.moving = false;
      if (player.lanternOn && player.oil > 0) player.oil = Math.max(0, player.oil - 0.5 * dt);
      return;
    }

    let ix = 0, iy = 0;
    if (keys['KeyW'] || keys['ArrowUp']) iy -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) iy += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) ix += 1;

    player.moving = ix !== 0 || iy !== 0;
    const wantSprint = (keys['ShiftLeft'] || keys['ShiftRight']) && player.moving && player.stamina > 4;
    player.sprinting = wantSprint;

    if (wantSprint) {
      player.stamina = Math.max(0, player.stamina - 30 * dt);
    } else {
      player.stamina = Math.min(100, player.stamina + (player.moving ? 12 : 24) * dt);
    }

    if (player.moving) {
      const len = Math.hypot(ix, iy);
      ix /= len; iy /= len;
      const speed = wantSprint ? 228 : 148;
      moveWithCollisions(player, ix * speed * dt, iy * speed * dt);

      // Walk cycle & footsteps
      player.stepPhase += dt * (wantSprint ? 13 : 8.5);
      stepTimer -= dt;
      if (stepTimer <= 0) {
        stepTimer = wantSprint ? 0.25 : 0.41;
        audio.playStep(surfaceUnder(player.x, player.y), wantSprint);
      }

      if (!mouse.moved) {
        const targetAng = Math.atan2(iy, ix);
        player.angle += angleDiff(player.angle, targetAng) * Math.min(1, dt * 11);
      }
    }

    // Aim lantern toward mouse when cursor moves (using actual clamped camera offset)
    if (mouse.moved) {
      const worldMx = camera.viewX + mouse.x;
      const worldMy = camera.viewY + mouse.y;
      const targetAng = Math.atan2(worldMy - player.y, worldMx - player.x);
      player.angle += angleDiff(player.angle, targetAng) * Math.min(1, dt * 14);
    }

    // Lantern oil drain
    if (player.lanternOn && player.oil > 0) {
      player.oil = Math.max(0, player.oil - 1.15 * dt);
      if (player.oil <= 0) {
        player.lanternOn = false;
        showSubtitle('Your lantern sputters out! Find an Oil Flask quickly...', 3.5);
      }
    }

    // Check area banner
    for (const z of ZONES) {
      const tx = player.x / TILE;
      const ty = player.y / TILE;
      if (tx >= z.x && tx <= z.x + z.w && ty >= z.y && ty <= z.y + z.h) {
        if (currentZone !== z.name) {
          currentZone = z.name;
          triggerAreaBanner(z.name);
        }
        break;
      }
    }

    // Walking straight through open North Gate triggers escape!
    if (player.relics.size >= 3 && player.y < 3.1 * TILE && player.x > 21.5 * TILE && player.x < 26.5 * TILE) {
      handleInteract();
    }
  }

  function steerWraithToward(tx, ty, speed, dt) {
    const baseAngle = Math.atan2(ty - wraith.y, tx - wraith.x);
    const candidates = [0, 0.45, -0.45, 0.95, -0.95, 1.45, -1.45, Math.PI];
    const r = wraith.r;
    const probe = (ang, d) => {
      const px = wraith.x + Math.cos(ang) * d;
      const py = wraith.y + Math.sin(ang) * d;
      return !isSolidPixel(px - r, py - r) && !isSolidPixel(px + r, py - r) &&
             !isSolidPixel(px - r, py + r) && !isSolidPixel(px + r, py + r);
    };

    let chosen = baseAngle;
    for (const off of candidates) {
      if (probe(baseAngle + off, 20)) {
        chosen = baseAngle + off;
        break;
      }
    }
    wraith.angle = chosen;
    moveWithCollisions(wraith, Math.cos(chosen) * speed * dt, Math.sin(chosen) * speed * dt);
  }

  function updateWraith(dt) {
    wraith.hoverPhase += dt * 3.1;
    const anger = player.relics.size; // 0..3 escalating horror!
    const baseSpeed = 98 + anger * 13;
    const chaseSpeed = 128 + anger * 13;

    const dToPlayer = dist(wraith.x, wraith.y, player.x, player.y);
    const playerSafe = isInSafeZone(player.x, player.y);

    // Detection range depends on lantern & sprinting & hiding
    let detectRange = player.lanternOn ? 320 : 155;
    if (player.sprinting) detectRange += 135;
    if (anger >= 2) detectRange += 40;

    const canSeePlayer = (
      !player.hiding &&
      !playerSafe &&
      dToPlayer < detectRange &&
      lineOfSight(wraith.x, wraith.y, player.x, player.y)
    );

    if (wraith.state === 'STUNNED') {
      wraith.stunTimer -= dt;
      if (wraith.stunTimer <= 0) {
        wraith.state = 'RETREAT';
        wraith.stateTimer = 4;
        const farPt = world.patrolPoints.reduce((a, b) =>
          dist(b.x, b.y, player.x, player.y) > dist(a.x, a.y, player.x, player.y) ? b : a
        );
        wraith.targetX = farPt.x;
        wraith.targetY = farPt.y;
      }
      return;
    }

    if (wraith.state === 'RETREAT') {
      wraith.stateTimer -= dt;
      steerWraithToward(wraith.targetX, wraith.targetY, baseSpeed * 1.18, dt);
      if (wraith.stateTimer <= 0 || dist(wraith.x, wraith.y, wraith.targetX, wraith.targetY) < 40) {
        wraith.state = 'PATROL';
        wraith.alertPlayed = false;
      }
      return;
    }

    if (canSeePlayer) {
      if (wraith.state !== 'CHASE' && !wraith.alertPlayed) {
        wraith.alertPlayed = true;
        audio.playAlertSting();
        setShake(0.28, 4.5);
      }
      wraith.state = 'CHASE';
      wraith.targetX = player.x;
      wraith.targetY = player.y;
      wraith.lastKnownPlayerSeen = elapsed;
    } else if (wraith.state === 'CHASE' && elapsed - wraith.lastKnownPlayerSeen > 3.8) {
      wraith.state = 'INVESTIGATE';
      wraith.stateTimer = 5.0;
      wraith.alertPlayed = false;
    } else if (wraith.state === 'PATROL' && player.sprinting && !player.hiding && !playerSafe && dToPlayer < 410) {
      // Hears sprinting footsteps
      wraith.state = 'INVESTIGATE';
      wraith.targetX = player.x;
      wraith.targetY = player.y;
      wraith.stateTimer = 5.5;
    }

    // Sanctified brazier repels wraith
    for (const b of world.braziers) {
      if (!b.safe) continue;
      const bd = dist(wraith.x, wraith.y, b.x, b.y);
      if (bd < b.radius * 0.56) {
        const push = Math.atan2(wraith.y - b.y, wraith.x - b.x);
        moveWithCollisions(wraith, Math.cos(push) * 160 * dt, Math.sin(push) * 160 * dt);
        if (wraith.state === 'CHASE' && playerSafe) {
          wraith.state = 'RETREAT';
          wraith.stateTimer = 3.2;
          const farPt = world.patrolPoints[(wraith.patrolIdx + 3) % world.patrolPoints.length];
          wraith.targetX = farPt.x;
          wraith.targetY = farPt.y;
        }
      }
    }

    if (wraith.state === 'CHASE') {
      steerWraithToward(wraith.targetX, wraith.targetY, chaseSpeed, dt);
    } else if (wraith.state === 'INVESTIGATE') {
      wraith.stateTimer -= dt;
      steerWraithToward(wraith.targetX, wraith.targetY, baseSpeed * 1.05, dt);
      if (wraith.stateTimer <= 0 || dist(wraith.x, wraith.y, wraith.targetX, wraith.targetY) < 28) {
        wraith.state = 'PATROL';
      }
    } else {
      const wp = world.patrolPoints[wraith.patrolIdx];
      steerWraithToward(wp.x, wp.y, baseSpeed, dt);
      if (dist(wraith.x, wraith.y, wp.x, wp.y) < 34) {
        wraith.patrolIdx = (wraith.patrolIdx + 1) % world.patrolPoints.length;
      }
    }

    // Catch check
    if (!player.hiding && player.invuln <= 0 && !playerSafe && dToPlayer < player.r + wraith.r + 3) {
      player.hp -= 1;
      player.invuln = 2.4;
      hitFlashAlpha = 0.95;
      setShake(0.55, 11);
      audio.playDamage();

      // Knockback player away
      const ka = Math.atan2(player.y - wraith.y, player.x - wraith.x);
      moveWithCollisions(player, Math.cos(ka) * 52, Math.sin(ka) * 52);

      // Brief retreat so damage feels fair
      wraith.state = 'STUNNED';
      wraith.stunTimer = 2.4;

      if (player.hp <= 0) {
        mode = 'gameover';
        ui.hud.classList.add('hidden');
        ui.gameoverScreen.classList.remove('hidden');
        ui.goRelics.textContent = `${player.relics.size} / 3`;
        ui.goTime.textContent = formatTime(elapsed);
        ui.goNotes.textContent = `${player.notesRead.size} / ${world.notes.length}`;
        ui.goReason.textContent = player.relics.size === 3
          ? 'So close to the North Gate... the Wraith claimed you before dawn.'
          : 'The Wraith extinguished your lantern and dragged you into the dark.';
      } else {
        showSubtitle('The Wraith tears through your spirit! Run for a lit brazier or hide!', 3.2);
      }
      updateHUD();
    }
  }

  function updateAtmosphere(dt) {
    // Floating dust / ash particles
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < 0) p.y = WORLD_H;
      if (p.x < 0) p.x = WORLD_W;
      if (p.x > WORLD_W) p.x = 0;
    }

    // Drifting fog bands
    for (const f of fogBands) {
      f.x += f.speed * dt;
      if (f.x - f.w > WORLD_W) f.x = -f.w;
    }

    // Expanding Salt Ward rings
    for (let i = wardRings.length - 1; i >= 0; i--) {
      const r = wardRings[i];
      r.r += 540 * dt;
      r.a = Math.max(0, 1 - r.r / r.maxR);
      if (r.r >= r.maxR) wardRings.splice(i, 1);
    }

    // Occasional lightning flash
    lightningTimer -= dt;
    if (lightningTimer <= 0) {
      lightningTimer = 15 + Math.random() * 14;
      lightningAlpha = 0.72;
      thunderDelay = 0.55 + Math.random() * 0.7;
    }
    if (thunderDelay >= 0) {
      thunderDelay -= dt;
      if (thunderDelay < 0) audio.playThunder();
    }
    lightningAlpha = Math.max(0, lightningAlpha - dt * 1.9);
    hitFlashAlpha = Math.max(0, hitFlashAlpha - dt * 2.1);

    ui.lightningFlash.style.opacity = String(lightningAlpha * 0.45);
    ui.damageFlash.style.opacity = String(hitFlashAlpha);

    if (subtitleTimer > 0) {
      subtitleTimer -= dt;
      if (subtitleTimer <= 0) ui.subtitle.classList.add('hidden');
    }

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
    }

    // Danger heartbeat & crimson edge pulse
    if (mode === 'playing') {
      const d = dist(player.x, player.y, wraith.x, wraith.y);
      const rawTension = clamp(1 - (d - 60) / 420, 0, 1);
      const tension = wraith.state === 'CHASE' ? Math.max(0.55, rawTension) : rawTension * 0.8;
      const pulse = Math.sin(globalTime * lerp(3, 10, tension)) * 0.5 + 0.5;
      ui.dangerPulse.style.opacity = String(tension * (0.28 + pulse * 0.45));
      audio.updateHeartbeat(dt, tension);
    } else {
      ui.dangerPulse.style.opacity = '0';
    }
  }

  // =========================================================================
  // RENDERING
  // =========================================================================
  function render() {
    const vw = canvas.clientWidth;
    const vh = canvas.clientHeight;
    if (vw === 0 || vh === 0) return;

    // Camera follow (or slow scenic orbit on title screen)
    if (mode === 'title') {
      camera.x = 24 * TILE + Math.cos(globalTime * 0.18) * 140;
      camera.y = 16.5 * TILE + Math.sin(globalTime * 0.13) * 90;
    } else {
      camera.x = lerp(camera.x, player.x, 0.14);
      camera.y = lerp(camera.y, player.y, 0.14);
    }

    let camX = clamp(camera.x - vw / 2, 0, Math.max(0, WORLD_W - vw));
    let camY = clamp(camera.y - vh / 2, 0, Math.max(0, WORLD_H - vh));
    if (WORLD_W < vw) camX = -(vw - WORLD_W) / 2;
    if (WORLD_H < vh) camY = -(vh - WORLD_H) / 2;
    camera.viewX = camX;
    camera.viewY = camY;

    if (shakeTime > 0) {
      camX += (Math.random() - 0.5) * shakeMag * 2;
      camY += (Math.random() - 0.5) * shakeMag * 2;
    }

    ctx.fillStyle = '#05070b';
    ctx.fillRect(0, 0, vw, vh);

    ctx.save();
    ctx.translate(-Math.round(camX), -Math.round(camY));

    // 1. Tiles
    const startTx = Math.max(0, Math.floor(camX / TILE) - 1);
    const endTx = Math.min(MAP_W - 1, Math.ceil((camX + vw) / TILE) + 1);
    const startTy = Math.max(0, Math.floor(camY / TILE) - 1);
    const endTy = Math.min(MAP_H - 1, Math.ceil((camY + vh) / TILE) + 1);

    for (let ty = startTy; ty <= endTy; ty++) {
      for (let tx = startTx; tx <= endTx; tx++) {
        const t = world.tiles[ty][tx];
        const px = tx * TILE;
        const py = ty * TILE;
        if (t === TILE_TYPES.GRASS) {
          const v = Math.floor(hash2D(tx, ty) * 3) % 3;
          ctx.drawImage(tileSprites.grass[v], px, py);
        } else if (t === TILE_TYPES.PATH) ctx.drawImage(tileSprites.path, px, py);
        else if (t === TILE_TYPES.COBBLE) ctx.drawImage(tileSprites.cobble, px, py);
        else if (t === TILE_TYPES.WOOD) ctx.drawImage(tileSprites.wood, px, py);
        else if (t === TILE_TYPES.SLATE) ctx.drawImage(tileSprites.slate, px, py);
        else if (t === TILE_TYPES.GRAVE_DIRT) ctx.drawImage(tileSprites.graveDirt, px, py);
        else if (t === TILE_TYPES.WALL_STONE) ctx.drawImage(tileSprites.wallStone, px, py);
        else if (t === TILE_TYPES.WALL_WOOD) ctx.drawImage(tileSprites.wallWood, px, py);
        else if (t === TILE_TYPES.FOREST) ctx.drawImage(tileSprites.forest, px, py);
        else if (t === TILE_TYPES.FENCE) {
          ctx.drawImage(tileSprites.graveDirt, px, py);
          ctx.fillStyle = '#1b1c20';
          ctx.fillRect(px, py + 20, TILE, 5);
          for (let bx = 6; bx < TILE; bx += 10) {
            ctx.fillStyle = '#33363d';
            ctx.fillRect(px + bx, py + 4, 4, 34);
          }
        } else if (t === TILE_TYPES.DOOR_LOCKED) {
          ctx.drawImage(tileSprites.slate, px, py);
          ctx.fillStyle = '#3a2214';
          ctx.fillRect(px, py + 10, TILE, 32);
          ctx.fillStyle = '#c9a14a';
          ctx.beginPath();
          ctx.arc(px + TILE / 2, py + 26, 4.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (t === TILE_TYPES.GATE_LOCKED) {
          ctx.drawImage(tileSprites.cobble, px, py);
          ctx.fillStyle = '#111419';
          for (let bx = 4; bx < TILE; bx += 11) {
            ctx.fillRect(px + bx, py + 2, 5, 42);
          }
          ctx.fillStyle = player.relics.size >= 3 ? '#72e3c8' : '#a82a34';
          ctx.fillRect(px, py + 16, TILE, 4);
        } else if (t === TILE_TYPES.GATE_OPEN) {
          ctx.drawImage(tileSprites.cobble, px, py);
        }
      }
    }

    // North Gate Rune Arch Glow
    drawGateRunes();

    // 2. Braziers safe rings (subtle warm floor circle)
    world.braziers.forEach((b) => {
      if (!b.safe) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(240, 168, 75, 0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });

    // 3. Y-Sorted Renderables (Props, Hiding Spots, Notes, Pickups, Player, Wraith)
    const drawList = [];

    world.props.forEach((p) => {
      if (p.x < camX - 100 || p.x > camX + vw + 100 || p.y < camY - 120 || p.y > camY + vh + 120) return;
      drawList.push({ y: p.y, draw: () => drawProp(p) });
    });

    world.hidingSpots.forEach((h) => {
      drawList.push({ y: h.y, draw: () => drawHidingSpot(h) });
    });

    world.braziers.forEach((b) => {
      drawList.push({ y: b.y, draw: () => drawBrazier(b) });
    });

    world.notes.forEach((n) => {
      drawList.push({ y: n.y, draw: () => drawNote(n) });
    });

    world.pickups.forEach((p) => {
      if (p.collected) return;
      drawList.push({ y: p.y, draw: () => drawPickup(p) });
    });

    if (!player.hiding && mode !== 'title') {
      drawList.push({ y: player.y, draw: () => drawPlayer() });
    }

    drawList.push({ y: wraith.y, draw: () => drawWraith() });

    drawList.sort((a, b) => a.y - b.y);
    drawList.forEach((item) => item.draw());

    // 4. Expanding Salt Ward rings
    wardRings.forEach((r) => {
      ctx.save();
      ctx.strokeStyle = `rgba(148, 232, 245, ${r.a})`;
      ctx.lineWidth = 5 * r.a + 1.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });

    // 5. Drifting ground fog & floating particles
    fogBands.forEach((f) => {
      const grad = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, f.w * 0.55);
      grad.addColorStop(0, `rgba(170, 192, 214, ${f.a})`);
      grad.addColorStop(1, 'rgba(170, 192, 214, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(f.x - f.w, f.y - f.h, f.w * 2, f.h * 2);
    });

    world.wisps.forEach((w) => {
      const wx = w.x + Math.sin(globalTime * w.speed + w.phase) * 16;
      const wy = w.y + Math.cos(globalTime * w.speed * 1.2 + w.phase) * 12;
      const pulse = 0.55 + Math.sin(globalTime * 3 + w.phase) * 0.35;
      ctx.fillStyle = `rgba(${w.color}, ${pulse})`;
      ctx.beginPath();
      ctx.arc(wx, wy, w.size, 0, Math.PI * 2);
      ctx.fill();
    });

    particles.forEach((p) => {
      if (p.x < camX || p.x > camX + vw || p.y < camY || p.y > camY + vh) return;
      ctx.fillStyle = `rgba(220, 214, 196, ${p.a * 0.65})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();

    // 6. Dynamic Darkness & Lantern Lighting Overlay
    renderLighting(vw, vh, camX, camY);

    // 7. World-space Interaction Prompt (rendered above darkness so always readable!)
    if (mode === 'playing') {
      const inter = getNearestInteractable();
      if (inter) {
        const sx = inter.x - camX;
        const sy = inter.y - camY - 36;
        ctx.save();
        ctx.font = 'bold 12px "Segoe UI", sans-serif';
        const tw = ctx.measureText(inter.label).width;
        const pw = tw + 20;
        ctx.fillStyle = 'rgba(8, 11, 18, 0.88)';
        ctx.strokeStyle = 'rgba(229, 193, 108, 0.72)';
        ctx.lineWidth = 1.2;
        roundRect(ctx, sx - pw / 2, sy - 14, pw, 26, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f5ead2';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(inter.label, sx, sy - 1);
        ctx.restore();
      }
    }
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function drawGateRunes() {
    const gx = 24 * TILE;
    const gy = 2.4 * TILE;
    const colors = [
      player.relics.has('chalice') ? '#f2cf72' : '#3a1b20',
      player.relics.has('bell') ? '#f2cf72' : '#3a1b20',
      player.relics.has('effigy') ? '#8de4f2' : '#3a1b20'
    ];
    [-36, 0, 36].forEach((ox, i) => {
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      ctx.arc(gx + ox, gy, 7, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawProp(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.type === 'dead_tree') {
      const s = p.scale || 1;
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 24, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1f1814';
      ctx.beginPath();
      ctx.moveTo(-7, 2);
      ctx.lineTo(-4, -38);
      ctx.lineTo(5, -38);
      ctx.lineTo(8, 2);
      ctx.fill();
      ctx.strokeStyle = '#261d17';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -28); ctx.lineTo(-22, -48);
      ctx.moveTo(0, -32); ctx.lineTo(24, -50);
      ctx.moveTo(-10, -38); ctx.lineTo(-14, -58);
      ctx.moveTo(11, -40); ctx.lineTo(14, -60);
      ctx.stroke();
    } else if (p.type === 'pine_tree') {
      const s = p.scale || 1;
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 28, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#231710';
      ctx.fillRect(-5, -16, 10, 18);
      ['#102016', '#15291c', '#1b3324'].forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(0, -68 + i * 12);
        ctx.lineTo(-28 + i * 4, -14 - i * 14);
        ctx.lineTo(28 - i * 4, -14 - i * 14);
        ctx.closePath();
        ctx.fill();
      });
    } else if (p.type === 'fountain') {
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 8, 42, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3d4149';
      ctx.beginPath();
      ctx.ellipse(0, 0, 38, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#181c24';
      ctx.beginPath();
      ctx.ellipse(0, -2, 28, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4c515c';
      ctx.fillRect(-7, -26, 14, 26);
      ctx.beginPath();
      ctx.arc(0, -26, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.type === 'well') {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 28, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#444850';
      ctx.beginPath();
      ctx.ellipse(0, -2, 24, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090d14';
      ctx.beginPath();
      ctx.ellipse(0, -4, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3d2a1c';
      ctx.fillRect(-20, -36, 4, 34);
      ctx.fillRect(16, -36, 4, 34);
      ctx.beginPath();
      ctx.moveTo(-26, -32);
      ctx.lineTo(0, -48);
      ctx.lineTo(26, -32);
      ctx.closePath();
      ctx.fill();
    } else if (p.type === 'tombstone') {
      ctx.rotate(p.tilt || 0);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(0, 3, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a4f57';
      if (p.cross) {
        ctx.fillRect(-4, -30, 8, 32);
        ctx.fillRect(-12, -22, 24, 6);
      } else {
        ctx.beginPath();
        ctx.moveTo(-11, 2);
        ctx.lineTo(-11, -18);
        ctx.arc(0, -18, 11, Math.PI, 0);
        ctx.lineTo(11, 2);
        ctx.fill();
        ctx.fillStyle = '#26292e';
        ctx.fillRect(-6, -15, 12, 2);
        ctx.fillRect(-4, -10, 8, 2);
      }
    } else if (p.type === 'table') {
      ctx.fillStyle = '#463020';
      ctx.fillRect(-34, -16, 68, 26);
      ctx.fillStyle = '#2d1e13';
      ctx.fillRect(-30, 10, 6, 8);
      ctx.fillRect(24, 10, 6, 8);
    } else if (p.type === 'bookshelf') {
      ctx.fillStyle = '#382417';
      ctx.fillRect(-26, -32, 52, 34);
      for (let bx = -20; bx <= 14; bx += 8) {
        ctx.fillStyle = bx % 16 === 0 ? '#6e2629' : '#2d4b4a';
        ctx.fillRect(bx, -26, 6, 10);
        ctx.fillStyle = '#755b32';
        ctx.fillRect(bx, -12, 6, 10);
      }
    } else if (p.type === 'fireplace') {
      ctx.fillStyle = '#423f42';
      ctx.fillRect(-22, -24, 44, 24);
      ctx.fillStyle = '#120d0c';
      ctx.fillRect(-12, -16, 24, 16);
      const flick = Math.sin(globalTime * 11) * 2;
      ctx.fillStyle = '#e8782e';
      ctx.beginPath();
      ctx.arc(0, -6, 7 + flick * 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.type === 'pew') {
      ctx.fillStyle = '#3f2c1f';
      ctx.fillRect(-38, -10, 76, 14);
      ctx.fillStyle = '#2d1e15';
      ctx.fillRect(-38, 4, 76, 6);
    } else if (p.type === 'altar') {
      ctx.fillStyle = '#535863';
      ctx.fillRect(-34, -18, 68, 22);
      ctx.fillStyle = '#7d1e26';
      ctx.fillRect(-22, -18, 44, 24);
      // Candles
      [-24, 24].forEach((ox) => {
        ctx.fillStyle = '#e8dfd0';
        ctx.fillRect(ox - 2, -28, 4, 10);
        ctx.fillStyle = '#ffcb6b';
        ctx.beginPath();
        ctx.arc(ox, -31, 3 + Math.sin(globalTime * 12 + ox) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (p.type === 'bone_altar') {
      ctx.fillStyle = '#2e3036';
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 222, 235, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHidingSpot(h) {
    ctx.save();
    ctx.translate(h.x, h.y);
    if (h.kind === 'wardrobe') {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-20, -4, 40, 10);
      ctx.fillStyle = '#3b2618';
      ctx.fillRect(-18, -36, 36, 38);
      ctx.strokeStyle = '#593b25';
      ctx.lineWidth = 2;
      ctx.strokeRect(-16, -34, 32, 34);
      ctx.beginPath();
      ctx.moveTo(0, -34); ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.fillStyle = '#b9954c';
      ctx.fillRect(-4, -18, 2, 4);
      ctx.fillRect(2, -18, 2, 4);
    } else {
      ctx.fillStyle = '#15291e';
      ctx.beginPath();
      ctx.arc(-10, -8, 16, 0, Math.PI * 2);
      ctx.arc(10, -8, 15, 0, Math.PI * 2);
      ctx.arc(0, -18, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e3a2a';
      ctx.beginPath();
      ctx.arc(-6, -16, 9, 0, Math.PI * 2);
      ctx.arc(8, -14, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBrazier(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    const flick = Math.sin(globalTime * 11 + b.phase) * 1.8;
    ctx.fillStyle = '#25262c';
    ctx.beginPath();
    ctx.ellipse(0, 3, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3c44';
    ctx.fillRect(-7, -14, 14, 16);
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.moveTo(-8, -14);
    ctx.quadraticCurveTo(0, -34 + flick, 8, -14);
    ctx.fill();
    ctx.fillStyle = '#fff1b8';
    ctx.beginPath();
    ctx.arc(0, -17, 4 + flick * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawNote(n) {
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(-0.22);
    ctx.fillStyle = n.read ? '#a89a7e' : '#e6d5b2';
    ctx.fillRect(-8, -10, 16, 20);
    ctx.fillStyle = '#3d2e1e';
    ctx.fillRect(-5, -5, 10, 1.5);
    ctx.fillRect(-5, -1, 10, 1.5);
    ctx.fillRect(-5, 3, 7, 1.5);
    ctx.restore();
  }

  function drawPickup(p) {
    const bob = Math.sin(globalTime * 3.5 + p.x) * 4;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    if (p.kind === 'relic') {
      const g = ctx.createRadialGradient(0, -6, 2, 0, -6, 22);
      g.addColorStop(0, p.color);
      g.addColorStop(1, 'rgba(229, 193, 108, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -6, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6dc';
      ctx.font = 'bold 20px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.glyph, 0, -6);
    } else if (p.kind === 'key') {
      ctx.fillStyle = '#f5d061';
      ctx.beginPath();
      ctx.arc(-6, -4, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(0, -6, 12, 4);
      ctx.fillRect(8, -2, 3, 5);
    } else if (p.kind === 'oil') {
      ctx.fillStyle = '#75461b';
      ctx.fillRect(-6, -11, 12, 14);
      ctx.fillStyle = '#f2b44f';
      ctx.fillRect(-4, -7, 8, 8);
      ctx.fillStyle = '#c8baa0';
      ctx.fillRect(-3, -15, 6, 4);
    } else if (p.kind === 'ward') {
      ctx.fillStyle = '#72c4d4';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(9, -4);
      ctx.lineTo(0, 6);
      ctx.lineTo(-9, -4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e6fbff';
      ctx.beginPath();
      ctx.arc(0, -4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlayer() {
    ctx.save();
    ctx.translate(player.x, player.y);
    if (player.invuln > 0 && Math.floor(player.invuln * 12) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    const bob = player.moving ? Math.abs(Math.sin(player.stepPhase)) * 3 : 0;

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Coat / torso
    ctx.fillStyle = '#2d3b4d';
    ctx.beginPath();
    ctx.moveTo(-10, 4 - bob);
    ctx.lineTo(-8, -14 - bob);
    ctx.lineTo(8, -14 - bob);
    ctx.lineTo(10, 4 - bob);
    ctx.closePath();
    ctx.fill();

    // Scarf
    ctx.fillStyle = '#8b2630';
    ctx.fillRect(-7, -15 - bob, 14, 5);

    // Head
    ctx.fillStyle = '#e2cbb4';
    ctx.beginPath();
    ctx.arc(0, -21 - bob, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Hood / hair
    ctx.fillStyle = '#201a16';
    ctx.beginPath();
    ctx.arc(0, -23 - bob, 8, Math.PI, Math.PI * 2);
    ctx.fill();

    // Lantern held in aiming hand
    const lx = Math.cos(player.angle) * 14;
    const ly = Math.sin(player.angle) * 10 - 8 - bob;
    ctx.fillStyle = '#38342e';
    ctx.fillRect(lx - 3, ly - 4, 6, 8);
    ctx.fillStyle = player.lanternOn && player.oil > 0 ? '#ffd278' : '#4a4339';
    ctx.fillRect(lx - 2, ly - 2, 4, 4);

    ctx.restore();
  }

  function drawWraith() {
    const hover = Math.sin(wraith.hoverPhase) * 5;
    ctx.save();
    ctx.translate(wraith.x, wraith.y + hover);

    const chasing = wraith.state === 'CHASE';
    const stunned = wraith.state === 'STUNNED';

    // Dark aura
    const aura = ctx.createRadialGradient(0, -14, 4, 0, -14, 38);
    aura.addColorStop(0, stunned ? 'rgba(130, 224, 240, 0.35)' : chasing ? 'rgba(160, 18, 28, 0.42)' : 'rgba(6, 8, 12, 0.72)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -14, 38, 0, Math.PI * 2);
    ctx.fill();

    // Tattered cloak
    ctx.fillStyle = stunned ? '#2b4450' : '#090b10';
    ctx.beginPath();
    ctx.moveTo(0, -40);
    ctx.quadraticCurveTo(18, -22, 16, 6);
    ctx.lineTo(8, 0);
    ctx.lineTo(2, 10 + Math.sin(wraith.hoverPhase * 1.6) * 3);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-15, 7);
    ctx.quadraticCurveTo(-18, -22, 0, -40);
    ctx.fill();

    // Hood rim
    ctx.strokeStyle = chasing ? 'rgba(200, 50, 62, 0.5)' : 'rgba(110, 120, 140, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -24, 10, Math.PI, Math.PI * 2);
    ctx.stroke();

    // Glowing eyes
    ctx.fillStyle = stunned ? '#8ce8f5' : chasing ? '#ff2a3c' : '#dce8ff';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(-3.5, -24, 2.2, 0, Math.PI * 2);
    ctx.arc(3.5, -24, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function renderLighting(vw, vh, camX, camY) {
    if (lightCanvas.width !== vw || lightCanvas.height !== vh) {
      lightCanvas.width = vw;
      lightCanvas.height = vh;
    }

    const anger = player.relics.size;
    const baseDark = mode === 'title' ? 0.68 : clamp(0.89 + anger * 0.015 - lightningAlpha * 0.62, 0.25, 0.94);

    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.clearRect(0, 0, vw, vh);
    lightCtx.fillStyle = anger >= 2
      ? `rgba(12, 4, 10, ${baseDark})`
      : `rgba(4, 7, 14, ${baseDark})`;
    lightCtx.fillRect(0, 0, vw, vh);

    lightCtx.globalCompositeOperation = 'destination-out';

    const punchRadial = (wx, wy, radius, alpha = 1) => {
      const sx = wx - camX;
      const sy = wy - camY;
      if (sx < -radius || sx > vw + radius || sy < -radius || sy > vh + radius) return;
      const g = lightCtx.createRadialGradient(sx, sy, radius * 0.08, sx, sy, radius);
      g.addColorStop(0, `rgba(0,0,0,${alpha})`);
      g.addColorStop(0.6, `rgba(0,0,0,${alpha * 0.65})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(sx, sy, radius, 0, Math.PI * 2);
      lightCtx.fill();
    };

    // Player lantern + soft halo
    if (mode !== 'title') {
      const oilFactor = player.oil < 25 ? (0.72 + Math.sin(globalTime * 27) * 0.22) : 1;
      const haloR = player.hiding ? 66 : (player.lanternOn && player.oil > 0 ? 115 : 88);
      punchRadial(player.x, player.y - 8, haloR * oilFactor, 0.95);

      if (player.lanternOn && player.oil > 0 && !player.hiding) {
        const sx = player.x - camX;
        const sy = player.y - 8 - camY;
        const beamLen = (305 + Math.sin(globalTime * 9.5) * 9) * oilFactor;
        const spread = 0.48;
        lightCtx.save();
        lightCtx.beginPath();
        lightCtx.moveTo(sx, sy);
        lightCtx.arc(sx, sy, beamLen, player.angle - spread, player.angle + spread);
        lightCtx.closePath();
        const cg = lightCtx.createRadialGradient(sx, sy, 12, sx, sy, beamLen);
        cg.addColorStop(0, 'rgba(0,0,0,1)');
        cg.addColorStop(0.65, 'rgba(0,0,0,0.85)');
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        lightCtx.fillStyle = cg;
        lightCtx.fill();
        lightCtx.restore();
      }
    }

    // Braziers
    world.braziers.forEach((b) => {
      const flick = Math.sin(globalTime * 9 + b.phase) * 8;
      punchRadial(b.x, b.y - 12, b.radius + flick, 0.96);
    });

    // Uncollected relics & key subtle glow
    world.pickups.forEach((p) => {
      if (p.collected) return;
      if (p.kind === 'relic') punchRadial(p.x, p.y, 110 + Math.sin(globalTime * 4) * 12, 0.9);
      else if (p.kind === 'key') punchRadial(p.x, p.y, 70, 0.75);
      else if (p.kind === 'ward') punchRadial(p.x, p.y, 58, 0.6);
      else punchRadial(p.x, p.y, 44, 0.45);
    });

    // Salt ward expanding flash punches darkness
    wardRings.forEach((r) => {
      punchRadial(r.x, r.y, r.r + 40, r.a);
    });

    // Composite darkness onto main canvas
    ctx.drawImage(lightCanvas, 0, 0);

    // Subtle additive warm light tint on player lantern beam & braziers
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (mode !== 'title' && player.lanternOn && player.oil > 0 && !player.hiding) {
      const sx = player.x - camX;
      const sy = player.y - 8 - camY;
      const beamLen = 285;
      const cg = ctx.createRadialGradient(sx, sy, 10, sx, sy, beamLen);
      cg.addColorStop(0, 'rgba(255, 196, 112, 0.17)');
      cg.addColorStop(1, 'rgba(255, 175, 80, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.arc(sx, sy, beamLen, player.angle - 0.46, player.angle + 0.46);
      ctx.closePath();
      ctx.fill();
    }

    world.braziers.forEach((b) => {
      const sx = b.x - camX;
      const sy = b.y - 14 - camY;
      if (sx < -b.radius || sx > vw + b.radius || sy < -b.radius || sy > vh + b.radius) return;
      const bg = ctx.createRadialGradient(sx, sy, 4, sx, sy, b.radius * 0.85);
      bg.addColorStop(0, b.color === '#7ad0e0' ? 'rgba(90, 200, 220, 0.16)' : 'rgba(255, 150, 62, 0.18)');
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(sx, sy, b.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  // =========================================================================
  // MAIN LOOP & RESIZE
  // =========================================================================
  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let lastFrame = performance.now();
  function loop(now) {
    const dt = Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    globalTime += dt;

    if (mode === 'playing') {
      elapsed += dt;
      updatePlayer(dt);
      updateWraith(dt);
      updateHUD();
      updateCompass();
    } else if (mode === 'title') {
      // Gentle Wraith stalking in the misty background
      wraith.hoverPhase += dt * 2.5;
      const wp = world.patrolPoints[wraith.patrolIdx];
      steerWraithToward(wp.x, wp.y, 70, dt);
      if (dist(wraith.x, wraith.y, wp.x, wp.y) < 36) {
        wraith.patrolIdx = (wraith.patrolIdx + 1) % world.patrolPoints.length;
      }
    }

    updateAtmosphere(dt);
    render();
    requestAnimationFrame(loop);
  }

  // =========================================================================
  // INPUT & BUTTON EVENTS
  // =========================================================================
  window.addEventListener('resize', resizeCanvas);

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;

    if (e.code === 'KeyE') {
      if (mode === 'playing' || mode === 'note') handleInteract();
    } else if (e.code === 'KeyF' && mode === 'playing') {
      if (player.oil > 0) {
        player.lanternOn = !player.lanternOn;
        audio.playLanternClick(player.lanternOn);
        updateHUD();
      } else {
        showSubtitle('No oil left in your lantern!', 2.2);
      }
    } else if ((e.code === 'Space' || e.code === 'KeyQ') && mode === 'playing') {
      useSaltWard();
    } else if ((e.code === 'KeyM' || e.code === 'Tab') && (mode === 'playing' || mode === 'map')) {
      toggleMap();
    } else if (e.code === 'KeyV') {
      const muted = audio.toggleMute();
      ui.btnMute.textContent = muted ? 'SFX OFF' : 'SFX ON';
    } else if (e.code === 'Escape') {
      if (mode === 'note') closeNote();
      else if (mode === 'map') toggleMap();
      else if (mode === 'playing' || mode === 'paused') togglePause();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.moved = true;
  });

  function startGame() {
    audio.init();
    resetGame();
    mode = 'playing';
    ui.titleScreen.classList.add('hidden');
    ui.gameoverScreen.classList.add('hidden');
    ui.victoryScreen.classList.add('hidden');
    ui.pauseModal.classList.add('hidden');
    ui.mapModal.classList.add('hidden');
    ui.noteModal.classList.add('hidden');
    ui.hud.classList.remove('hidden');
  }

  ui.btnStart.addEventListener('click', startGame);
  ui.btnRetry.addEventListener('click', startGame);
  ui.btnPlayAgain.addEventListener('click', startGame);
  ui.btnRestartPause.addEventListener('click', startGame);
  ui.btnResume.addEventListener('click', togglePause);
  ui.btnPause.addEventListener('click', togglePause);
  ui.btnCloseNote.addEventListener('click', closeNote);
  ui.btnMap.addEventListener('click', toggleMap);
  ui.btnCloseMap.addEventListener('click', toggleMap);
  ui.btnMute.addEventListener('click', () => {
    audio.init();
    const muted = audio.toggleMute();
    ui.btnMute.textContent = muted ? 'SFX OFF' : 'SFX ON';
  });

  // =========================================================================
  // BOOT
  // =========================================================================
  buildTileSprites();
  buildWorld();
  initAtmosphere();
  resizeCanvas();
  updateHUD();
  requestAnimationFrame(loop);
})();
