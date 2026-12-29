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
    houseModal: document.getElementById('house-modal'),
    houseEyebrow: document.getElementById('house-modal-eyebrow'),
    houseTitle: document.getElementById('house-modal-title'),
    houseDesc: document.getElementById('house-modal-desc'),
    houseClue: document.getElementById('house-modal-clue'),
    btnCloseHouse: document.getElementById('btn-close-house'),
    btnTakeHouseClue: document.getElementById('btn-take-house-clue'),
    btnInventoryToggle: document.getElementById('btn-inventory-toggle'),
    clueCounter: document.getElementById('clue-counter'),
    inventoryPanel: document.getElementById('inventory-panel'),
    inventoryList: document.getElementById('inventory-list'),
    btnCloseInventory: document.getElementById('btn-close-inventory'),
    progressWidget: document.getElementById('progress-widget'),
    progressPercent: document.getElementById('progress-percent'),
    progressFill: document.getElementById('progress-fill'),
    progressDetail: document.getElementById('progress-detail'),
    btnBackMenu: document.getElementById('btn-back-menu'),
    whisper: document.getElementById('whisper-toast'),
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
    },
    playStep(sprinting) {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.createBuffer ? this.ctx.currentTime : 0;
      const dur = 0.065;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 460 + (Math.random() - 0.5) * 140;
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(sprinting ? 0.14 : 0.075, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp).connect(g).connect(this.master);
      src.start(t);
    },
    playSpiritChime(crimson) {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const freqs = crimson ? [220, 261.6, 311.1] : [392, 523.25, 659.25];
      freqs.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t + i * 0.09);
        g.gain.setValueAtTime(0.001, t + i * 0.09);
        g.gain.linearRampToValueAtTime(0.055, t + i * 0.09 + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 1.6);
        osc.connect(g).connect(this.master);
        osc.start(t + i * 0.09);
        osc.stop(t + i * 0.09 + 1.7);
      });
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
  const stepPuffs = [];
  const spiritSparks = [];
  const keys = {};

  // =========================================================================
  // PLAYER EXPLORER & CHARACTER SPIRITS
  // =========================================================================
  const player = {
    x: 0.48,           // normalized 0..1
    y: 0.84,           // normalized walkable depth 0.60..0.94
    vx: 0,
    vy: 0,
    facing: 1,         // 1 = right, -1 = left
    moving: false,
    sprinting: false,
    walkPhase: 0,
    breathPhase: 0,
    stepTimer: 0,
    lanternSwing: 0,
    scarfNodes: [
      { ox: 0, oy: 0 },
      { ox: -10, oy: 2 },
      { ox: -20, oy: 5 },
      { ox: -30, oy: 9 }
    ]
  };

  // Friendly glowing companion spirit orbiting near the explorer
  const companionSpirit = {
    x: 0.44,
    y: 0.72,
    phase: 0,
    trail: []
  };

  // Haunting village spirits wandering landmarks
  const villageSpirits = [
    {
      id: 'maiden',
      name: 'The Lost Maiden',
      kind: 'maiden',
      baseX: 0.27,
      baseY: 0.70,
      x: 0.27,
      y: 0.70,
      driftX: 0.055,
      driftY: 0.014,
      speed: 0.42,
      phase: 0.4,
      minLevel: 0,
      whisper: '“The road remembers every traveler who never turned back…”',
      cooldown: 0,
      glowBoost: 0,
      facing: 1
    },
    {
      id: 'watchman',
      name: 'The Hollow Watchman',
      kind: 'watchman',
      baseX: 0.72,
      baseY: 0.72,
      x: 0.72,
      y: 0.72,
      driftX: 0.048,
      driftY: 0.012,
      speed: 0.36,
      phase: 2.3,
      minLevel: 0,
      whisper: '“Keep your lantern high… the fog hungers for cold glass.”',
      cooldown: 0,
      glowBoost: 0,
      facing: -1
    },
    {
      id: 'chapel_wraith',
      name: 'The Chapel Wraith',
      kind: 'wraith',
      baseX: 0.50,
      baseY: 0.63,
      x: 0.50,
      y: 0.63,
      driftX: 0.085,
      driftY: 0.016,
      speed: 0.52,
      phase: 4.1,
      minLevel: 1,
      whisper: '“Three tolls remain before Oakhaven claims your shadow…”',
      cooldown: 0,
      glowBoost: 0,
      facing: 1
    },
    {
      id: 'shade',
      name: 'Crimson Shade',
      kind: 'shade',
      baseX: 0.14,
      baseY: 0.78,
      x: 0.14,
      y: 0.78,
      driftX: 0.07,
      driftY: 0.02,
      speed: 0.68,
      phase: 1.2,
      minLevel: 2,
      whisper: '“The blood moon opens every door that should stay sealed.”',
      cooldown: 0,
      glowBoost: 0,
      facing: 1
    }
  ];

  let whisperTimer = 0;

  function showWhisper(text, crimson = false, duration = 4.6) {
    ui.whisper.textContent = text;
    ui.whisper.classList.toggle('crimson', crimson);
    ui.whisper.classList.remove('hidden');
    whisperTimer = duration;
  }

  function depthScale(normY, baseS) {
    const t = Math.max(0, Math.min(1, (normY - 0.58) / 0.38));
    return (0.56 + t * 0.76) * baseS;
  }

  function clearKeys() {
    for (const k in keys) delete keys[k];
  }

  function readMovementInput() {
    let ix = 0;
    let iy = 0;
    if (keys['KeyA'] || keys['ArrowLeft'] || keys['a']) ix -= 1;
    if (keys['KeyD'] || keys['ArrowRight'] || keys['d']) ix += 1;
    if (keys['KeyW'] || keys['ArrowUp'] || keys['w']) iy -= 1;
    if (keys['KeyS'] || keys['ArrowDown'] || keys['s']) iy += 1;
    const len = Math.hypot(ix, iy);
    if (len > 0) {
      ix /= len;
      iy /= len;
    }
    return { ix, iy, hasInput: len > 0 };
  }

  function updatePlayer(dt) {
    player.breathPhase += dt * 2.1;

    // Frame-rate independent smooth damping factors
    const accel = 1 - Math.exp(-12 * dt);
    const decel = 1 - Math.exp(-10 * dt);

    let targetVx = 0;
    let targetVy = 0;
    let inputActive = false;

    if (state.mode === 'playing') {
      const { ix, iy, hasInput } = readMovementInput();
      inputActive = hasInput;
      player.sprinting = hasInput && (keys['ShiftLeft'] || keys['ShiftRight']);

      if (hasInput) {
        if (Math.abs(ix) > 0.05) player.facing = ix > 0 ? 1 : -1;

        // Slightly scale movement speed with perspective depth along the village road
        const depthNorm = Math.max(0, Math.min(1, (player.y - 0.58) / 0.38));
        const depthSpeedFactor = 0.72 + depthNorm * 0.44;
        const baseSpeed = (player.sprinting ? 0.24 : 0.145) * depthSpeedFactor;

        targetVx = ix * baseSpeed;
        targetVy = iy * baseSpeed * 0.62;
      }
    } else {
      player.sprinting = false;
    }

    // Smoothly accelerate toward target velocity or glide to a halt
    const blend = inputActive ? accel : decel;
    player.vx += (targetVx - player.vx) * blend;
    player.vy += (targetVy - player.vy) * blend;

    const speedMag = Math.hypot(player.vx, player.vy);
    if (!inputActive && speedMag < 0.002) {
      player.vx = 0;
      player.vy = 0;
    }

    player.moving = speedMag > 0.012;

    if (player.moving) {
      player.x = Math.max(0.06, Math.min(0.94, player.x + player.vx * dt));
      player.y = Math.max(0.60, Math.min(0.94, player.y + player.vy * dt));

      // Drive walk-cycle cadence directly from actual smoothed speed
      const freq = 38 * speedMag;
      player.walkPhase += dt * Math.min(14.5, Math.max(5.5, freq));

      player.stepTimer -= dt;
      if (player.stepTimer <= 0 && inputActive) {
        player.stepTimer = player.sprinting ? 0.23 : 0.37;
        audio.playStep(player.sprinting);
        if (stepPuffs.length < 36) {
          stepPuffs.push({
            x: player.x - player.facing * 0.004,
            y: player.y + 0.002,
            vx: -player.vx * 0.08 + (Math.random() - 0.5) * 0.008,
            vy: -0.005 - Math.random() * 0.009,
            r: 4 + Math.random() * 4,
            alpha: player.sprinting ? 0.34 : 0.22
          });
        }
      }
      player.lanternSwing += ((player.sprinting ? -0.35 : -0.18) * player.facing + Math.sin(player.walkPhase) * 0.16 - player.lanternSwing) * Math.min(1, dt * 10);
    } else {
      player.lanternSwing += (Math.sin(state.time * 1.9) * 0.08 - player.lanternSwing) * Math.min(1, dt * 6);
    }

    // Simple trailing cloth physics for the crimson scarf
    const windBias = -0.35 - Math.sin(state.time * 1.7) * 0.2;
    const speedPull = -player.vx * 180 + (player.facing * -14);
    for (let i = 1; i < player.scarfNodes.length; i++) {
      const prev = player.scarfNodes[i - 1];
      const cur = player.scarfNodes[i];
      const wave = Math.sin(state.time * (player.sprinting ? 11 : 5.2) - i * 1.1) * (player.sprinting ? 5.5 : 3.2);
      const tx = prev.ox + speedPull * 0.42 + windBias * 8;
      const ty = prev.oy + 3.2 + wave * 0.6;
      cur.ox += (tx - cur.ox) * Math.min(1, dt * (12 - i * 1.8));
      cur.oy += (ty - cur.oy) * Math.min(1, dt * (12 - i * 1.8));
    }

    // Companion guiding spirit gently follows the explorer
    companionSpirit.phase += dt * 2.6;
    const targetCx = player.x - player.facing * 0.048 + Math.sin(companionSpirit.phase * 0.7) * 0.014;
    const targetCy = player.y - 0.115 + Math.sin(companionSpirit.phase) * 0.016;
    companionSpirit.x += (targetCx - companionSpirit.x) * Math.min(1, dt * 3.1);
    companionSpirit.y += (targetCy - companionSpirit.y) * Math.min(1, dt * 3.1);

    companionSpirit.trail.push({ x: companionSpirit.x, y: companionSpirit.y, a: 0.75 });
    if (companionSpirit.trail.length > 16) companionSpirit.trail.shift();
    companionSpirit.trail.forEach((p) => { p.a *= 0.92; });
  }

  function updateSpirits(dt) {
    const levelIdx = state.selectedLevel;
    const blood = LEVELS[levelIdx].blood;

    villageSpirits.forEach((sp) => {
      if (sp.cooldown > 0) sp.cooldown -= dt;
      if (levelIdx < sp.minLevel) {
        sp.glowBoost = 0;
        return;
      }

      const speedBoost = blood ? 1.35 : levelIdx === 1 ? 1.15 : 1.0;
      const oldX = sp.x;
      sp.x = sp.baseX + Math.sin(state.time * sp.speed * speedBoost + sp.phase) * sp.driftX;
      sp.y = sp.baseY + Math.cos(state.time * sp.speed * 1.3 * speedBoost + sp.phase) * sp.driftY;
      sp.facing = sp.x >= oldX ? 1 : -1;

      const d = Math.hypot((player.x - sp.x) * 1.3, (player.y - sp.y) * 2.2);
      const near = state.mode === 'playing' && d < 0.18;
      if (near) {
        sp.facing = player.x >= sp.x ? 1 : -1;
        sp.glowBoost += (1 - sp.glowBoost) * Math.min(1, dt * 5);
        if (sp.cooldown <= 0) {
          sp.cooldown = 11;
          showWhisper(`${sp.name}: ${sp.whisper}`, blood || sp.kind === 'shade', 4.8);
          audio.playSpiritChime(blood || sp.kind === 'shade');
          // Spectral spark burst
          for (let i = 0; i < 10; i++) {
            spiritSparks.push({
              x: sp.x,
              y: sp.y - 0.04,
              vx: (Math.random() - 0.5) * 0.04,
              vy: -0.018 - Math.random() * 0.032,
              r: 1.5 + Math.random() * 2.2,
              alpha: 0.9,
              crimson: blood || sp.kind === 'shade'
            });
          }
        }
      } else {
        sp.glowBoost *= 0.94;
      }
    });

    if (whisperTimer > 0) {
      whisperTimer -= dt;
      if (whisperTimer <= 0) ui.whisper.classList.add('hidden');
    }
  }

  function drawPlayerExplorer(W, H, px, py, baseS) {
    const t = (player.y - 0.535) / 0.48;
    const x = player.x * W + px * (20 + t * 32);
    const y = player.y * H + py * (10 + t * 14);
    const s = depthScale(player.y, baseS);
    const f = player.facing;

    const stride = player.moving ? Math.sin(player.walkPhase) : 0;
    const strideOpp = player.moving ? Math.sin(player.walkPhase + Math.PI) : 0;
    const bob = player.moving
      ? Math.abs(Math.sin(player.walkPhase)) * (player.sprinting ? 6 : 3.8)
      : Math.sin(player.breathPhase) * 1.4;
    const lean = player.moving ? (player.sprinting ? 0.14 : 0.06) : 0;

    // Warm ground lantern pool on wet cobblestones
    if (state.lanternsOn) {
      const flick = 0.85 + Math.sin(state.time * 10.2) * 0.09 + Math.sin(state.time * 19.3) * 0.04;
      const lx = x + f * 30 * s;
      const pool = ctx.createRadialGradient(lx, y + 2 * s, 4 * s, lx, y + 2 * s, 118 * s * flick);
      pool.addColorStop(0, `rgba(255, 200, 110, ${0.30 * flick})`);
      pool.addColorStop(0.45, `rgba(230, 140, 52, ${0.12 * flick})`);
      pool.addColorStop(1, 'rgba(200, 100, 20, 0)');
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.ellipse(lx, y + 2 * s, 120 * s * flick, 30 * s * flick, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);

    // Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 22, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flip horizontally by facing direction
    ctx.scale(f, 1);

    // Helper for articulated leg + boot
    const drawLeg = (swing, dark) => {
      const hipY = -28 - bob * 0.4;
      const footX = swing * (player.sprinting ? 17 : 12);
      const lift = Math.max(0, -swing * (player.sprinting ? 8 : 4.5));
      const footY = -lift;
      const kneeX = footX * 0.5 + 3.5;
      const kneeY = (hipY + footY) * 0.52;

      ctx.strokeStyle = dark ? '#11161e' : '#1b2330';
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY - 2);
      ctx.stroke();

      // Leather boot
      ctx.fillStyle = dark ? '#0c0a09' : '#1a1410';
      ctx.beginPath();
      ctx.ellipse(footX + 3.5, footY - 1, 7.2, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    // Back leg
    drawLeg(strideOpp, true);

    // Torso pivot with lean
    ctx.save();
    ctx.translate(0, -30 - bob);
    ctx.rotate(lean);

    // Back arm swinging gently
    ctx.strokeStyle = '#151c27';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -22);
    ctx.lineTo(-4 + stride * 9, -2);
    ctx.stroke();

    // Flowing crimson scarf trailing behind collar
    ctx.save();
    ctx.scale(f, 1); // world-space trail direction
    ctx.strokeStyle = '#9e2330';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -25);
    player.scarfNodes.slice(1).forEach((n) => {
      ctx.lineTo(n.ox, -25 + n.oy);
    });
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220, 74, 86, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    // Front leg drawn below coat hem
    ctx.save();
    ctx.rotate(-lean);
    ctx.translate(0, 30 + bob);
    drawLeg(stride, false);
    ctx.restore();

    // Weathered traveler trench coat
    const coatFlare = player.moving ? (player.sprinting ? 10 : 6) : 2;
    ctx.fillStyle = '#1e2836';
    ctx.beginPath();
    ctx.moveTo(-9, -28);
    ctx.lineTo(9, -28);
    ctx.lineTo(13 + coatFlare * 0.2, 6);
    ctx.quadraticCurveTo(0, 9, -15 - coatFlare, 5);
    ctx.closePath();
    ctx.fill();

    // Subtle moonlight rim on coat shoulder/front
    ctx.strokeStyle = 'rgba(168, 198, 232, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(8, -28);
    ctx.lineTo(12, 4);
    ctx.stroke();

    // Leather belt & satchel strap
    ctx.fillStyle = '#332419';
    ctx.fillRect(-10, -8, 20, 3.5);
    ctx.strokeStyle = '#402c1e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6, -27);
    ctx.lineTo(7, -8);
    ctx.stroke();

    // Crimson scarf collar wrap
    ctx.fillStyle = '#a82534';
    ctx.beginPath();
    ctx.ellipse(0, -27, 9.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = '#d9bea5';
    ctx.beginPath();
    ctx.arc(1, -37, 8.2, 0, Math.PI * 2);
    ctx.fill();

    // Subtle dark eye / shadow under brim
    ctx.fillStyle = '#1b1a1c';
    ctx.beginPath();
    ctx.arc(4.8, -36.5, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Wide-brimmed traveler's hat
    ctx.fillStyle = '#12151c';
    ctx.beginPath();
    ctx.ellipse(0, -42, 16, 4.2, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-8.5, -42);
    ctx.lineTo(-6, -54);
    ctx.quadraticCurveTo(0, -56, 6.5, -53);
    ctx.lineTo(8.5, -42);
    ctx.closePath();
    ctx.fill();
    // Hat band
    ctx.fillStyle = '#6c222a';
    ctx.fillRect(-7.5, -45, 15, 2.5);

    // Front arm holding brass lantern forward
    ctx.strokeStyle = '#243041';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -22);
    ctx.lineTo(18, -12 + Math.sin(player.walkPhase) * (player.moving ? 2.5 : 0.4));
    ctx.stroke();

    // Swinging warm lantern in hand
    const handX = 20;
    const handY = -12 + Math.sin(player.walkPhase) * (player.moving ? 2.5 : 0.4);
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(player.lanternSwing);

    // Handle & glow
    ctx.strokeStyle = '#181a20';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 7);
    ctx.stroke();

    if (state.lanternsOn) {
      const flick = 0.85 + Math.sin(state.time * 12.1) * 0.1;
      const g = ctx.createRadialGradient(0, 14, 2, 0, 14, 58 * flick);
      g.addColorStop(0, `rgba(255, 224, 148, ${0.65 * flick})`);
      g.addColorStop(0.35, `rgba(240, 154, 62, ${0.26 * flick})`);
      g.addColorStop(1, 'rgba(220, 110, 25, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 14, 58 * flick, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#1b1d22';
    ctx.fillRect(-5, 7, 10, 3);
    ctx.fillRect(-4.5, 19, 9, 3);
    ctx.fillStyle = state.lanternsOn ? '#ffe194' : '#2c3240';
    ctx.fillRect(-3.8, 10, 7.6, 9);
    ctx.restore();

    ctx.restore(); // torso pivot
    ctx.restore(); // player root
  }

  function drawCompanionSpirit(W, H, px, py, baseS) {
    const blood = LEVELS[state.selectedLevel].blood;
    const t = (companionSpirit.y - 0.535) / 0.48;
    const x = companionSpirit.x * W + px * (20 + t * 32);
    const y = companionSpirit.y * H + py * (10 + t * 14);
    const s = depthScale(Math.max(0.62, player.y), baseS) * 0.8;

    // Soft ribbon tail trail
    companionSpirit.trail.forEach((pt, idx) => {
      const tx = pt.x * W + px * (20 + t * 32);
      const ty = pt.y * H + py * (10 + t * 14);
      const r = (2 + (idx / companionSpirit.trail.length) * 6.5) * s;
      ctx.fillStyle = blood
        ? `rgba(240, 148, 156, ${pt.a * 0.16})`
        : `rgba(148, 226, 245, ${pt.a * 0.18})`;
      ctx.beginPath();
      ctx.arc(tx, ty, r, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);

    const pulse = 0.86 + Math.sin(companionSpirit.phase * 1.4) * 0.14;
    const halo = ctx.createRadialGradient(0, 0, 3, 0, 0, 36 * pulse);
    if (blood) {
      halo.addColorStop(0, 'rgba(255, 210, 214, 0.7)');
      halo.addColorStop(0.45, 'rgba(218, 92, 108, 0.28)');
      halo.addColorStop(1, 'rgba(180, 40, 60, 0)');
    } else {
      halo.addColorStop(0, 'rgba(220, 250, 255, 0.75)');
      halo.addColorStop(0.45, 'rgba(116, 206, 232, 0.28)');
      halo.addColorStop(1, 'rgba(60, 140, 180, 0)');
    }
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 36 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Hooded miniature spirit cloak
    ctx.fillStyle = blood ? 'rgba(255, 212, 216, 0.82)' : 'rgba(214, 244, 255, 0.84)';
    ctx.beginPath();
    ctx.arc(0, -4, 9, Math.PI, 0);
    ctx.quadraticCurveTo(10, 10, 4, 15 + Math.sin(companionSpirit.phase * 2) * 3);
    ctx.quadraticCurveTo(0, 11, -5, 16 - Math.sin(companionSpirit.phase * 2) * 3);
    ctx.quadraticCurveTo(-10, 10, -9, -4);
    ctx.fill();

    // Cute eerie glowing eyes facing toward player direction
    ctx.fillStyle = blood ? '#75101a' : '#122c3c';
    ctx.beginPath();
    ctx.arc(-2.5 + player.facing * 1.4, -4, 1.5, 0, Math.PI * 2);
    ctx.arc(2.8 + player.facing * 1.4, -4, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawVillageSpirit(sp, W, H, px, py, baseS) {
    if (state.selectedLevel < sp.minLevel) return;
    const t = (sp.y - 0.535) / 0.48;
    const x = sp.x * W + px * (20 + t * 32);
    const hover = Math.sin(state.time * 2.2 + sp.phase) * 7;
    const y = sp.y * H + py * (10 + t * 14) + hover;
    const s = depthScale(sp.y, baseS);
    const blood = LEVELS[state.selectedLevel].blood || sp.kind === 'shade';
    const alpha = (0.48 + Math.sin(state.time * 1.5 + sp.phase) * 0.14 + sp.glowBoost * 0.34);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sp.facing * s, s);

    // Outer spectral aura
    const aura = ctx.createRadialGradient(0, -34, 6, 0, -34, 58 + sp.glowBoost * 24);
    if (blood) {
      aura.addColorStop(0, `rgba(232, 74, 92, ${0.34 * alpha})`);
      aura.addColorStop(0.55, `rgba(148, 28, 42, ${0.14 * alpha})`);
      aura.addColorStop(1, 'rgba(90, 10, 20, 0)');
    } else {
      aura.addColorStop(0, `rgba(148, 224, 242, ${0.34 * alpha})`);
      aura.addColorStop(0.55, `rgba(76, 152, 182, ${0.14 * alpha})`);
      aura.addColorStop(1, 'rgba(40, 90, 120, 0)');
    }
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -34, 58 + sp.glowBoost * 24, 0, Math.PI * 2);
    ctx.fill();

    // Flowing spectral silhouette body
    const tall = sp.kind === 'watchman' || sp.kind === 'wraith' ? 1.18 : 0.96;
    ctx.scale(1, tall);
    ctx.fillStyle = blood
      ? `rgba(224, 108, 118, ${alpha * 0.58})`
      : `rgba(182, 226, 240, ${alpha * 0.58})`;

    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.quadraticCurveTo(16, -54, 17, -14);
    const wave = Math.sin(state.time * 3.1 + sp.phase) * 5;
    ctx.quadraticCurveTo(12, 2 + wave, 6, -4);
    ctx.quadraticCurveTo(0, 6 - wave, -7, -3);
    ctx.quadraticCurveTo(-14, 4 + wave, -17, -16);
    ctx.quadraticCurveTo(-16, -52, 0, -68);
    ctx.closePath();
    ctx.fill();

    // Inner bright core veil
    ctx.fillStyle = blood
      ? `rgba(255, 204, 208, ${alpha * 0.42})`
      : `rgba(232, 250, 255, ${alpha * 0.42})`;
    ctx.beginPath();
    ctx.ellipse(0, -48, 8, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Phantom eyes
    ctx.fillStyle = blood ? '#ff2c40' : '#f2fbff';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(-2.5, -52, 1.8, 0, Math.PI * 2);
    ctx.arc(3.8, -52, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Watchman holds a cold phantom lantern
    if (sp.kind === 'watchman') {
      const lx = 22;
      const ly = -28;
      ctx.fillStyle = blood ? 'rgba(255, 90, 102, 0.75)' : 'rgba(138, 232, 250, 0.78)';
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(200, 235, 245, 0.4)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(10, -34);
      ctx.lineTo(lx, ly - 4);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawStepAndSpiritParticles(W, H, dt, px, py) {
    // Boot dust / mist puffs
    for (let i = stepPuffs.length - 1; i >= 0; i--) {
      const p = stepPuffs[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += 12 * dt;
      p.alpha -= 0.48 * dt;
      if (p.alpha <= 0) {
        stepPuffs.splice(i, 1);
        continue;
      }
      ctx.fillStyle = `rgba(170, 186, 202, ${p.alpha})`;
      ctx.beginPath();
      ctx.arc(p.x * W + px * 38, p.y * H + py * 18, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Spectral sparks released when player nears a spirit
    for (let i = spiritSparks.length - 1; i >= 0; i--) {
      const s = spiritSparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.alpha -= 0.55 * dt;
      if (s.alpha <= 0) {
        spiritSparks.splice(i, 1);
        continue;
      }
      ctx.fillStyle = s.crimson
        ? `rgba(255, 130, 142, ${s.alpha})`
        : `rgba(178, 242, 255, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(s.x * W + px * 32, s.y * H + py * 14, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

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

  function drawDarkSidePaths(W, H, px, py) {
    const drawBranch = (pts, baseW) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Soft dark muddy border
      ctx.strokeStyle = 'rgba(7, 9, 11, 0.72)';
      ctx.lineWidth = baseW * 1.38;
      ctx.beginPath();
      pts.forEach(([nx, ny, d], i) => {
        const x = nx * W + px * d;
        const y = ny * H + py * (d * 0.45);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Damp dirt/ash core
      ctx.strokeStyle = 'rgba(26, 28, 32, 0.78)';
      ctx.lineWidth = baseW;
      ctx.stroke();
      ctx.restore();
    };

    const S = Math.min(W / 1280, H / 720);
    // Left dark footpath toward Old Manor & cemetery corner
    drawBranch([
      [0.44, 0.74, 34],
      [0.36, 0.71, 32],
      [0.29, 0.68, 31],
      [0.22, 0.65, 29],
      [0.14, 0.635, 28]
    ], 18 * S);

    // Right dark footpath toward Tavern, Well & Shed
    drawBranch([
      [0.57, 0.75, 34],
      [0.65, 0.73, 33],
      [0.74, 0.70, 32],
      [0.83, 0.68, 30],
      [0.91, 0.66, 29]
    ], 18 * S);

    // Worn stepping stones on both branching paths
    const stones = [
      [0.39, 0.722, 33, 9], [0.33, 0.696, 32, 8], [0.27, 0.672, 31, 7], [0.21, 0.648, 29, 6],
      [0.62, 0.738, 33, 9], [0.69, 0.716, 32, 8], [0.76, 0.694, 31, 7], [0.84, 0.676, 30, 6]
    ];
    stones.forEach(([nx, ny, d, r]) => {
      const sx = nx * W + px * d;
      const sy = ny * H + py * (d * 0.45);
      ctx.fillStyle = 'rgba(46, 52, 60, 0.56)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.45 * S, r * 0.5 * S, -0.08, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawIronArchGate(W, H, px, py, S) {
    const gx = W * 0.50 + px * 28;
    const gy = H * 0.618 + py * 12;
    const s = S * 0.78;
    const blood = LEVELS[state.selectedLevel].blood;

    ctx.save();
    ctx.translate(gx, gy);
    ctx.scale(s, s);

    // Stone pillars
    [-98, 98].forEach((ox, idx) => {
      ctx.fillStyle = '#191d24';
      ctx.fillRect(ox - 16, -96, 32, 102);
      // Cracked stone cap
      ctx.fillStyle = '#252a33';
      ctx.fillRect(ox - 20, -104, 40, 10);
      // Subtle moss streak
      ctx.fillStyle = 'rgba(26, 42, 32, 0.55)';
      ctx.fillRect(ox - 14, -84, 8, 34);
      // Rim light
      ctx.fillStyle = 'rgba(170, 194, 224, 0.2)';
      ctx.fillRect(ox + (idx === 0 ? 13 : -16), -96, 3, 96);

      // Pillar wrought-iron sconce glow
      if (state.lanternsOn) {
        const flick = 0.8 + Math.sin(state.time * 8.2 + idx * 2.1) * 0.14;
        const glow = ctx.createRadialGradient(ox, -112, 2, ox, -112, 46 * flick);
        glow.addColorStop(0, blood ? `rgba(255, 118, 124, ${0.52 * flick})` : `rgba(255, 208, 128, ${0.5 * flick})`);
        glow.addColorStop(1, 'rgba(200, 90, 30, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(ox, -112, 46 * flick, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#14161b';
      ctx.fillRect(ox - 6, -120, 12, 16);
      ctx.fillStyle = state.lanternsOn ? (blood ? '#ff8e96' : '#ffe09c') : '#29303c';
      ctx.fillRect(ox - 3.5, -116, 7, 9);
    });

    // Overhead gothic wrought-iron arch
    ctx.strokeStyle = '#0e1116';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-88, -82);
    ctx.quadraticCurveTo(0, -158, 88, -82);
    ctx.stroke();

    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-84, -68);
    ctx.quadraticCurveTo(0, -138, 84, -68);
    ctx.stroke();

    // Arch finial spikes
    for (let i = -3; i <= 3; i++) {
      const t = (i + 3) / 6;
      const ax = -76 + t * 152;
      const ay = -82 - Math.sin(t * Math.PI) * 38;
      ctx.fillStyle = '#0d1015';
      ctx.fillRect(ax - 1.5, ay - 16, 3, 18);
    }

    // Half-ajar crooked iron gate leaves
    const drawGateLeaf = (hingeX, dir, skew) => {
      ctx.save();
      ctx.translate(hingeX, 0);
      ctx.transform(1, skew, 0, 1, 0, 0);
      ctx.strokeStyle = '#11141a';
      ctx.lineWidth = 3;
      const leafW = 62;
      ctx.strokeRect(dir > 0 ? 0 : -leafW, -76, leafW, 76);
      for (let b = 1; b < 5; b++) {
        const bx = dir * (leafW * b / 5);
        ctx.beginPath();
        ctx.moveTo(bx, -84);
        ctx.lineTo(bx, 0);
        ctx.stroke();
        // Spear tip
        ctx.fillStyle = '#151921';
        ctx.beginPath();
        ctx.moveTo(bx, -92);
        ctx.lineTo(bx - 3.5, -83);
        ctx.lineTo(bx + 3.5, -83);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };
    drawGateLeaf(-84, 1, 0.08);
    drawGateLeaf(84, -1, -0.05);

    // Perched silhouette crow on right pillar
    ctx.save();
    ctx.translate(104, -104);
    const tilt = Math.sin(state.time * 0.9) > 0.85 ? -0.18 : 0.04;
    ctx.fillStyle = '#080a0e';
    ctx.beginPath();
    ctx.ellipse(0, -6, 6, 8, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(-3, -13);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-10, 2);
    ctx.lineTo(-4, 3);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    ctx.restore();
  }

  function drawCemeteryCorner(W, H, px, py, S) {
    const cx = W * 0.14 + px * 32;
    const cy = H * 0.72 + py * 14;
    const s = S * 0.82;
    const blood = LEVELS[state.selectedLevel].blood;

    // Eerie ground wisp hovering behind tombstones
    const wispGlow = ctx.createRadialGradient(cx, cy - 16 * s, 4, cx, cy - 16 * s, 72 * s);
    wispGlow.addColorStop(0, blood ? 'rgba(220, 68, 82, 0.22)' : 'rgba(110, 200, 224, 0.22)');
    wispGlow.addColorStop(1, 'rgba(60, 120, 150, 0)');
    ctx.fillStyle = wispGlow;
    ctx.beginPath();
    ctx.arc(cx, cy - 16 * s, 72 * s, 0, Math.PI * 2);
    ctx.fill();

    const graves = [
      { ox: -54, oy: -4, tilt: -0.14, h: 38, cross: false },
      { ox: -22, oy: -12, tilt: 0.08, h: 52, cross: true },
      { ox: 12, oy: -2, tilt: 0.16, h: 34, cross: false },
      { ox: 42, oy: -10, tilt: -0.07, h: 42, cross: false }
    ];

    graves.forEach((g) => {
      ctx.save();
      ctx.translate(cx + g.ox * s, cy + g.oy * s);
      ctx.rotate(g.tilt);
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#252a32';
      if (g.cross) {
        ctx.fillRect(-4.5, -g.h, 9, g.h + 2);
        ctx.fillRect(-15, -g.h + 12, 30, 7);
        ctx.strokeStyle = 'rgba(166, 192, 224, 0.2)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, -g.h + 15, 9, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-12, 2);
        ctx.lineTo(-12, -g.h + 12);
        ctx.arc(0, -g.h + 12, 12, Math.PI, 0);
        ctx.lineTo(12, 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(160, 184, 214, 0.16)';
        ctx.fillRect(-10, -g.h + 14, 2, g.h - 14);
      }
      ctx.restore();
    });
  }

  function drawWishingWell(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone base
    ctx.fillStyle = '#252a33';
    ctx.fillRect(-24, -28, 48, 30);
    ctx.fillStyle = '#1b1f27';
    ctx.fillRect(-26, -30, 52, 6);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-22, -22, 18, 9);
    ctx.strokeRect(-4, -22, 20, 9);
    ctx.strokeRect(-14, -13, 22, 10);

    // Timber posts & sagging roof
    ctx.fillStyle = '#1e1612';
    ctx.fillRect(-22, -74, 5, 46);
    ctx.fillRect(17, -74, 5, 46);
    ctx.fillStyle = '#10141a';
    ctx.beginPath();
    ctx.moveTo(-34, -68);
    ctx.lineTo(0, -96);
    ctx.lineTo(34, -66);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(170, 194, 222, 0.2)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -96);
    ctx.lineTo(34, -66);
    ctx.stroke();

    // Rope & dangling bucket
    ctx.strokeStyle = '#3a3026';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(Math.sin(state.time * 1.4) * 3, -38);
    ctx.stroke();
    ctx.fillStyle = '#2a2018';
    ctx.fillRect(-6 + Math.sin(state.time * 1.4) * 3, -38, 12, 10);
    ctx.restore();
  }

  function drawBrokenCart(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.14);
    ctx.scale(scale, scale);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 42, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Slumped wagon bed
    ctx.fillStyle = '#231b15';
    ctx.fillRect(-38, -22, 72, 18);
    ctx.strokeStyle = '#140f0c';
    ctx.lineWidth = 2;
    ctx.strokeRect(-38, -22, 72, 18);
    // Side slats
    ctx.fillStyle = '#2c221b';
    ctx.fillRect(-34, -34, 6, 14);
    ctx.fillRect(-8, -34, 6, 14);
    ctx.fillRect(18, -34, 6, 14);
    ctx.fillRect(-36, -34, 66, 5);

    // Cracked spoke wheel
    ctx.save();
    ctx.translate(-12, -2);
    ctx.strokeStyle = '#1a1410';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }

  function drawBarrelsAndCrates(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crate
    ctx.fillStyle = '#241b14';
    ctx.fillRect(-30, -24, 26, 26);
    ctx.strokeStyle = '#140e0a';
    ctx.lineWidth = 2;
    ctx.strokeRect(-30, -24, 26, 26);
    ctx.beginPath();
    ctx.moveTo(-30, -24); ctx.lineTo(-4, 2);
    ctx.stroke();

    // Barrel
    ctx.fillStyle = '#2d2118';
    ctx.beginPath();
    ctx.ellipse(10, -14, 12, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#17191f';
    ctx.fillRect(-1, -21, 22, 3);
    ctx.fillRect(-1, -8, 22, 3);
    ctx.restore();
  }

  function drawCandleShrine(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    // Low stone plinth
    ctx.fillStyle = '#232830';
    ctx.fillRect(-16, -12, 32, 14);
    ctx.fillStyle = '#181c22';
    ctx.fillRect(-20, -16, 40, 5);

    const candles = [[-10, 12], [-2, 17], [7, 10]];
    candles.forEach(([ox, h], i) => {
      ctx.fillStyle = '#cfc3aa';
      ctx.fillRect(ox - 2.2, -16 - h, 4.4, h);
      if (state.lanternsOn) {
        const flick = 0.78 + Math.sin(state.time * 11 + i * 2.3) * 0.16;
        const g = ctx.createRadialGradient(ox, -18 - h, 1, ox, -18 - h, 24 * flick);
        g.addColorStop(0, `rgba(255, 224, 140, ${0.65 * flick})`);
        g.addColorStop(1, 'rgba(240, 130, 40, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ox, -18 - h, 24 * flick, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff0b2';
        ctx.beginPath();
        ctx.arc(ox, -18 - h, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }

  function drawHangingVines(W, H, px, py) {
    ctx.save();
    ctx.strokeStyle = 'rgba(10, 15, 13, 0.78)';
    ctx.lineWidth = 2;
    const vines = [
      [0.02, 0.0, 0.24, 1],
      [0.06, 0.0, 0.18, 2.4],
      [0.94, 0.0, 0.21, 3.8],
      [0.98, 0.0, 0.27, 5.1]
    ];
    vines.forEach(([vx, vy, len, seed]) => {
      const sx = vx * W + px * 58;
      const sy = vy * H + py * 12;
      const sway = Math.sin(state.time * 1.3 + seed) * 14;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + sway * 0.6, sy + len * H * 0.55, sx + sway, sy + len * H);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawDistantHouseSilhouette(x, y, scale, tall) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#0d131c';
    if (tall) {
      // Leaning abandoned windmill / watchtower silhouette
      ctx.rotate(0.05);
      ctx.beginPath();
      ctx.moveTo(-26, 8);
      ctx.lineTo(-16, -98);
      ctx.lineTo(16, -98);
      ctx.lineTo(26, 8);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-22, -98);
      ctx.lineTo(0, -132);
      ctx.lineTo(22, -98);
      ctx.closePath();
      ctx.fill();
      // Broken windmill sails slowly creaking
      ctx.save();
      ctx.translate(0, -90);
      ctx.rotate(state.time * 0.12);
      ctx.strokeStyle = '#0b1018';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-48, 0); ctx.lineTo(48, 0);
      ctx.moveTo(0, -48); ctx.lineTo(0, 48);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeRect(-42, -8, 22, 8);
      ctx.strokeRect(20, 0, 22, 8);
      ctx.restore();
    } else {
      // Distant ruined gable house
      ctx.fillRect(-44, -46, 88, 52);
      ctx.beginPath();
      ctx.moveTo(-54, -44);
      ctx.lineTo(-8, -86);
      ctx.lineTo(50, -42);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(16, -92, 14, 42);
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

    // 4. Mid-distant pine clusters, ruined silhouettes & gnarled trees behind houses
    drawPineCluster(W * 0.04 + px * 20, H * 0.58 + py * 12, S * 0.96, '#091216');
    drawPineCluster(W * 0.16 + px * 21, H * 0.56 + py * 12, S * 0.78, '#0b151a');
    drawPineCluster(W * 0.34 + px * 22, H * 0.56 + py * 12, S * 0.72, '#0c161b');
    drawPineCluster(W * 0.43 + px * 21, H * 0.54 + py * 12, S * 0.64, '#0c151b');
    drawPineCluster(W * 0.57 + px * 21, H * 0.54 + py * 12, S * 0.68, '#0b151b');
    drawPineCluster(W * 0.65 + px * 22, H * 0.57 + py * 12, S * 0.78, '#0b151a');
    drawPineCluster(W * 0.83 + px * 21, H * 0.57 + py * 12, S * 0.82, '#0a1418');
    drawPineCluster(W * 0.95 + px * 20, H * 0.60 + py * 12, S * 0.98, '#091216');

    // Distant abandoned house & creaking windmill silhouettes in the mist
    drawDistantHouseSilhouette(W * 0.21 + px * 22, H * 0.555 + py * 11, S * 0.82, false);
    drawDistantHouseSilhouette(W * 0.79 + px * 22, H * 0.555 + py * 11, S * 0.88, true);

    drawDeadTree(W * 0.37 + px * 24, H * 0.57 + py * 12, 46 * S, -Math.PI / 2 - 0.08, 4, 2.3, '#10151c', 0.025);
    drawDeadTree(W * 0.61 + px * 24, H * 0.57 + py * 12, 44 * S, -Math.PI / 2 + 0.1, 4, 5.1, '#10151c', 0.025);
    drawDeadTree(W * 0.08 + px * 24, H * 0.62 + py * 13, 52 * S, -Math.PI / 2 + 0.12, 4, 6.4, '#0f141b', 0.022);

    // 5. Ground hillside, winding cobblestone road & dark branching pathways
    drawGroundAndRoad(W, H, px, py);
    drawDarkSidePaths(W, H, px, py);

    // 5.5 Gothic wrought-iron archway gate straddling the upper village road
    drawIronArchGate(W, H, px, py, S);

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

    // Environmental storytelling props around the abandoned houses
    drawCemeteryCorner(W, H, px, py, S);
    drawBrokenCart(W * 0.235 + px * 36, H * 0.745 + py * 16, S * 0.86);
    drawWishingWell(W * 0.825 + px * 34, H * 0.72 + py * 15, S * 0.84);
    drawBarrelsAndCrates(W * 0.695 + px * 34, H * 0.685 + py * 16, S * 0.88);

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

    // Tilted roadside signpost & flickering candle shrine on the left
    drawSignpost(W * 0.355 + px * 38, H * 0.79 + py * 18, S * 0.95);
    drawCandleShrine(W * 0.388 + px * 38, H * 0.798 + py * 18, S * 0.92);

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

    // Update explorer character & spirits
    updatePlayer(dt);
    updateSpirits(dt);

    // 9. Weeds along fences & road edges + glowing collectible world clues
    drawWeeds(W, H, px, py);
    drawWorldClues(W, H, px, py, S);

    // 9.5 Depth-sorted Player Explorer & Character Spirits
    const actors = [
      { y: player.y, draw: () => drawPlayerExplorer(W, H, px, py, S) },
      { y: companionSpirit.y + 0.01, draw: () => drawCompanionSpirit(W, H, px, py, S) },
      ...villageSpirits.map((sp) => ({
        y: sp.y,
        draw: () => drawVillageSpirit(sp, W, H, px, py, S)
      }))
    ];
    actors.sort((a, b) => a.y - b.y);
    actors.forEach((a) => a.draw());
    drawStepAndSpiritParticles(W, H, dt, px, py);

    // 10. Foreground framing gnarled dead oaks & hanging dark vines
    drawDeadTree(W * -0.015 + px * 54, H * 1.02 + py * 20, 128 * S, -Math.PI / 2 + 0.38, 5, 7.1, '#080b10', 0.022);
    drawDeadTree(W * 1.015 + px * 54, H * 1.02 + py * 20, 134 * S, -Math.PI / 2 - 0.36, 5, 9.4, '#080b10', 0.022);
    drawHangingVines(W, H, px, py);

    // 11. Rolling foreground fog, ground haze, chimney smoke & floating motes
    drawFogLayer('front', W, H, px, py);
    drawSmokeAndMotes(W, H, dt, px, py);

    // 12. Floating interaction prompt when near a house
    drawHousePrompt(W, H, px, py);

    // Subtle lightning skywash over whole scene
    if (state.lightning > 0.02) {
      ctx.fillStyle = `rgba(210, 228, 255, ${state.lightning * 0.24})`;
      ctx.fillRect(0, 0, W, H);
    }

    requestAnimationFrame(frame);
  }

  // =========================================================================
  // HOUSE INVESTIGATION
  // =========================================================================
  const INVESTIGATABLES = [
    {
      id: 'cottage',
      eyebrow: 'ABANDONED COTTAGE',
      name: "Woodcutter's Cottage",
      x: 0.10,
      y: 0.63,
      promptY: -0.11,
      radius: 0.13,
      desc: 'Cold soot drifts from the cracked chimney. The wooden door hangs loose on rusted hinges, and dried moss crawls across the shutters.',
      clue: 'Clue: Fresh claw marks run down the doorframe from the inside.'
    },
    {
      id: 'manor',
      eyebrow: 'TWO-STORY MANOR',
      name: 'Old Blackwood Manor',
      x: 0.27,
      y: 0.66,
      promptY: -0.16,
      radius: 0.14,
      desc: 'One upstairs window glows faintly with amber candlelight. You hear the slow creak of floorboards beneath the silence.',
      clue: 'Clue: A torn diary page reads — “Never answer when the chapel bell strikes thirteen.”'
    },
    {
      id: 'gate',
      eyebrow: 'IRON ARCHWAY',
      name: 'Village Chapel Gate',
      x: 0.50,
      y: 0.618,
      promptY: -0.15,
      radius: 0.13,
      desc: 'The half-ajar wrought-iron gate groans in the wind. A crow watches from the mossy stone pillar as mist curls past the bars.',
      clue: 'Clue: Three hollow notches are carved into the iron crest above the arch.'
    },
    {
      id: 'tavern',
      eyebrow: 'RUINED TAVERN',
      name: 'Hollow Lantern Tavern',
      x: 0.74,
      y: 0.665,
      promptY: -0.16,
      radius: 0.14,
      desc: 'A crooked porch lantern sways above stacked crates and damp barrels. The front door is ajar, revealing pitch-black darkness inside.',
      clue: 'Clue: Half-melted wax candles sit beside an overturned ledger dated October 1894.'
    },
    {
      id: 'shed',
      eyebrow: 'DILAPIDATED SHED',
      name: 'Abandoned Shed',
      x: 0.91,
      y: 0.65,
      promptY: -0.11,
      radius: 0.13,
      desc: 'Rotting planks lean sharply toward the dark path. An iron padlock lies snapped in the weeds outside the doorway.',
      clue: 'Clue: Someone recently dragged a heavy wooden crate toward the old wishing well.'
    }
  ];

  const investigatedIds = new Set();

  function getNearestHouse() {
    if (state.mode !== 'playing') return null;
    let best = null;
    let bestDist = Infinity;
    for (const h of INVESTIGATABLES) {
      const d = Math.hypot((player.x - h.x) * 1.15, (player.y - h.y) * 1.8);
      if (d < h.radius && d < bestDist) {
        bestDist = d;
        best = h;
      }
    }
    return best;
  }

  // World-space glowing clues placed around the houses & grounds
  const WORLD_CLUES = [
    {
      id: 'clue_cart',
      name: 'Bloodstained Letter',
      icon: '✉',
      location: 'Broken Cart',
      x: 0.235,
      y: 0.745,
      note: '“Do not trust the lanterns when the wind stops.”'
    },
    {
      id: 'clue_well',
      name: 'Rusted Iron Key',
      icon: '⚷',
      location: 'Wishing Well',
      x: 0.825,
      y: 0.72,
      note: 'An ornate chapel key pulled damp from the well rope.'
    },
    {
      id: 'clue_shrine',
      name: 'Black Wax Seal',
      icon: '✦',
      location: 'Roadside Shrine',
      x: 0.388,
      y: 0.798,
      note: 'Stamped with the crest of Oakhaven’s missing priest.'
    }
  ];

  // Hidden clues discovered inside the abandoned houses
  const HOUSE_CLUES = {
    cottage: {
      id: 'clue_cottage',
      name: 'Torn Sketch',
      icon: '◈',
      location: "Woodcutter's Cottage",
      note: 'A charcoal drawing of three shadows beneath the iron arch.'
    },
    manor: {
      id: 'clue_manor',
      name: 'Lady Blackwood’s Diary',
      icon: '🕮',
      location: 'Old Blackwood Manor',
      note: '“Never answer when the chapel bell strikes thirteen.”'
    },
    tavern: {
      id: 'clue_tavern',
      name: 'Tavern Ledger',
      icon: '⍥',
      location: 'Hollow Lantern Tavern',
      note: 'Every page after October 1894 is scratched out in ink.'
    }
  };

  const collectedClues = [];
  const collectedClueIds = new Set();
  let activeHouse = null;
  const TOTAL_CLUES = WORLD_CLUES.length + Object.keys(HOUSE_CLUES).length;

  function renderInventory() {
    ui.clueCounter.textContent = `${collectedClues.length} / ${TOTAL_CLUES}`;
    if (collectedClues.length === 0) {
      ui.inventoryList.innerHTML = '<p class="inv-empty">No clues collected yet. Explore the village and press <strong>E</strong> near glowing items or houses.</p>';
      return;
    }
    ui.inventoryList.innerHTML = collectedClues.map((c) => `
      <div class="inv-item">
        <div class="inv-icon">${c.icon}</div>
        <div class="inv-info">
          <h4>${c.name}</h4>
          <span class="inv-loc">${c.location}</span>
          <p>${c.note}</p>
        </div>
      </div>
    `).join('');
  }

  function updateProgressMeter() {
    const total = INVESTIGATABLES.length + TOTAL_CLUES;
    const done = investigatedIds.size + collectedClueIds.size;
    const pct = Math.min(100, Math.round((done / total) * 100));
    ui.progressPercent.textContent = `${pct}%`;
    ui.progressFill.style.width = `${pct}%`;
    ui.progressDetail.textContent = `${done} / ${total} discoveries`;
    ui.progressWidget.classList.toggle('complete', done >= total);
    if (done >= total) {
      showWhisper('Investigation Complete (100%) — Oakhaven’s dark secret is uncovered!', false, 6.0);
    }
  }

  function collectClue(clue) {
    if (!clue || collectedClueIds.has(clue.id)) return false;
    collectedClueIds.add(clue.id);
    collectedClues.push(clue);
    renderInventory();
    updateProgressMeter();
    audio.playSpiritChime(false);
    showWhisper(`Clue collected: ${clue.name} (${collectedClues.length}/${TOTAL_CLUES})`, false, 3.6);
    if (collectedClues.length === TOTAL_CLUES) {
      showWhisper('All 6 clues gathered! The mystery of Oakhaven is revealed.', false, 5.5);
    }
    return true;
  }

  function getNearestWorldClue() {
    if (state.mode !== 'playing') return null;
    let best = null;
    let bestDist = Infinity;
    for (const c of WORLD_CLUES) {
      if (collectedClueIds.has(c.id)) continue;
      const d = Math.hypot((player.x - c.x) * 1.15, (player.y - c.y) * 1.8);
      if (d < 0.11 && d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  function drawWorldClues(W, H, px, py, S) {
    WORLD_CLUES.forEach((c, i) => {
      if (collectedClueIds.has(c.id)) return;
      const bob = Math.sin(state.time * 3.2 + i * 1.7) * 5;
      const x = c.x * W + px * 35;
      const y = c.y * H + py * 16 + bob;
      const r = 22 * S;
      const glow = ctx.createRadialGradient(x, y - 10 * S, 2, x, y - 10 * S, r);
      glow.addColorStop(0, 'rgba(255, 224, 148, 0.72)');
      glow.addColorStop(0.5, 'rgba(229, 178, 86, 0.25)');
      glow.addColorStop(1, 'rgba(229, 178, 86, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y - 10 * S, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff3cf';
      ctx.font = `bold ${Math.max(14, 18 * S)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.icon, x, y - 10 * S);
    });
  }

  function toggleInventory() {
    if (state.mode !== 'playing') return;
    ui.inventoryPanel.classList.toggle('hidden');
  }

  function drawHousePrompt(W, H, px, py) {
    if (!ui.houseModal.classList.contains('hidden')) return;

    const worldClue = getNearestWorldClue();
    if (worldClue) {
      const bob = Math.sin(state.time * 4.2) * 3.5;
      const sx = worldClue.x * W + px * 35;
      const sy = worldClue.y * H + py * 16 - 38 + bob;
      const label = `[E] Collect ${worldClue.name}`;
      ctx.save();
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      const pw = ctx.measureText(label).width + 24;
      const ph = 30;
      const rx = Math.max(12, Math.min(W - pw - 12, sx - pw / 2));
      const ry = Math.max(12, sy - ph / 2);
      ctx.fillStyle = 'rgba(18, 14, 8, 0.9)';
      ctx.strokeStyle = 'rgba(245, 206, 118, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(rx, ry, pw, ph, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe9b2';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, rx + pw / 2, ry + ph / 2 + 0.5);
      ctx.restore();
      return;
    }

    const house = getNearestHouse();
    if (!house) return;

    const bob = Math.sin(state.time * 3.8) * 3.5;
    const sx = house.x * W + px * 30;
    const sy = (house.y + house.promptY) * H + py * 14 + bob;
    const done = investigatedIds.has(house.id);
    const label = `[E] Investigate ${house.name}${done ? ' ✓' : ''}`;

    ctx.save();
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    const tw = ctx.measureText(label).width;
    const pw = tw + 24;
    const ph = 30;
    const rx = Math.max(12, Math.min(W - pw - 12, sx - pw / 2));
    const ry = Math.max(12, sy - ph / 2);

    ctx.fillStyle = 'rgba(8, 12, 20, 0.86)';
    ctx.strokeStyle = done ? 'rgba(130, 214, 178, 0.72)' : 'rgba(229, 190, 115, 0.82)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(rx, ry, pw, ph, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f2e8d4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rx + pw / 2, ry + ph / 2 + 0.5);
    ctx.restore();
  }

  function openHouseModal(house) {
    activeHouse = house;
    const isNew = !investigatedIds.has(house.id);
    investigatedIds.add(house.id);
    if (isNew) updateProgressMeter();
    ui.houseEyebrow.textContent = house.eyebrow;
    ui.houseTitle.textContent = house.name;
    ui.houseDesc.textContent = house.desc;
    ui.houseClue.textContent = house.clue;

    const hClue = HOUSE_CLUES[house.id];
    if (hClue && !collectedClueIds.has(hClue.id)) {
      ui.btnTakeHouseClue.textContent = `COLLECT: ${hClue.name}`;
      ui.btnTakeHouseClue.classList.remove('hidden');
    } else {
      ui.btnTakeHouseClue.classList.add('hidden');
    }

    ui.houseModal.classList.remove('hidden');
    clearKeys();
    audio.playSpiritChime(LEVELS[state.selectedLevel].blood);
  }

  function closeHouseModal() {
    activeHouse = null;
    ui.houseModal.classList.add('hidden');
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
    ui.btnInventoryToggle.classList.remove('hidden');
    ui.progressWidget.classList.remove('hidden');
    ui.hint.classList.add('hidden');
    renderInventory();
    updateProgressMeter();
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
    ui.btnInventoryToggle.classList.add('hidden');
    ui.progressWidget.classList.add('hidden');
    ui.inventoryPanel.classList.add('hidden');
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
  ui.btnCloseHouse.addEventListener('click', closeHouseModal);
  ui.btnTakeHouseClue.addEventListener('click', () => {
    if (activeHouse && HOUSE_CLUES[activeHouse.id]) {
      collectClue(HOUSE_CLUES[activeHouse.id]);
      ui.btnTakeHouseClue.classList.add('hidden');
    }
  });
  ui.btnInventoryToggle.addEventListener('click', toggleInventory);
  ui.btnCloseInventory.addEventListener('click', () => ui.inventoryPanel.classList.add('hidden'));
  ui.houseModal.addEventListener('click', (e) => {
    if (e.target === ui.houseModal) closeHouseModal();
  });

  // Environment bar listeners
  ui.btnFog.addEventListener('click', cycleFog);
  ui.btnLanterns.addEventListener('click', toggleLanterns);
  ui.btnLightning.addEventListener('click', triggerLightning);
  ui.btnAudio.addEventListener('click', toggleAudio);
  ui.btnHide.addEventListener('click', toggleUI);

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.key) keys[e.key.toLowerCase()] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    if (e.code === 'Escape') {
      if (!ui.houseModal.classList.contains('hidden')) closeHouseModal();
      else if (!ui.inventoryPanel.classList.contains('hidden')) ui.inventoryPanel.classList.add('hidden');
      else if (!ui.levelsModal.classList.contains('hidden')) closeLevels();
      else if (!ui.instructionsModal.classList.contains('hidden')) closeInstructions();
      else if (state.mode === 'playing') returnToMenu();
    } else if (e.code === 'KeyI') {
      toggleInventory();
    } else if (e.code === 'KeyE') {
      if (!ui.houseModal.classList.contains('hidden')) {
        if (activeHouse && HOUSE_CLUES[activeHouse.id] && !collectedClueIds.has(HOUSE_CLUES[activeHouse.id].id)) {
          collectClue(HOUSE_CLUES[activeHouse.id]);
          ui.btnTakeHouseClue.classList.add('hidden');
        } else {
          closeHouseModal();
        }
      } else if (state.mode === 'playing') {
        const clue = getNearestWorldClue();
        if (clue) {
          collectClue(clue);
        } else {
          const house = getNearestHouse();
          if (house) openHouseModal(house);
        }
      }
    } else if (e.code === 'KeyG') cycleFog();
    else if (e.code === 'KeyL') toggleLanterns();
    else if (e.code === 'KeyT') triggerLightning();
    else if (e.code === 'KeyM') toggleAudio();
    else if (e.code === 'KeyH') toggleUI();
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.key) keys[e.key.toLowerCase()] = false;
  });

  window.addEventListener('blur', clearKeys);

  applyLevel(0);
  resize();
  requestAnimationFrame(frame);
})();
