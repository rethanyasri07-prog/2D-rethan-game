const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 600;
const MAX_LEVELS = 10;

const GameState = Object.freeze({
  MENU: "MENU",
  LEVEL_SELECT: "LEVEL_SELECT",
  HOW_TO_PLAY: "HOW_TO_PLAY",
  SETTINGS: "SETTINGS",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER",
  EXITED: "EXITED"
});

const Palette = Object.freeze({
  background: "#100d0b",
  panel: "#211812",
  panelLight: "#34241a",
  text: "#f7e9d8",
  muted: "#b79b83",
  ember: "#ff9a3c",
  flame: "#f35b25",
  unavailable: "#806c5d",
  outline: "rgba(255, 173, 91, 0.2)"
});

class StateManager {
  constructor(initialState) {
    this.current = initialState;
    this.previous = null;
  }

  change(nextState) {
    if (!Object.values(GameState).includes(nextState)) {
      throw new Error(`Unknown game state: ${nextState}`);
    }

    this.previous = this.current;
    this.current = nextState;
  }
}

class LevelRegistry {
  constructor() {
    this.levels = new Map();
  }

  register(level) {
    if (!level || !Number.isInteger(level.id) || level.id < 1 || level.id > MAX_LEVELS) {
      throw new TypeError(`Level id must be an integer from 1 to ${MAX_LEVELS}.`);
    }
    if (typeof level.update !== "function" || typeof level.render !== "function") {
      throw new TypeError("A level must implement update(deltaSeconds, input, game) and render(renderer, game).");
    }
    if (this.levels.has(level.id)) {
      throw new Error(`Level ${level.id} is already registered.`);
    }

    this.levels.set(level.id, Object.freeze({ ...level }));
  }

  get(id) {
    return this.levels.get(id) ?? null;
  }

  allSlots() {
    return Array.from({ length: MAX_LEVELS }, (_, index) => {
      const id = index + 1;
      return { id, level: this.get(id) };
    });
  }
}

class CanvasRenderer {
  constructor(canvas, width, height) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    if (!this.context) {
      throw new Error("Unable to create a 2D canvas rendering context.");
    }

