(() => {
  'use strict';

  // =========================================================================
  // SETUP & STATE
  // =========================================================================
  const canvas = document.getElementById('village-canvas');
  const ctx = canvas.getContext('2d');

  const ui = {
    menu: document.getElementById('main-menu'),
    levelsModal: document.getElementById('levels-modal'),
    instructionsModal: document.getElementById('instructions-modal'),
    bloodTint: document.getElementById('blood-tint'),
    selectedLevelName: document.getElementById('selected-level-name'),
    levelCards: Array.from(document.querySelectorAll('.level-card')),
    banner: document.getElementById('level-banner'),
    bannerEyebrow: document.getElementById('banner-eyebrow'),
    bannerTitle: document.getElementById('banner-title'),
    controls: document.getElementById('controls-bar'),
    hint: document.getElementById('ui-hint'),
    btnStart: document.getElementById('btn-start'),
    btnLevels: document.getElementById('btn-levels'),
    btnInstructions: document.getElementById('btn-instructions'),
    btnMenuAudio: document.getElementById('btn-menu-audio'),
    menuAudioDot: document.getElementById('menu-audio-dot'),
    menuAudioLabel: document.getElementById('menu-audio-label'),
    btnPlaySelected: document.getElementById('btn-play-selected'),
    btnCloseLevels: document.getElementById('btn-close-levels'),
    btnCloseInstructions: document.getElementById('btn-close-instructions'),
    btnBackMenu: document.getElementById('btn-back-menu'),
    btnFog: document.getElementById('btn-fog'),
    btnLanterns: document.getElementById('btn-lanterns'),
    btnLightning: document.getElementById('btn-lightning'),
    btnAudio: document.getElementById('btn-audio'),
    btnHide: document.getElementById('btn-hide-ui')
  };

  const LEVELS = [
    {
      numeral: 'I',
      name: 'Forgotten Road',
      fogIndex: 1,
      lightningMin: 12,
      lightningSpread: 14,
      cloudSpeedMult: 1.0,
      fogTint: '176, 198, 218',
      fogTintMid: '128, 152, 178',
      moonCore: '#f3f6fb',
      moonMid: '#cbd6e6',
      moonEdge: '#8ea1ba',
      blood: false
    },
    {
      numeral: 'II',
      name: 'Hollow Manor',
      fogIndex: 2,
      lightningMin: 4.5,
      lightningSpread: 6,
      cloudSpeedMult: 1.65,
      fogTint: '164, 182, 206',
      fogTintMid: '108, 128, 154',
      moonCore: '#dce6f5',
      moonMid: '#9eb2cc',
      moonEdge: '#667a94',
      blood: false
    },
    {
      numeral: 'III',
      name: 'Blood Chapel',
      fogIndex: 2,
      lightningMin: 5.5,
      lightningSpread: 7,
      cloudSpeedMult: 1.9,
      fogTint: '214, 132, 138',
      fogTintMid: '148, 66, 74',
      moonCore: '#ffe2dc',
      moonMid: '#e07a78',
      moonEdge: '#9e2e36',
      blood: true
    }
  ];

  const FOG_LEVELS = [
    { name: 'Low', mult: 0.48 },
    { name: 'Medium', mult: 1.0 },
    { name: 'Heavy', mult: 1.65 }
  ];

  const state = {
    w: 1280,
    h: 720,
    time: 0,
    mode: 'menu', // 'menu' | 'playing'
    selectedLevel: 0,
    fogIndex: 1,
    lanternsOn: true,
    uiHidden: false,
    lightning: 0,
    nextLightning: 9 + Math.random() * 10,
    thunderDelay: -1,
    parallaxX: 0,
    parallaxY: 0,
    targetParallaxX: 0,
    targetParallaxY: 0
  };

  // Deterministic pseudo-random helper
  function rand(seed) {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  // =========================================================================
  // PROCEDURAL AMBIENT AUDIO (Web Audio API)
  // =========================================================================
  const audio = {
    ctx: null,
    master: null,
    enabled: false,
    toggle() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0;
        this.master.connect(this.ctx.destination);
        this._buildWind();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this.enabled = !this.enabled;
      this.master.gain.setTargetAtTime(this.enabled ? 0.55 : 0, this.ctx.currentTime, 0.25);
      return this.enabled;
    },
    _buildWind() {
      const dur = 4;
      const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.025 * w) / 1.025;
        data[i] = last * 3.0;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 190;
      filter.Q.value = 1.0;

      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.08;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain).connect(filter.frequency);

      const g = this.ctx.createGain();
      g.gain.value = 0.42;
      noise.connect(filter).connect(g).connect(this.master);
      noise.start();
      lfo.start();
    },
    playThunder() {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const dur = 2.6;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.045 * w) / 1.045;
        data[i] = last * 4.2 * Math.exp(-i / (this.ctx.sampleRate * 1.1));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 165;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.45, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(lp).connect(g).connect(this.master);
      src.start(t);
    }
  };

  // =========================================================================
  // SCENE DATA (Stars, Clouds, Crows, Fog Banks, Trees, Cobbles, Motes)
  // =========================================================================
  const stars = Array.from({ length: 72 }, (_, i) => ({
    x: rand(i * 3.1),
    y: rand(i * 5.7) * 0.48,
    r: 0.6 + rand(i * 7.3) * 1.3,
    phase: rand(i * 11.1) * Math.PI * 2,
    speed: 0.9 + rand(i * 2.9) * 1.8
  }));

  const clouds = Array.from({ length: 11 }, (_, i) => ({
    x: rand(i * 4.2) * 1.4 - 0.2,
    y: 0.05 + rand(i * 8.1) * 0.34,
    w: 0.24 + rand(i * 6.5) * 0.26,
    h: 0.07 + rand(i * 2.3) * 0.07,
    speed: 0.004 + rand(i * 9.4) * 0.008,
    alpha: 0.14 + rand(i * 3.7) * 0.22
  }));

  const crows = Array.from({ length: 5 }, (_, i) => ({
    x: 0.15 + rand(i * 13.4) * 0.7,
    y: 0.16 + rand(i * 5.1) * 0.18,
    speed: 0.018 + rand(i * 4.9) * 0.014,
    scale: 0.65 + rand(i * 7.7) * 0.55,
    phase: rand(i * 2.1) * Math.PI * 2
  }));

  const fogBanks = [
    // Back valley mist
    ...Array.from({ length: 7 }, (_, i) => ({
      layer: 'back',
      x: (i / 6) * 1.3 - 0.15,
      y: 0.46 + rand(i * 12.1) * 0.12,
      w: 0.34 + rand(i * 4.4) * 0.22,
      h: 0.11 + rand(i * 6.2) * 0.06,
      speed: 0.009 + rand(i * 3.3) * 0.01,
      alpha: 0.12 + rand(i * 7.1) * 0.08
    })),
    // Midground wisps between houses
    ...Array.from({ length: 8 }, (_, i) => ({
      layer: 'mid',
      x: (i / 7) * 1.4 - 0.2,
      y: 0.62 + rand(i * 15.2) * 0.14,
      w: 0.30 + rand(i * 5.9) * 0.24,
      h: 0.10 + rand(i * 8.4) * 0.06,
      speed: (i % 2 === 0 ? 1 : -1) * (0.012 + rand(i * 2.8) * 0.014),
      alpha: 0.11 + rand(i * 9.2) * 0.08
    })),
    // Rolling foreground fog
    ...Array.from({ length: 7 }, (_, i) => ({
      layer: 'front',
      x: (i / 6) * 1.4 - 0.2,
      y: 0.78 + rand(i * 19.3) * 0.18,
      w: 0.38 + rand(i * 7.4) * 0.26,
      h: 0.14 + rand(i * 3.6) * 0.08,
      speed: 0.018 + rand(i * 6.1) * 0.018,
      alpha: 0.14 + rand(i * 5.5) * 0.09
    }))
  ];

  const motes = Array.from({ length: 48 }, (_, i) => ({
    x: rand(i * 2.7),
    y: 0.42 + rand(i * 6.9) * 0.56,
    r: 1.0 + rand(i * 9.8) * 2.1,
    vx: (rand(i * 4.3) - 0.5) * 0.012,
    vy: -0.004 - rand(i * 5.2) * 0.008,
    phase: rand(i * 11.6) * Math.PI * 2,
    warm: i % 5 === 0
  }));

  const smokePuffs = [];

  // Winding road center X at normalized vertical t (0 = horizon, 1 = bottom foreground)
  function roadCenterX(t) {
    return 0.50 + Math.sin(t * Math.PI * 1.35 + 0.35) * 0.055 * (1 - t * 0.35);
  }

  function roadHalfWidth(t) {
    return 0.018 + Math.pow(t, 1.55) * 0.195;
  }

  // Precomputed perspective cobblestones along the road
  const cobbles = [];
  for (let row = 0; row < 26; row++) {
    const t = 0.08 + Math.pow(row / 25, 1.35) * 0.9;
    const count = 4 + Math.floor(t * 7);
    for (let j = 0; j < count; j++) {
      const f = (j + 0.5 + (rand(row * 17 + j) - 0.5) * 0.35) / count;
      cobbles.push({
        t,
        lane: (f - 0.5) * 1.82,
        w: 0.011 + t * 0.022 * (0.7 + rand(row * 31 + j * 3) * 0.6),
        h: 0.003 + t * 0.012,
        shade: rand(row * 13 + j * 7)
      });
    }
  }

  // Precomputed grass tufts flanking the road & fences
  const weeds = Array.from({ length: 130 }, (_, i) => {
    const t = 0.25 + rand(i * 4.7) * 0.74;
    const side = i % 2 === 0 ? -1 : 1;
    const offset = roadHalfWidth(t) + 0.01 + rand(i * 8.3) * 0.34;
    return {
      x: roadCenterX(t) + side * offset,
      y: 0.55 + t * 0.44,
      h: 0.014 + t * 0.026 * (0.65 + rand(i * 5.9) * 0.7),
      blades: 3 + Math.floor(rand(i * 2.2) * 3),
      phase: rand(i * 9.1) * Math.PI * 2
    };
  });

  // =========================================================================
  // RESIZE
  // =========================================================================
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.w = window.innerWidth;
    state.h = window.innerHeight;
    canvas.width = Math.floor(state.w * dpr);
    canvas.height = Math.floor(state.h * dpr);
    canvas.style.width = `${state.w}px`;
    canvas.style.height = `${state.h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // =========================================================================
  // DRAWING HELPERS
  // =========================================================================
  function drawSky(W, H, px, py) {
    const level = LEVELS[state.selectedLevel];
    const flash = state.lightning;
    const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    if (level.blood) {
      grad.addColorStop(0, flash > 0.05 ? '#36131c' : '#0a0408');
      grad.addColorStop(0.45, flash > 0.05 ? '#4c1b26' : '#1d0b12');
      grad.addColorStop(0.82, flash > 0.05 ? '#662632' : '#31131b');
      grad.addColorStop(1, flash > 0.05 ? '#78343d' : '#401b22');
    } else {
      grad.addColorStop(0, flash > 0.05 ? '#1b2840' : '#050811');
      grad.addColorStop(0.45, flash > 0.05 ? '#263752' : '#0d1524');
      grad.addColorStop(0.82, flash > 0.05 ? '#354963' : '#182434');
      grad.addColorStop(1, flash > 0.05 ? '#485d76' : '#243140');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Stars
    stars.forEach((s) => {
      const twinkle = 0.45 + 0.55 * Math.sin(state.time * s.speed + s.phase);
      ctx.fillStyle = `rgba(218, 232, 250, ${twinkle * (0.65 - s.y)})`;
      ctx.beginPath();
      ctx.arc(s.x * W + px * 6, s.y * H + py * 4, s.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // Pale Full Moon + Corona
    const mx = W * 0.69 + px * 10;
    const my = H * 0.21 + py * 6;
    const mr = Math.min(W, H) * 0.075;

    const halo = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4.8);
    if (level.blood) {
      halo.addColorStop(0, 'rgba(235, 92, 92, 0.42)');
      halo.addColorStop(0.28, 'rgba(176, 46, 56, 0.22)');
      halo.addColorStop(0.6, 'rgba(110, 22, 32, 0.09)');
      halo.addColorStop(1, 'rgba(22, 6, 10, 0)');
    } else {
      halo.addColorStop(0, 'rgba(215, 230, 250, 0.36)');
      halo.addColorStop(0.28, 'rgba(148, 178, 212, 0.16)');
      halo.addColorStop(0.6, 'rgba(72, 102, 138, 0.06)');
      halo.addColorStop(1, 'rgba(10, 18, 30, 0)');
    }
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 4.8, 0, Math.PI * 2);
    ctx.fill();

    const moonGrad = ctx.createRadialGradient(mx - mr * 0.25, my - mr * 0.25, mr * 0.1, mx, my, mr);
    moonGrad.addColorStop(0, level.moonCore);
    moonGrad.addColorStop(0.7, level.moonMid);
    moonGrad.addColorStop(1, level.moonEdge);
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();

    // Subtle moon craters
    ctx.fillStyle = 'rgba(110, 128, 152, 0.24)';
    [
      [-0.24, -0.1, 0.22],
      [0.2, 0.18, 0.18],
      [0.05, -0.32, 0.13],
      [-0.1, 0.3, 0.14]
    ].forEach(([ox, oy, rr]) => {
      ctx.beginPath();
      ctx.arc(mx + ox * mr, my + oy * mr, rr * mr, 0, Math.PI * 2);
      ctx.fill();
    });

    // Storm clouds drifting across moon
    clouds.forEach((c) => {
      const cx = (((c.x + state.time * c.speed * level.cloudSpeedMult) % 1.55) - 0.25) * W + px * 16;
      const cy = c.y * H + py * 8;
      const cw = c.w * W;
      const ch = c.h * H;
      const cg = ctx.createRadialGradient(cx, cy, cw * 0.08, cx, cy, cw * 0.6);
      const bright = flash > 0.05 ? 0.28 + flash * 0.35 : c.alpha;
      cg.addColorStop(0, flash > 0.05 ? `rgba(175, 200, 232, ${bright})` : `rgba(18, 27, 42, ${bright})`);
      cg.addColorStop(1, 'rgba(12, 18, 30, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.58, ch * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Distant silhouette crows
    ctx.strokeStyle = 'rgba(12, 16, 24, 0.85)';
    ctx.lineWidth = 1.6;
    crows.forEach((b) => {
      const bx = (((b.x + state.time * b.speed) % 1.2) - 0.1) * W + px * 18;
      const by = b.y * H + Math.sin(state.time * 1.4 + b.phase) * 9 + py * 10;
      const wing = Math.sin(state.time * 6.5 + b.phase) * 5 * b.scale;
      const span = 10 * b.scale;
      ctx.beginPath();
      ctx.moveTo(bx - span, by - wing);
      ctx.quadraticCurveTo(bx - span * 0.4, by - 4 * b.scale, bx, by);
      ctx.quadraticCurveTo(bx + span * 0.4, by - 4 * b.scale, bx + span, by - wing);
      ctx.stroke();
    });

    // Distant lightning bolt glint behind left ridge
    if (flash > 0.22) {
      ctx.save();
      ctx.strokeStyle = `rgba(225, 240, 255, ${flash * 0.85})`;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = '#b7d7ff';
      ctx.shadowBlur = 18;
      const lx = W * 0.24 + px * 10;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx - 18, H * 0.12);
      ctx.lineTo(lx + 10, H * 0.22);
      ctx.lineTo(lx - 12, H * 0.36);
      ctx.lineTo(lx + 6, H * 0.49);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawDistantHillsAndChapel(W, H, px, py) {
    // Far ridge
    ctx.fillStyle = '#0e1622';
    ctx.beginPath();
    ctx.moveTo(-40, H * 0.65);
    ctx.quadraticCurveTo(W * 0.18 + px * 12, H * 0.38 + py * 8, W * 0.38 + px * 12, H * 0.49 + py * 8);
    ctx.quadraticCurveTo(W * 0.62 + px * 12, H * 0.36 + py * 8, W * 0.86 + px * 12, H * 0.46 + py * 8);
    ctx.quadraticCurveTo(W * 1.02 + px * 12, H * 0.42 + py * 8, W + 40, H * 0.56);
    ctx.lineTo(W + 40, H);
    ctx.lineTo(-40, H);
    ctx.closePath();
    ctx.fill();

    // Distant pine treeline silhouette
    ctx.fillStyle = '#0a121b';
    for (let i = -2; i < 48; i++) {
      const x = (i / 45) * W + px * 16;
      const base = H * 0.50 + Math.sin(i * 0.34) * H * 0.025 + py * 8;
      const th = (28 + rand(i * 7.7) * 34) * (H / 720);
      const tw = 14 * (H / 720);
      ctx.beginPath();
      ctx.moveTo(x, base - th);
      ctx.lineTo(x - tw, base + 22);
      ctx.lineTo(x + tw, base + 22);
      ctx.closePath();
      ctx.fill();
    }

    // Distant ruined chapel / belltower framing road vanishing point
    const cx = W * 0.50 + px * 20;
    const cy = H * 0.525 + py * 10;
    const s = Math.min(W / 1280, H / 720) * 1.05;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.fillStyle = '#0c121b';
    // Main nave
    ctx.fillRect(-46, -42, 92, 54);
    ctx.beginPath();
    ctx.moveTo(-54, -42);
    ctx.lineTo(0, -82);
    ctx.lineTo(54, -42);
    ctx.closePath();
    ctx.fill();
    // Steeple tower
    ctx.fillRect(-16, -124, 32, 66);
    ctx.beginPath();
    ctx.moveTo(-20, -124);
    ctx.lineTo(2, -172);
    ctx.lineTo(20, -124);
    ctx.closePath();
    ctx.fill();
    // Tilted cross
    ctx.save();
    ctx.translate(2, -176);
    ctx.rotate(0.14);
    ctx.fillRect(-2, -18, 4, 24);
    ctx.fillRect(-8, -12, 16, 4);
    ctx.restore();
    // Eerie tiny moonlit arched window
    if (state.lanternsOn) {
      ctx.fillStyle = `rgba(240, 170, 82, ${0.42 + Math.sin(state.time * 2.7) * 0.14})`;
    } else {
      ctx.fillStyle = 'rgba(130, 160, 195, 0.2)';
    }
    ctx.beginPath();
    ctx.arc(0, -96, 5.5, Math.PI, 0);
    ctx.lineTo(5.5, -84);
    ctx.lineTo(-5.5, -84);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPineCluster(x, y, scale, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.fillRect(-4, -18, 8, 22);
    for (let i = 0; i < 4; i++) {
      const topY = -126 + i * 24;
      const botY = -28 + i * 16;
      const halfW = 16 + i * 10;
      ctx.beginPath();
      ctx.moveTo(0, topY);
      ctx.lineTo(-halfW, botY);
      ctx.lineTo(halfW, botY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDeadTree(x, y, height, angle, depth, seed, color, swayAmt) {
    if (depth <= 0) return;
    const sway = Math.sin(state.time * 1.15 + seed) * swayAmt * (1 / depth);
    const a = angle + sway;
    const ex = x + Math.cos(a) * height;
    const ey = y + Math.sin(a) * height;

    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.2, depth * depth * 0.92);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    const cx = (x + ex) / 2 + (rand(seed * 3.3) - 0.5) * height * 0.24;
    const cy = (y + ey) / 2 + (rand(seed * 5.7) - 0.5) * height * 0.14;
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    const branches = depth >= 4 ? 3 : 2;
    for (let i = 0; i < branches; i++) {
      const spread = (i - (branches - 1) / 2) * (0.48 + rand(seed + i * 2.1) * 0.34);
      const nextH = height * (0.64 + rand(seed * 1.9 + i) * 0.16);
      drawDeadTree(ex, ey, nextH, a + spread, depth - 1, seed * 1.73 + i + 1, color, swayAmt * 1.18);
    }
  }

  function drawGroundAndRoad(W, H, px, py) {
    // Hillside ground gradient
    const gGrad = ctx.createLinearGradient(0, H * 0.52, 0, H);
    gGrad.addColorStop(0, '#131d1d');
    gGrad.addColorStop(0.35, '#0f1716');
    gGrad.addColorStop(0.75, '#0b1010');
    gGrad.addColorStop(1, '#060809');
    ctx.fillStyle = gGrad;
    ctx.beginPath();
    ctx.moveTo(-60, H * 0.57 + py * 12);
    ctx.quadraticCurveTo(W * 0.28 + px * 26, H * 0.51 + py * 12, W * 0.5 + px * 26, H * 0.535 + py * 12);
    ctx.quadraticCurveTo(W * 0.76 + px * 26, H * 0.51 + py * 12, W + 60, H * 0.58 + py * 12);
    ctx.lineTo(W + 60, H + 40);
    ctx.lineTo(-60, H + 40);
    ctx.closePath();
    ctx.fill();

    // Winding perspective dirt & cobblestone road
    const steps = 40;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const shift = px * (20 + t * 32);
      const x = (roadCenterX(t) - roadHalfWidth(t)) * W + shift;
      const y = (0.535 + t * 0.48) * H + py * (10 + t * 14);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const shift = px * (20 + t * 32);
      const x = (roadCenterX(t) + roadHalfWidth(t)) * W + shift;
      const y = (0.535 + t * 0.48) * H + py * (10 + t * 14);
      ctx.lineTo(x, y);
    }
    ctx.closePath();

    const rGrad = ctx.createLinearGradient(0, H * 0.53, 0, H);
    rGrad.addColorStop(0, '#1e242a');
    rGrad.addColorStop(0.45, '#1b1d20');
    rGrad.addColorStop(1, '#101012');
    ctx.fillStyle = rGrad;
    ctx.fill();

    // Soft muddy road edge shadow
    ctx.strokeStyle = 'rgba(4, 6, 8, 0.65)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Perspective cobblestones
    cobbles.forEach((c) => {
      const shift = px * (20 + c.t * 32);
      const rx = (roadCenterX(c.t) + c.lane * roadHalfWidth(c.t)) * W + shift;
      const ry = (0.535 + c.t * 0.48) * H + py * (10 + c.t * 14);
      const rw = c.w * W;
      const rh = c.h * H;
      const v = Math.floor(32 + c.shade * 26);
      ctx.fillStyle = `rgba(${v + 4}, ${v + 8}, ${v + 15}, ${0.32 + c.t * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Moonlit rain puddles reflecting sky & lantern glow
    const drawPuddle = (t, lane, rw, rh, warmReflect) => {
      const shift = px * (20 + t * 32);
      const x = (roadCenterX(t) + lane * roadHalfWidth(t)) * W + shift;
      const y = (0.535 + t * 0.48) * H + py * (10 + t * 14);
      const g = ctx.createRadialGradient(x, y, 2, x, y, rw * W);
      g.addColorStop(0, warmReflect && state.lanternsOn ? 'rgba(240, 178, 92, 0.24)' : 'rgba(155, 185, 220, 0.22)');
      g.addColorStop(0.55, 'rgba(54, 72, 94, 0.26)');
      g.addColorStop(1, 'rgba(16, 20, 26, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, rw * W, rh * H, 0, 0, Math.PI * 2);
      ctx.fill();

      // Gentle raindrop/wind shimmer
      ctx.strokeStyle = 'rgba(200, 220, 245, 0.14)';
      ctx.lineWidth = 1;
      const shimmer = (Math.sin(state.time * 2.1 + t * 9) * 0.5 + 0.5) * rw * W * 0.65;
      ctx.beginPath();
      ctx.ellipse(x, y, shimmer, shimmer * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
    };
    drawPuddle(0.76, -0.18, 0.068, 0.02, false);
    drawPuddle(0.58, 0.25, 0.048, 0.014, true);
    drawPuddle(0.89, 0.22, 0.055, 0.018, true);
  }

  function drawWindow(x, y, w, h, lit, boarded) {
    ctx.save();
    ctx.fillStyle = '#07090e';
    ctx.fillRect(x, y, w, h);

    if (lit && state.lanternsOn) {
      const flick = 0.72 + Math.sin(state.time * 5.2 + x * 0.1) * 0.12 + Math.sin(state.time * 13.7) * 0.06;
      const glow = ctx.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, w * 2.4);
      glow.addColorStop(0, `rgba(255, 198, 108, ${0.34 * flick})`);
      glow.addColorStop(1, 'rgba(240, 140, 48, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, w * 2.4, 0, Math.PI * 2);
      ctx.fill();

      const pane = ctx.createLinearGradient(x, y, x, y + h);
      pane.addColorStop(0, `rgba(252, 210, 128, ${0.9 * flick})`);
      pane.addColorStop(1, `rgba(182, 92, 30, ${0.85 * flick})`);
      ctx.fillStyle = pane;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    } else {
      ctx.fillStyle = '#101824';
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    }

    // Window panes / frame
    ctx.strokeStyle = '#1f232b';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.stroke();

    // Crooked nailed boards
    if (boarded) {
      ctx.fillStyle = '#2a1f19';
      ctx.save();
      ctx.translate(x + w / 2, y + h * 0.34);
      ctx.rotate(-0.2);
      ctx.fillRect(-w * 0.65, -3.5, w * 1.3, 6);
      ctx.restore();
      ctx.save();
      ctx.translate(x + w / 2, y + h * 0.68);
      ctx.rotate(0.16);
      ctx.fillRect(-w * 0.62, -3.5, w * 1.24, 6);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawSwingingLantern(x, y, scale, seed) {
    const swing = Math.sin(state.time * 1.85 + seed) * 0.14;
    const flick = 0.8 + Math.sin(state.time * 9.5 + seed) * 0.12 + Math.sin(state.time * 17) * 0.05;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(swing);
    ctx.scale(scale, scale);

    // Chain
    ctx.strokeStyle = '#1c1f26';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 14);
    ctx.stroke();

    // Soft halo glow
    if (state.lanternsOn) {
      const g = ctx.createRadialGradient(0, 24, 3, 0, 24, 98 * flick);
      g.addColorStop(0, `rgba(255, 210, 128, ${0.42 * flick})`);
      g.addColorStop(0.35, `rgba(235, 138, 48, ${0.18 * flick})`);
      g.addColorStop(1, 'rgba(220, 110, 25, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 24, 98 * flick, 0, Math.PI * 2);
      ctx.fill();
    }

    // Iron cap + cage
    ctx.fillStyle = '#181a20';
    ctx.fillRect(-7, 14, 14, 4);
    ctx.fillRect(-6, 30, 12, 4);
    ctx.fillStyle = state.lanternsOn ? `rgba(255, 218, 136, ${0.95 * flick})` : '#242934';
    ctx.fillRect(-5, 18, 10, 12);
    ctx.strokeStyle = '#121419';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-5, 18, 10, 12);
    ctx.restore();
  }

  function drawAbandonedHouse(opts) {
    const { x, y, scale, tilt, style, litWindow, hasLantern, chimneyX } = opts;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt || 0);
    ctx.scale(scale, scale);

    // Emit cold chimney smoke particle occasionally
    if (chimneyX !== undefined && Math.random() < 0.08 && smokePuffs.length < 48) {
      smokePuffs.push({
        x: x + chimneyX * scale,
        y: y - (style === 'manor' ? 195 : 138) * scale,
        r: (7 + Math.random() * 6) * scale,
        vx: -8 - Math.random() * 14,
        vy: -18 - Math.random() * 16,
        alpha: 0.24
      });
    }

    // Ground contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(0, 8, style === 'manor' ? 118 : 88, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    if (style === 'manor') {
      // Chimney
      ctx.fillStyle = '#1b1d24';
      ctx.fillRect(42, -196, 26, 68);
      ctx.fillStyle = '#2c313d';
      ctx.fillRect(39, -200, 32, 7);

      // Stone foundation
      ctx.fillStyle = '#1c2028';
      ctx.fillRect(-98, -18, 196, 24);

      // Main timber/plaster body
      ctx.fillStyle = '#171c26';
      ctx.fillRect(-92, -138, 184, 122);
      // Clapboard planks
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.lineWidth = 1;
      for (let py = -132; py < -18; py += 12) {
        ctx.beginPath();
        ctx.moveTo(-92, py);
        ctx.lineTo(92, py);
        ctx.stroke();
      }

      // Stepped crooked gable roof
      ctx.fillStyle = '#0f131a';
      ctx.beginPath();
      ctx.moveTo(-112, -132);
      ctx.lineTo(-42, -194);
      ctx.lineTo(44, -186);
      ctx.lineTo(114, -130);
      ctx.closePath();
      ctx.fill();
      // Moonlight rim highlight on roof edge
      ctx.strokeStyle = 'rgba(176, 198, 228, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(44, -186);
      ctx.lineTo(114, -130);
      ctx.stroke();

      // Porch overhang & leaning pillars
      ctx.fillStyle = '#10141c';
      ctx.beginPath();
      ctx.moveTo(-58, -62);
      ctx.lineTo(58, -58);
      ctx.lineTo(66, -46);
      ctx.lineTo(-64, -49);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#20242c';
      ctx.fillRect(-48, -49, 7, 52);
      ctx.fillRect(42, -47, 7, 50);

      // Front door slightly ajar
      ctx.fillStyle = '#080a0e';
      ctx.fillRect(-16, -54, 32, 56);
      ctx.fillStyle = '#2a1f1a';
      ctx.beginPath();
      ctx.moveTo(-16, -54);
      ctx.lineTo(8, -50);
      ctx.lineTo(6, 2);
      ctx.lineTo(-16, 2);
      ctx.closePath();
      ctx.fill();

      // Windows
      drawWindow(-66, -112, 28, 36, false, true);
      drawWindow(38, -112, 28, 36, litWindow, false);
      drawWindow(-14, -116, 28, 32, false, false);
      drawWindow(-72, -44, 22, 28, false, true);
      drawWindow(52, -44, 22, 28, false, false);

      if (hasLantern) {
        ctx.strokeStyle = '#181a20';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(45, -45);
        ctx.lineTo(64, -42);
        ctx.stroke();
        drawSwingingLantern(64, -42, 0.9, 1.3);
      }
    } else if (style === 'cottage') {
      // Chimney
      ctx.fillStyle = '#191c22';
      ctx.fillRect(-46, -142, 22, 58);

      // Walls
      ctx.fillStyle = '#181c23';
      ctx.fillRect(-72, -92, 144, 96);
      // Mossy eaves shadow
      ctx.fillStyle = '#101614';
      ctx.fillRect(-72, -92, 144, 14);

      // Crooked pitched roof
      ctx.fillStyle = '#0e1218';
      ctx.beginPath();
      ctx.moveTo(-88, -86);
      ctx.lineTo(-4, -146);
      ctx.lineTo(86, -82);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(170, 192, 222, 0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, -146);
      ctx.lineTo(86, -82);
      ctx.stroke();

      // Door & boarded windows
      ctx.fillStyle = '#0c0f14';
      ctx.fillRect(-14, -44, 26, 48);
      drawWindow(-54, -58, 24, 28, litWindow, !litWindow);
      drawWindow(28, -56, 24, 28, false, true);
    } else {
      // Dilapidated barn / shed
      ctx.fillStyle = '#14171d';
      ctx.fillRect(-68, -76, 136, 80);
      ctx.fillStyle = '#0d1015';
      ctx.beginPath();
      ctx.moveTo(-82, -72);
      ctx.lineTo(-10, -116);
      ctx.lineTo(78, -68);
      ctx.closePath();
      ctx.fill();
      // Vertical worn planks
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.lineWidth = 1.5;
      for (let bx = -58; bx < 68; bx += 14) {
        ctx.beginPath();
        ctx.moveTo(bx, -72);
        ctx.lineTo(bx, 4);
        ctx.stroke();
      }
      // Pitch black half-open doorway
      ctx.fillStyle = '#05070a';
      ctx.fillRect(-24, -46, 38, 50);
      ctx.fillStyle = '#201916';
      ctx.fillRect(-24, -46, 14, 50);
      if (hasLantern) {
        drawSwingingLantern(20, -52, 0.78, 4.1);
      }
    }

    ctx.restore();
  }

  function drawBrokenFenceRun(pts, px, py, scaleBase) {
    ctx.save();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const fx = p.x * state.w + px * p.depth;
      const fy = p.y * state.h + py * (p.depth * 0.45);
      const s = p.s * scaleBase;

      // Connect sagging rails to next post (skip some for broken look!)
      if (i < pts.length - 1 && !p.gapAfter) {
        const n = pts[i + 1];
        const nx = n.x * state.w + px * n.depth;
        const ny = n.y * state.h + py * (n.depth * 0.45);
        const ns = n.s * scaleBase;

        ctx.strokeStyle = '#181412';
        ctx.lineWidth = 5 * s;
        ctx.beginPath();
        ctx.moveTo(fx, fy - 34 * s);
        ctx.lineTo(nx, ny - (p.sag ? 12 : 34) * ns);
        ctx.stroke();

        if (!p.noLowerRail) {
          ctx.lineWidth = 4.5 * s;
          ctx.beginPath();
          ctx.moveTo(fx, fy - 16 * s);
          ctx.lineTo(nx, ny - 16 * ns);
          ctx.stroke();
        }
      }

      // Leaning wooden post
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(p.tilt);
      ctx.fillStyle = '#1d1714';
      const ph = (p.snapped ? 26 : 44) * s;
      ctx.fillRect(-4.5 * s, -ph, 9 * s, ph + 6 * s);
      // Moonlight highlight edge
      ctx.fillStyle = 'rgba(150, 168, 188, 0.14)';
      ctx.fillRect(2 * s, -ph, 2 * s, ph);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawSignpost(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.rotate(-0.08);
    ctx.fillStyle = '#1d1713';
    ctx.fillRect(-4, -84, 8, 90);
    // Pointing board
    ctx.fillStyle = '#2a221b';
    ctx.beginPath();
    ctx.moveTo(-14, -74);
    ctx.lineTo(54, -70);
    ctx.lineTo(66, -60);
    ctx.lineTo(52, -50);
    ctx.lineTo(-14, -54);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(218, 204, 178, 0.52)';
    ctx.font = 'bold 10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('OAKHAVEN', 22, -58);
    ctx.restore();
  }

  function drawWeeds(W, H, px, py) {
    weeds.forEach((w) => {
      const t = (w.y - 0.55) / 0.44;
      const wx = w.x * W + px * (20 + t * 32);
      const wy = w.y * H + py * (10 + t * 14);
      const wh = w.h * H;
      const sway = Math.sin(state.time * 1.6 + w.phase) * 4;
      ctx.strokeStyle = 'rgba(14, 22, 18, 0.9)';
      ctx.lineWidth = 1.6;
      for (let b = 0; b < w.blades; b++) {
        const off = (b - w.blades / 2) * 3.5;
        ctx.beginPath();
        ctx.moveTo(wx + off, wy);
        ctx.quadraticCurveTo(wx + off + sway * 0.5, wy - wh * 0.5, wx + off * 1.4 + sway, wy - wh);
        ctx.stroke();
      }
    });
  }

  function drawFogLayer(layer, W, H, px, py) {
    const level = LEVELS[state.selectedLevel];
    const mult = FOG_LEVELS[state.fogIndex].mult;
    fogBanks.forEach((f) => {
      if (f.layer !== layer) return;
      const depth = layer === 'back' ? 18 : layer === 'mid' ? 30 : 48;
      const fx = ((((f.x + state.time * f.speed * level.cloudSpeedMult) % 1.6) + 1.6) % 1.6 - 0.3) * W + px * depth;
      const fy = f.y * H + py * (depth * 0.35);
      const fw = f.w * W;
      const fh = f.h * H;
      const a = Math.min(0.46, f.alpha * mult);
      const g = ctx.createRadialGradient(fx, fy, fw * 0.08, fx, fy, fw * 0.6);
      g.addColorStop(0, `rgba(${level.fogTint}, ${a})`);
      g.addColorStop(0.55, `rgba(${level.fogTintMid}, ${a * 0.45})`);
      g.addColorStop(1, `rgba(${level.fogTintMid}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(fx, fy, fw * 0.65, fh, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    if (layer === 'front') {
      const groundHaze = ctx.createLinearGradient(0, H * 0.68, 0, H);
      groundHaze.addColorStop(0, `rgba(${level.fogTintMid}, 0)`);
      groundHaze.addColorStop(1, `rgba(${level.fogTintMid}, ${Math.min(0.32, 0.14 * mult)})`);
      ctx.fillStyle = groundHaze;
      ctx.fillRect(0, H * 0.68, W, H * 0.32);
    }
  }

  function drawSmokeAndMotes(W, H, dt, px, py) {
    // Chimney smoke puffs
    for (let i = smokePuffs.length - 1; i >= 0; i--) {
      const s = smokePuffs[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.r += 9 * dt;
      s.alpha -= 0.055 * dt;
      if (s.alpha <= 0) {
        smokePuffs.splice(i, 1);
        continue;
      }
      ctx.fillStyle = `rgba(148, 166, 188, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating mist motes & amber fireflies
    motes.forEach((m) => {
      m.x = (m.x + m.vx * dt + 1) % 1;
      m.y += m.vy * dt;
      if (m.y < 0.36) m.y = 0.98;
      const mx = m.x * W + px * 42;
      const my = m.y * H + py * 20;
      const pulse = 0.35 + 0.65 * (Math.sin(state.time * 2.4 + m.phase) * 0.5 + 0.5);
      if (m.warm && state.lanternsOn) {
        ctx.fillStyle = `rgba(255, 204, 118, ${pulse * 0.68})`;
      } else {
        ctx.fillStyle = `rgba(195, 214, 232, ${pulse * 0.32})`;
      }
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // =========================================================================
  // MAIN RENDER & UPDATE LOOP
  // =========================================================================
  function triggerLightning() {
    state.lightning = 0.95;
    state.thunderDelay = 0.45 + Math.random() * 0.55;
  }

  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    state.time += dt;

    // Smooth mouse parallax
    state.parallaxX += (state.targetParallaxX - state.parallaxX) * Math.min(1, dt * 4);
    state.parallaxY += (state.targetParallaxY - state.parallaxY) * Math.min(1, dt * 4);

    // Random ambient lightning scaled by selected level mood
    const level = LEVELS[state.selectedLevel];
    state.nextLightning -= dt;
    if (state.nextLightning <= 0) {
      state.nextLightning = level.lightningMin + Math.random() * level.lightningSpread;
      triggerLightning();
    }
    if (state.thunderDelay >= 0) {
      state.thunderDelay -= dt;
      if (state.thunderDelay < 0) audio.playThunder();
    }
    state.lightning = Math.max(0, state.lightning - dt * 1.65);

    const W = state.w;
    const H = state.h;
    const S = Math.min(W / 1280, H / 720);
    const px = state.parallaxX;
    const py = state.parallaxY;

    // 1. Sky, Moon, Clouds, Crows, Lightning
    drawSky(W, H, px, py);

    // 2. Distant hills & ruined chapel spire
    drawDistantHillsAndChapel(W, H, px, py);

    // 3. Back valley fog
    drawFogLayer('back', W, H, px, py);

    // 4. Mid-distant pine clusters & gnarled trees behind houses
    drawPineCluster(W * 0.08 + px * 22, H * 0.59 + py * 12, S * 0.92, '#0a1418');
    drawPineCluster(W * 0.34 + px * 22, H * 0.56 + py * 12, S * 0.72, '#0c161b');
    drawPineCluster(W * 0.65 + px * 22, H * 0.57 + py * 12, S * 0.78, '#0b151a');
    drawPineCluster(W * 0.93 + px * 22, H * 0.60 + py * 12, S * 0.96, '#091216');

    drawDeadTree(W * 0.37 + px * 24, H * 0.57 + py * 12, 46 * S, -Math.PI / 2 - 0.08, 4, 2.3, '#10151c', 0.025);
    drawDeadTree(W * 0.61 + px * 24, H * 0.57 + py * 12, 44 * S, -Math.PI / 2 + 0.1, 4, 5.1, '#10151c', 0.025);

    // 5. Ground hillside & winding cobblestone road
    drawGroundAndRoad(W, H, px, py);

    // 6. Abandoned Village Houses (depth-ordered)
    drawAbandonedHouse({
      x: W * 0.10 + px * 28,
      y: H * 0.63 + py * 14,
      scale: S * 0.88,
      tilt: -0.025,
      style: 'cottage',
      litWindow: false,
      chimneyX: -36
    });

    drawAbandonedHouse({
      x: W * 0.27 + px * 32,
      y: H * 0.66 + py * 16,
      scale: S * 0.95,
      tilt: 0.014,
      style: 'manor',
      litWindow: true,
      hasLantern: false,
      chimneyX: 55
    });

    drawAbandonedHouse({
      x: W * 0.74 + px * 33,
      y: H * 0.665 + py * 16,
      scale: S * 0.96,
      tilt: -0.018,
      style: 'manor',
      litWindow: false,
      hasLantern: true,
      chimneyX: 55
    });

    drawAbandonedHouse({
      x: W * 0.91 + px * 29,
      y: H * 0.65 + py * 14,
      scale: S * 0.92,
      tilt: 0.032,
      style: 'shed',
      hasLantern: false
    });

    // 7. Midground fog weaving around houses
    drawFogLayer('mid', W, H, px, py);

    // 8. Broken wooden fences, crooked signpost & iron pillar lantern
    drawBrokenFenceRun([
      { x: 0.04, y: 0.84, s: 1.25, tilt: -0.14, depth: 44 },
      { x: 0.13, y: 0.80, s: 1.12, tilt: 0.08, snapped: true, depth: 41, gapAfter: false, sag: true },
      { x: 0.22, y: 0.76, s: 0.98, tilt: -0.06, depth: 38, noLowerRail: true },
      { x: 0.30, y: 0.73, s: 0.86, tilt: 0.18, depth: 35, gapAfter: true },
      { x: 0.37, y: 0.69, s: 0.76, tilt: -0.11, depth: 32 }
    ], px, py, S);

    drawBrokenFenceRun([
      { x: 0.63, y: 0.69, s: 0.76, tilt: 0.09, depth: 32, sag: true },
      { x: 0.70, y: 0.73, s: 0.86, tilt: -0.13, depth: 35, gapAfter: true },
      { x: 0.79, y: 0.77, s: 1.0, tilt: 0.05, snapped: true, depth: 38, noLowerRail: true },
      { x: 0.88, y: 0.82, s: 1.16, tilt: -0.09, depth: 42 },
      { x: 0.96, y: 0.87, s: 1.3, tilt: 0.12, depth: 46 }
    ], px, py, S);

    // Tilted roadside signpost on the left
    drawSignpost(W * 0.355 + px * 38, H * 0.79 + py * 18, S * 0.95);

    // Crooked road lantern post on the right foreground
    const postX = W * 0.675 + px * 40;
    const postY = H * 0.81 + py * 18;
    ctx.save();
    ctx.translate(postX, postY);
    ctx.rotate(0.05);
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(-4 * S, -118 * S, 8 * S, 122 * S);
    ctx.fillRect(-26 * S, -116 * S, 28 * S, 6 * S);
    drawSwingingLantern(-24 * S, -110 * S, S * 0.95, 2.6);
    ctx.restore();

    // 9. Weeds along fences & road edges
    drawWeeds(W, H, px, py);

    // 10. Foreground framing gnarled dead oaks
    drawDeadTree(W * -0.015 + px * 54, H * 1.02 + py * 20, 128 * S, -Math.PI / 2 + 0.38, 5, 7.1, '#080b10', 0.022);
    drawDeadTree(W * 1.015 + px * 54, H * 1.02 + py * 20, 134 * S, -Math.PI / 2 - 0.36, 5, 9.4, '#080b10', 0.022);

    // 11. Rolling foreground fog, ground haze, chimney smoke & floating motes
    drawFogLayer('front', W, H, px, py);
    drawSmokeAndMotes(W, H, dt, px, py);

    // Subtle lightning skywash over whole scene
    if (state.lightning > 0.02) {
      ctx.fillStyle = `rgba(210, 228, 255, ${state.lightning * 0.24})`;
      ctx.fillRect(0, 0, W, H);
    }

    requestAnimationFrame(frame);
  }

  // =========================================================================
  // EVENTS & CONTROLS
  // =========================================================================
  window.addEventListener('resize', resize);

  window.addEventListener('mousemove', (e) => {
    state.targetParallaxX = (e.clientX / window.innerWidth - 0.5) * 1.4;
    state.targetParallaxY = (e.clientY / window.innerHeight - 0.5) * 1.1;
  });

  function applyLevel(idx) {
    state.selectedLevel = idx;
    const lvl = LEVELS[idx];
    state.fogIndex = lvl.fogIndex;
    state.nextLightning = lvl.lightningMin * 0.6 + Math.random() * 3;
    ui.selectedLevelName.textContent = `${lvl.numeral} · ${lvl.name}`;
    ui.btnFog.textContent = `Fog: ${FOG_LEVELS[state.fogIndex].name}`;
    ui.bloodTint.classList.toggle('active', lvl.blood);

    ui.levelCards.forEach((card) => {
      const isSelected = Number(card.dataset.level) === idx;
      card.classList.toggle('selected', isSelected);
      const label = card.querySelector('.level-state');
      if (label) label.textContent = isSelected ? 'Selected' : 'Select';
    });
  }

  function showLevelBanner() {
    const lvl = LEVELS[state.selectedLevel];
    ui.bannerEyebrow.textContent = `LEVEL ${lvl.numeral}`;
    ui.bannerTitle.textContent = lvl.name;
    ui.banner.classList.remove('hidden');
    ui.banner.style.animation = 'none';
    void ui.banner.offsetWidth;
    ui.banner.style.animation = '';
  }

  function openLevels() {
    ui.levelsModal.classList.remove('hidden');
  }

  function closeLevels() {
    ui.levelsModal.classList.add('hidden');
  }

  function openInstructions() {
    ui.instructionsModal.classList.remove('hidden');
  }

  function closeInstructions() {
    ui.instructionsModal.classList.add('hidden');
  }

  function startGame() {
    closeLevels();
    closeInstructions();
    state.mode = 'playing';
    state.uiHidden = false;
    ui.menu.classList.add('hidden');
    ui.controls.classList.remove('hidden');
    ui.hint.classList.add('hidden');
    showLevelBanner();
    if (LEVELS[state.selectedLevel].blood) triggerLightning();
  }

  function returnToMenu() {
    closeLevels();
    closeInstructions();
    state.mode = 'menu';
    state.uiHidden = false;
    ui.banner.classList.add('hidden');
    ui.controls.classList.add('hidden');
    ui.hint.classList.add('hidden');
    ui.menu.classList.remove('hidden');
  }

  function cycleFog() {
    state.fogIndex = (state.fogIndex + 1) % FOG_LEVELS.length;
    ui.btnFog.textContent = `Fog: ${FOG_LEVELS[state.fogIndex].name}`;
  }

  function toggleLanterns() {
    state.lanternsOn = !state.lanternsOn;
    ui.btnLanterns.textContent = `Lanterns: ${state.lanternsOn ? 'On' : 'Off'}`;
    ui.btnLanterns.classList.toggle('active', state.lanternsOn);
  }

  function toggleAudio() {
    const on = audio.toggle();
    ui.btnAudio.textContent = `Wind: ${on ? 'On' : 'Off'}`;
    ui.btnAudio.classList.toggle('active', on);
    ui.menuAudioDot.classList.toggle('on', on);
    ui.menuAudioLabel.textContent = `Ambient Wind: ${on ? 'On' : 'Off'}`;
  }

  function toggleUI() {
    if (state.mode !== 'playing') return;
    state.uiHidden = !state.uiHidden;
    ui.controls.classList.toggle('hidden', state.uiHidden);
    ui.hint.classList.toggle('hidden', !state.uiHidden);
  }

  // Menu & Modal listeners
  ui.btnStart.addEventListener('click', startGame);
  ui.btnLevels.addEventListener('click', openLevels);
  ui.btnInstructions.addEventListener('click', openInstructions);
  ui.btnMenuAudio.addEventListener('click', toggleAudio);
  ui.btnPlaySelected.addEventListener('click', startGame);
  ui.btnCloseLevels.addEventListener('click', closeLevels);
  ui.btnCloseInstructions.addEventListener('click', closeInstructions);
  ui.btnBackMenu.addEventListener('click', returnToMenu);

  ui.levelCards.forEach((card) => {
    card.addEventListener('click', () => {
      applyLevel(Number(card.dataset.level));
    });
  });

  // Close modals on backdrop click
  ui.levelsModal.addEventListener('click', (e) => {
    if (e.target === ui.levelsModal) closeLevels();
  });
  ui.instructionsModal.addEventListener('click', (e) => {
    if (e.target === ui.instructionsModal) closeInstructions();
  });

  // Environment bar listeners
  ui.btnFog.addEventListener('click', cycleFog);
  ui.btnLanterns.addEventListener('click', toggleLanterns);
  ui.btnLightning.addEventListener('click', triggerLightning);
  ui.btnAudio.addEventListener('click', toggleAudio);
  ui.btnHide.addEventListener('click', toggleUI);

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Escape') {
      if (!ui.levelsModal.classList.contains('hidden')) closeLevels();
      else if (!ui.instructionsModal.classList.contains('hidden')) closeInstructions();
      else if (state.mode === 'playing') returnToMenu();
    } else if (e.code === 'KeyG') cycleFog();
    else if (e.code === 'KeyL') toggleLanterns();
    else if (e.code === 'KeyT') triggerLightning();
    else if (e.code === 'KeyM') toggleAudio();
    else if (e.code === 'KeyH') toggleUI();
  });

  applyLevel(0);
  resize();
  requestAnimationFrame(frame);
})();