    this.width = width;
    this.height = height;
    this.targets = [];
    this.hoveredTarget = null;
    this.clickEffect = null;
    this.buttonMotion = new Map();
    this.particles = Array.from({ length: 42 }, () => ({
      x: 470 + Math.random() * 500,
      y: 180 + Math.random() * 390,
      speed: 12 + Math.random() * 35,
      drift: (Math.random() - 0.5) * 18,
      size: 0.7 + Math.random() * 2,
      phase: Math.random() * Math.PI * 2
    }));
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
  }

  resize() {
    const bounds = this.canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(bounds.width * pixelRatio));
    const pixelHeight = Math.max(1, Math.round(bounds.height * pixelRatio));

    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }

    this.scaleX = pixelWidth / this.width;
    this.scaleY = pixelHeight / this.height;
  }

  beginFrame(timestamp = 0) {
    this.resize();
    this.targets = [];
    this.context.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
    this.context.clearRect(0, 0, this.width, this.height);
    this.context.fillStyle = Palette.background;
    this.context.fillRect(0, 0, this.width, this.height);
    this.drawBackdrop(timestamp / 1000);
  }

  drawBackdrop(time) {
    const { context: ctx } = this;
    const wall = ctx.createLinearGradient(0, 0, 0, this.height);
    wall.addColorStop(0, "#211710");
    wall.addColorStop(0.7, "#17110d");
    wall.addColorStop(1, "#100d0b");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.fillStyle = "rgba(7, 6, 5, 0.2)";
    ctx.fillRect(0, 0, this.width, 500);
    ctx.strokeStyle = "rgba(221, 153, 94, 0.055)";
    ctx.lineWidth = 2;
    for (let y = 40; y < 470; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
      const offset = y % 96 === 40 ? 0 : 35;
      for (let x = offset; x < this.width; x += 96) {
        ctx.beginPath();
        ctx.moveTo(x, y - 46);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
    }

    const floor = ctx.createLinearGradient(0, 490, 0, this.height);
    floor.addColorStop(0, "#211811");
    floor.addColorStop(1, "#0b0908");
    ctx.fillStyle = floor;
    ctx.fillRect(0, 490, this.width, 110);
    ctx.strokeStyle = "rgba(216, 145, 83, 0.07)";
    ctx.lineWidth = 1;
    for (let x = -100; x < this.width + 100; x += 150) {
      ctx.beginPath();
      ctx.moveTo(480, 490);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }

    this.drawForge(time);
    this.drawAnvil();
    this.drawParticles(time);

    const vignette = ctx.createRadialGradient(500, 300, 180, 500, 300, 650);
    vignette.addColorStop(0, "rgba(8, 6, 5, 0)");
    vignette.addColorStop(1, "rgba(5, 4, 3, 0.74)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  drawForge(time) {
    const { context: ctx } = this;
    const flicker = 0.86 + Math.sin(time * 7) * 0.06 + Math.sin(time * 12.7) * 0.04;
    const glow = ctx.createRadialGradient(793, 348, 18, 793, 348, 245);
    glow.addColorStop(0, `rgba(255, 105, 31, ${0.22 * flicker})`);
    glow.addColorStop(0.48, `rgba(219, 65, 20, ${0.1 * flicker})`);
    glow.addColorStop(1, "rgba(166, 49, 18, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(535, 100, 425, 480);

    ctx.fillStyle = "#342217";
    ctx.strokeStyle = "#704629";
    ctx.lineWidth = 4;
    this.roundRect(663, 180, 245, 338, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#1a110c";
    ctx.beginPath();
    ctx.moveTo(700, 500);
    ctx.lineTo(700, 312);
    ctx.bezierCurveTo(700, 193, 870, 193, 870, 312);
    ctx.lineTo(870, 500);
    ctx.closePath();
    ctx.fill();

    const fireGlow = ctx.createRadialGradient(785, 405, 8, 785, 405, 112);
    fireGlow.addColorStop(0, `rgba(255, 197, 91, ${0.72 * flicker})`);
    fireGlow.addColorStop(0.45, `rgba(255, 91, 28, ${0.48 * flicker})`);
    fireGlow.addColorStop(1, "rgba(184, 42, 15, 0)");
    ctx.fillStyle = fireGlow;
    ctx.fillRect(689, 300, 190, 205);

    for (let index = 0; index < 5; index += 1) {
      const x = 720 + index * 31 + Math.sin(time * 3 + index * 1.8) * 7;
      const height = 50 + (Math.sin(time * 5 + index * 2.4) + 1) * 25;
      ctx.fillStyle = index % 2 ? "#f05a21" : "#ff9d38";
      ctx.beginPath();
      ctx.moveTo(x - 15, 485);
      ctx.bezierCurveTo(x - 22, 455 - height * 0.35, x + 7, 453 - height, x + 2, 423 - height);
      ctx.bezierCurveTo(x + 33, 459 - height * 0.45, x + 18, 472, x + 20, 485);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = "#523521";
    ctx.fillRect(657, 500, 258, 22);
    ctx.fillStyle = "#8a5730";
    ctx.fillRect(654, 495, 264, 8);
  }

  drawAnvil() {
    const { context: ctx } = this;
    ctx.fillStyle = "rgba(8, 8, 8, 0.86)";
    ctx.beginPath();
    ctx.moveTo(506, 436);
    ctx.lineTo(596, 436);
    ctx.lineTo(617, 453);
    ctx.lineTo(605, 468);
    ctx.lineTo(582, 472);
    ctx.lineTo(571, 510);
    ctx.lineTo(526, 510);
    ctx.lineTo(535, 472);
    ctx.lineTo(500, 464);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(114, 75, 47, 0.28)";
    ctx.fillRect(518, 510, 93, 10);
  }

  drawParticles(time) {
    const { context: ctx } = this;
    for (const particle of this.particles) {
      particle.y -= particle.speed / 60;
      particle.x += Math.sin(time + particle.phase) * particle.drift / 120;
      if (particle.y < 115) {
        particle.y = 510;
        particle.x = 630 + Math.random() * 300;
      }
      const alpha = 0.3 + (Math.sin(time * 2 + particle.phase) + 1) * 0.27;
      ctx.fillStyle = `rgba(255, ${130 + Math.round(alpha * 80)}, 63, ${alpha})`;
      ctx.shadowColor = "#ff702a";
      ctx.shadowBlur = particle.size * 5;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  panel(x, y, width, height, fill = Palette.panel) {
    const { context: ctx } = this;
    ctx.fillStyle = fill;
    ctx.strokeStyle = Palette.outline;
    ctx.lineWidth = 1;
    this.roundRect(x, y, width, height, 14);
    ctx.fill();
    ctx.stroke();
  }

  fillRoundRect(x, y, width, height, radius, fill = Palette.panel) {
    const { context: ctx } = this;
    ctx.fillStyle = fill;
    this.roundRect(x, y, width, height, radius);
    ctx.fill();
  }

  text(value, x, y, options = {}) {
    const {
      size = 18,
      color = Palette.text,
      align = "center",
      weight = 500,
      tracking = 0
    } = options;
    const { context: ctx } = this;
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px Inter, ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";

    if (!tracking) {
      ctx.fillText(value, x, y);
      return;
    }

    const chars = [...value];
    const totalWidth = ctx.measureText(value).width + tracking * (chars.length - 1);
    let cursor = align === "center" ? x - totalWidth / 2 : x;
    if (align === "right") cursor = x - totalWidth;
    ctx.textAlign = "left";
    for (const char of chars) {
      ctx.fillText(char, cursor, y);
      cursor += ctx.measureText(char).width + tracking;
    }
  }

  button(label, x, y, width, height, action, options = {}) {
    const { enabled = true, detail = "", accent = false } = options;
    const hovered = this.hoveredTarget === action && enabled;
    const { context: ctx } = this;
    const motion = this.buttonMotion.get(action) ?? { hover: 0, pressed: 0 };
    motion.hover += ((hovered ? 1 : 0) - motion.hover) * 0.22;
    motion.pressed = Math.max(0, motion.pressed - 0.075);
    this.buttonMotion.set(action, motion);
    const lift = motion.hover * 2 + motion.pressed * 3;
    const drawY = y - lift;
    const drawX = x - motion.hover * 1.5;
    const drawWidth = width + motion.hover * 3;
    const drawHeight = height + motion.hover * 2;
    const fill = !enabled
      ? "rgba(52, 36, 26, 0.58)"
      : accent
        ? motion.hover > 0.1 ? "#ffb15e" : Palette.ember
        : motion.hover > 0.1 ? "#49301e" : Palette.panelLight;

    ctx.fillStyle = fill;
    ctx.strokeStyle = motion.hover > 0.1 && enabled ? "rgba(255, 190, 130, 0.75)" : Palette.outline;
    ctx.lineWidth = motion.hover > 0.1 ? 1.5 : 1;
    if (motion.hover > 0.1 && enabled) {
      ctx.shadowColor = "rgba(255, 118, 39, 0.45)";
      ctx.shadowBlur = 15 * motion.hover;
    }
    this.roundRect(drawX, drawY, drawWidth, drawHeight, 9);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    this.text(label, x + width / 2, detail ? y + height * 0.39 - lift : y + height / 2 - lift, {
      size: 16,
      weight: 650,
      color: enabled && accent ? "#251914" : enabled ? Palette.text : Palette.unavailable
    });
    if (detail) {
      this.text(detail, x + width / 2, y + height * 0.72 - lift, {
        size: 11,
        color: enabled ? Palette.muted : Palette.unavailable
      });
    }

    if (enabled) {
      this.targets.push({ action, x, y, width, height });
    }
  }

  roundRect(x, y, width, height, radius) {
    const { context: ctx } = this;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
  }

  activateAt(x, y) {
    const target = this.targets.find((item) =>
      x >= item.x && x <= item.x + item.width &&
      y >= item.y && y <= item.y + item.height
    );
    return target?.action ?? null;
  }

  actions() {
    return this.targets.map((target) => target.action);
  }

  setHoveredAction(action) {
    this.hoveredTarget = action;
  }

  press(action) {
    const motion = this.buttonMotion.get(action) ?? { hover: 0, pressed: 0 };
    motion.pressed = 1;
    this.buttonMotion.set(action, motion);
    const target = this.targets.find((item) => item.action === action);
    if (target) {
      this.clickEffect = {
        x: target.x + target.width / 2,
        y: target.y + target.height / 2,
        startedAt: performance.now()
      };
    }
  }

  drawClickEffect(timestamp) {
    if (!this.clickEffect) return;
    const elapsed = timestamp - this.clickEffect.startedAt;
    if (elapsed < 0 || elapsed > 360) {
      this.clickEffect = null;
      return;
    }

    const progress = elapsed / 360;
    const { context: ctx } = this;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.strokeStyle = "#ffb15e";
    ctx.lineWidth = 2;
    ctx.shadowColor = "#ff702a";
    ctx.shadowBlur = 12 * (1 - progress);
    ctx.beginPath();
    ctx.arc(this.clickEffect.x, this.clickEffect.y, 10 + progress * 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

class AudioSystem {
  constructor() {
    this.musicEnabled = true;
    this.soundEnabled = true;
    this.musicVolume = 0.32;
    this.soundVolume = 0.55;
    this.context = null;
    this.musicGain = null;
  }

  unlock() {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return;

    if (!this.context) {
      this.context = new AudioContextConstructor();
      this.musicGain = this.context.createGain();
      this.musicGain.gain.value = this.musicEnabled ? this.musicVolume : 0;
      this.musicGain.connect(this.context.destination);
      this.startMusic();
    }

    if (this.context.state === "suspended") this.context.resume();
  }

  startMusic() {
    const notes = [55, 82.41, 110.0];
    for (const [index, frequency] of notes.entries()) {
      const oscillator = this.context.createOscillator();
      const voiceGain = this.context.createGain();
      oscillator.type = index === 0 ? "sine" : "triangle";
      oscillator.frequency.value = frequency;
      voiceGain.gain.value = index === 0 ? 0.34 : 0.12;
      oscillator.connect(voiceGain);
      voiceGain.connect(this.musicGain);
      oscillator.start();
    }
  }

  playClick() {
    if (!this.soundEnabled || !this.context) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const now = this.context.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(660, now);
    oscillator.frequency.exponentialRampToValueAtTime(420, now + 0.07);
    gain.gain.setValueAtTime(this.soundVolume * 0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.09);
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = enabled;
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(
        enabled ? this.musicVolume : 0,
        this.context.currentTime,
        0.12
      );
    }
  }

  setSoundEnabled(enabled) {
    this.soundEnabled = enabled;
  }

  adjustMusicVolume(amount) {
    this.musicVolume = Math.max(0, Math.min(1, this.musicVolume + amount));
    if (this.musicEnabled && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.context.currentTime, 0.12);
    }
  }

  adjustSoundVolume(amount) {
    this.soundVolume = Math.max(0, Math.min(1, this.soundVolume + amount));
  }
}

class InputSystem {
  constructor(canvas, renderer, game) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.game = game;
    this.keysDown = new Set();
    this.keysPressed = new Set();
    this.focusedAction = 0;

    canvas.addEventListener("pointermove", (event) => this.onPointerMove(event));
    canvas.addEventListener("pointerdown", (event) => this.onPointerDown(event));
    canvas.addEventListener("keydown", (event) => this.onKeyDown(event));
    canvas.addEventListener("keyup", (event) => this.keysDown.delete(event.code));
    window.addEventListener("blur", () => this.keysDown.clear());
  }

  update() {
    const pressed = this.keysPressed;
    const state = {
      isDown: (code) => this.keysDown.has(code),
      wasPressed: (code) => pressed.has(code)
    };
    this.keysPressed = new Set();
    return state;
  }

  canvasPoint(event) {
    const bounds = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * VIEW_WIDTH / bounds.width,
      y: (event.clientY - bounds.top) * VIEW_HEIGHT / bounds.height
    };
  }

  onPointerMove(event) {
    const point = this.canvasPoint(event);
    const action = this.renderer.activateAt(point.x, point.y);
    this.renderer.setHoveredAction(action);
    this.game.requestRender();
  }

  onPointerDown(event) {
    this.canvas.focus();
    const point = this.canvasPoint(event);
    const action = this.renderer.activateAt(point.x, point.y);
    if (action) {
      this.renderer.press(action);
      this.game.performAction(action);
    }
  }

  onKeyDown(event) {
    if (!this.keysDown.has(event.code)) this.keysPressed.add(event.code);
    this.keysDown.add(event.code);
    if (event.code === "Escape") {
      event.preventDefault();
      this.game.handleEscape();
      return;
    }

    const actions = this.renderer.actions();
    if (event.code === "ArrowRight" || event.code === "ArrowDown") {
      event.preventDefault();
      if (actions.length) this.focusedAction = (this.focusedAction + 1) % actions.length;
      this.renderer.setHoveredAction(actions[this.focusedAction] ?? null);
      this.game.requestRender();
    } else if (event.code === "ArrowLeft" || event.code === "ArrowUp") {
      event.preventDefault();
      if (actions.length) this.focusedAction = (this.focusedAction - 1 + actions.length) % actions.length;
      this.renderer.setHoveredAction(actions[this.focusedAction] ?? null);
      this.game.requestRender();
    } else if ((event.code === "Enter" || event.code === "Space") && actions.length) {
      event.preventDefault();
      const action = actions[this.focusedAction] ?? actions[0];
      this.renderer.press(action);
      this.game.performAction(action);
    }
  }
}

class Game {
  constructor(canvas) {
    this.renderer = new CanvasRenderer(canvas, VIEW_WIDTH, VIEW_HEIGHT);
    this.states = new StateManager(GameState.MENU);
    this.levels = new LevelRegistry();
    this.currentLevel = null;
    this.audio = new AudioSystem();
    this.notice = "";
    this.lastTime = 0;
    this.frameRequested = false;
    this.input = new InputSystem(canvas, this.renderer, this);
    this.loop = this.loop.bind(this);
  }

  start() {
    requestAnimationFrame(this.loop);
  }

  loop(timestamp) {
    const deltaSeconds = this.lastTime === 0
      ? 0
      : Math.min((timestamp - this.lastTime) / 1000, 0.1);
    this.lastTime = timestamp;

    if (this.states.current === GameState.PLAYING && this.currentLevel) {
      this.currentLevel.update(deltaSeconds, this.input.update(), this);
    }

    this.render(timestamp);
    requestAnimationFrame(this.loop);
  }

  requestRender() {
    if (this.frameRequested) return;
    this.frameRequested = true;
    requestAnimationFrame(() => {
      this.frameRequested = false;
      this.render(performance.now());
    });
  }

  render(timestamp = this.lastTime) {
    const renderer = this.renderer;
    renderer.beginFrame(timestamp);

    switch (this.states.current) {
      case GameState.MENU:
        this.renderMenu();
        break;
      case GameState.LEVEL_SELECT:
        this.renderLevelSelect();
        break;
      case GameState.HOW_TO_PLAY:
        this.renderHowToPlay();
        break;
      case GameState.SETTINGS:
        this.renderSettings();
        break;
      case GameState.PLAYING:
        if (this.currentLevel) this.currentLevel.render(renderer, this);
        break;
      case GameState.PAUSED:
        if (this.currentLevel) this.currentLevel.render(renderer, this);
        this.renderPauseOverlay();
        break;
      case GameState.LEVEL_COMPLETE:
        this.renderResult("APERTURE STABILIZED", "The level is complete.", "Next level", "next");
        break;
      case GameState.GAME_OVER:
        this.renderResult("THE EMBER FADES", "This run has ended.", "Retry level", "retry");
        break;
      case GameState.EXITED:
        this.renderExited();
        break;
      default:
        throw new Error(`Cannot render state: ${this.states.current}`);
    }
    renderer.drawClickEffect(timestamp);
  }

  renderBrand(subtitle, x = 112, y = 116, align = "left") {
    this.renderer.text("EMBER", x, y, {
      size: 15,
      color: Palette.ember,
      weight: 750,
      tracking: 7,
      align
    });
    this.renderer.text("APERTURE", x, y + 46, {
      size: 39,
      color: Palette.text,
      weight: 760,
      tracking: 5,
      align
    });
    this.renderer.text(subtitle, x, y + 78, {
      size: 14,
      color: Palette.muted,
      tracking: 1,
      align
    });
  }

  renderMenu() {
    this.renderer.fillRoundRect(48, 48, 440, 506, 20, "rgba(12, 9, 7, 0.78)");
    this.renderBrand("FORGE YOUR WAY THROUGH THE DARK", 86, 108);
    this.renderer.text("A forgotten forge. A spark that refuses to die.", 87, 231, {
      size: 13,
      color: Palette.muted,
      align: "left"
    });

    const buttons = [
      ["PLAY GAME", "play"],
      ["LEVEL SELECT", "levels"],
      ["HOW TO PLAY", "how"],
      ["SETTINGS", "settings"],
      ["EXIT", "exit"]
    ];
    buttons.forEach(([label, action], index) => {
      this.renderer.button(label, 86, 270 + index * 52, 286, 43, action, {
        accent: index === 0
      });
    });

    this.renderer.text("A 2D CANVAS ADVENTURE", 87, 535, {
      size: 10,
      color: "#957a65",
      align: "left",
      tracking: 1
    });
    this.renderer.text("WASD / ARROWS  MOVE     ESC  PAUSE", 548, 565, {
      size: 10,
      color: "rgba(225, 190, 160, 0.72)",
      align: "right",
      tracking: 0.5
    });
  }

  renderLevelSelect() {
    this.renderer.fillRoundRect(48, 40, 864, 520, 20, "rgba(12, 9, 7, 0.78)");
    this.renderer.text("SELECT A LEVEL", VIEW_WIDTH / 2, 72, {
      size: 25,
      weight: 700,
      tracking: 2
    });
    this.renderer.text(this.notice || "Choose a forged path to continue.", VIEW_WIDTH / 2, 106, {
      size: 13,
      color: this.notice ? Palette.ember : Palette.muted
    });

    const slots = this.levels.allSlots();
    const cardWidth = 160;
    const cardHeight = 112;
    const gapX = 20;
    const gapY = 18;
    const startX = (VIEW_WIDTH - (cardWidth * 5 + gapX * 4)) / 2;
    const startY = 145;

    slots.forEach(({ id, level }, index) => {
      const col = index % 5;
      const row = Math.floor(index / 5);
      const x = startX + col * (cardWidth + gapX);
      const y = startY + row * (cardHeight + gapY);
      const action = `level:${id}`;
      const title = level?.name ?? `LEVEL ${String(id).padStart(2, "0")}`;
      this.renderer.panel(x, y, cardWidth, cardHeight, level ? Palette.panel : "rgba(35, 25, 19, 0.72)");
      this.renderer.button(title.toUpperCase(), x + 10, y + 13, cardWidth - 20, 54, action, {
        enabled: Boolean(level),
        detail: level ? "READY" : "NOT REGISTERED",
        accent: Boolean(level)
      });
      if (level?.description) {
        this.renderer.text(level.description, x + cardWidth / 2, y + 87, {
          size: 10,
          color: Palette.muted
        });
      }
    });

    this.renderer.button("BACK", 72, 507, 112, 42, "menu");
  }

  renderHowToPlay() {
    this.renderer.fillRoundRect(88, 69, 784, 460, 20, "rgba(12, 9, 7, 0.84)");
    this.renderer.text("HOW TO PLAY", VIEW_WIDTH / 2, 111, {
      size: 25,
      weight: 700,
      tracking: 2
    });
    this.renderer.text("Keep your bearings. Follow the ember.", VIEW_WIDTH / 2, 146, {
      size: 14,
      color: Palette.muted
    });

    const instructions = [
      ["MOVE", "Use WASD or the arrow keys to move through a level."],
      ["INTERACT", "Press E or Enter to interact with objects and apertures."],
      ["PAUSE", "Press Escape at any time to pause or return to the menu."],
      ["CONTINUE", "Choose Play Game to begin, or select an available level."]
    ];
    instructions.forEach(([heading, description], index) => {
      const y = 207 + index * 61;
      this.renderer.text(heading, 142, y, {
        size: 13,
        color: Palette.ember,
        weight: 700,
        align: "left",
        tracking: 1
      });
      this.renderer.text(description, 142, y + 24, {
        size: 14,
        color: Palette.text,
        align: "left"
      });
    });
    this.renderer.button("BACK TO MENU", 142, 465, 180, 44, "menu");
  }

  renderSettings() {
    this.renderer.fillRoundRect(150, 70, 660, 500, 20, "rgba(12, 9, 7, 0.86)");
    this.renderer.text("SETTINGS", VIEW_WIDTH / 2, 111, {
      size: 25,
      weight: 700,
      tracking: 2
    });
    this.renderer.text("Tune the forge to your liking.", VIEW_WIDTH / 2, 145, {
      size: 14,
      color: Palette.muted
    });

    this.renderer.text("BACKGROUND MUSIC", 205, 215, {
      size: 13,
      color: Palette.ember,
      weight: 700,
      align: "left",
      tracking: 1
    });
    this.renderer.text(this.audio.musicEnabled ? "ON" : "OFF", 757, 215, {
      size: 13,
      color: this.audio.musicEnabled ? Palette.ember : Palette.muted,
      weight: 700,
      align: "right"
    });
    this.renderer.button(this.audio.musicEnabled ? "MUSIC: ON" : "MUSIC: OFF", 205, 234, 550, 44, "toggle_music", {
      accent: this.audio.musicEnabled
    });
    this.renderVolumeControl("MUSIC VOLUME", this.audio.musicVolume, 205, 294, "music_volume");

    this.renderer.text("SOUND EFFECTS", 205, 378, {
      size: 13,
      color: Palette.ember,
      weight: 700,
      align: "left",
      tracking: 1
    });
    this.renderer.button(this.audio.soundEnabled ? "SOUND: ON" : "SOUND: OFF", 205, 397, 550, 44, "toggle_sound", {
      accent: this.audio.soundEnabled
    });
    this.renderVolumeControl("SOUND VOLUME", this.audio.soundVolume, 205, 455, "sound_volume");
    this.renderer.button("BACK TO MENU", 72, 519, 180, 42, "menu");
  }

  renderVolumeControl(label, value, x, y, actionPrefix) {
    this.renderer.text(label, x, y + 12, {
      size: 11,
      color: Palette.muted,
      align: "left",
      tracking: 0.7
    });
    this.renderer.panel(x + 170, y + 3, 280, 18, "#17110d");
    this.renderer.fillRoundRect(x + 172, y + 5, 276 * value, 14, 6, Palette.ember);
    this.renderer.button("−", x + 468, y - 2, 42, 30, `${actionPrefix}:down`);
    this.renderer.button("+", x + 516, y - 2, 42, 30, `${actionPrefix}:up`);
    this.renderer.text(`${Math.round(value * 100)}%`, x + 570, y + 12, {
      size: 11,
      color: Palette.text,
      align: "right"
    });
  }

  renderExited() {
    this.renderer.fillRoundRect(230, 175, 500, 250, 20, "rgba(12, 9, 7, 0.88)");
    this.renderer.text("THE FORGE GROWS QUIET", VIEW_WIDTH / 2, 237, {
      size: 24,
      weight: 700,
      tracking: 1
    });
    this.renderer.text("You can close this browser tab to leave the game.", VIEW_WIDTH / 2, 283, {
      size: 14,
      color: Palette.muted
    });
    this.renderer.button("RETURN TO MENU", 370, 326, 220, 48, "menu", { accent: true });
  }

  renderPauseOverlay() {
    this.renderer.context.fillStyle = "rgba(10, 7, 5, 0.78)";
    this.renderer.context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    this.renderer.panel(330, 205, 300, 210);
    this.renderer.text("PAUSED", 480, 253, { size: 26, weight: 700, tracking: 2 });
    this.renderer.button("RESUME", 370, 290, 220, 48, "resume", { accent: true });
    this.renderer.button("LEVEL SELECT", 370, 350, 220, 42, "levels");
  }

  renderResult(title, subtitle, actionLabel, action) {
    this.renderer.fillRoundRect(260, 155, 440, 290, 20, "rgba(12, 9, 7, 0.88)");
    this.renderer.panel(300, 195, 360, 220);
    this.renderer.text(title, 480, 252, { size: 24, weight: 700, tracking: 1 });
    this.renderer.text(subtitle, 480, 291, { size: 14, color: Palette.muted });
    const nextLevel = this.currentLevel ? this.levels.get(this.currentLevel.id + 1) : null;
    this.renderer.button(actionLabel.toUpperCase(), 365, 327, 230, 48, action, {
      enabled: action !== "next" || Boolean(nextLevel),
      accent: action !== "next" || Boolean(nextLevel)
    });
    this.renderer.button("LEVEL SELECT", 410, 390, 140, 38, "levels");
  }

  performAction(action) {
    this.audio.unlock();
    this.audio.playClick();

    if (action === "levels") {
      this.notice = "";
      this.states.change(GameState.LEVEL_SELECT);
    } else if (action === "menu") {
      this.notice = "";
      this.states.change(GameState.MENU);
    } else if (action === "play") {
      const firstLevel = this.levels.allSlots().find(({ level }) => level);
      if (firstLevel) {
        this.startLevel(firstLevel.id);
      } else {
        this.notice = "No levels are registered yet. Choose an available level when content is added.";
        this.states.change(GameState.LEVEL_SELECT);
      }
    } else if (action === "how") {
      this.states.change(GameState.HOW_TO_PLAY);
    } else if (action === "settings") {
      this.states.change(GameState.SETTINGS);
    } else if (action === "toggle_music") {
      this.audio.setMusicEnabled(!this.audio.musicEnabled);
    } else if (action === "toggle_sound") {
      this.audio.setSoundEnabled(!this.audio.soundEnabled);
    } else if (action === "music_volume:down") {
      this.audio.adjustMusicVolume(-0.1);
    } else if (action === "music_volume:up") {
      this.audio.adjustMusicVolume(0.1);
    } else if (action === "sound_volume:down") {
      this.audio.adjustSoundVolume(-0.1);
    } else if (action === "sound_volume:up") {
      this.audio.adjustSoundVolume(0.1);
    } else if (action === "exit") {
      window.close();
      this.states.change(GameState.EXITED);
    } else if (action === "resume" && this.states.current === GameState.PAUSED) {
      this.states.change(GameState.PLAYING);
    } else if (action === "retry" && this.currentLevel) {
      this.startLevel(this.currentLevel.id);
    } else if (action === "next" && this.currentLevel && this.levels.get(this.currentLevel.id + 1)) {
      this.startLevel(this.currentLevel.id + 1);
    } else if (action.startsWith("level:")) {
      const levelId = Number(action.slice("level:".length));
      if (this.levels.get(levelId)) this.startLevel(levelId);
    }
    this.requestRender();
  }

  startLevel(levelId) {
    const level = this.levels.get(levelId);
    if (!level) {
      throw new Error(`Cannot start level ${levelId}: no level content is registered.`);
    }

    this.currentLevel?.dispose?.();
    this.currentLevel = level;
    level.reset?.(this);
    this.states.change(GameState.PLAYING);
  }

  handleEscape() {
    if (this.states.current === GameState.PLAYING) {
      this.states.change(GameState.PAUSED);
    } else if (this.states.current === GameState.PAUSED) {
      this.states.change(GameState.PLAYING);
    } else if (this.states.current !== GameState.MENU) {
      this.states.change(GameState.MENU);
    }
    this.requestRender();
  }

  completeLevel() {
    if (this.states.current !== GameState.PLAYING) return;
    this.states.change(GameState.LEVEL_COMPLETE);
    this.requestRender();
  }

  endGame() {
    if (this.states.current !== GameState.PLAYING) return;
    this.states.change(GameState.GAME_OVER);
    this.requestRender();
  }
}

const canvas = document.querySelector("#game-canvas");
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("The game canvas element #game-canvas was not found.");
}

const game = new Game(canvas);
game.start();

export { Game, GameState, LevelRegistry, StateManager, game };
