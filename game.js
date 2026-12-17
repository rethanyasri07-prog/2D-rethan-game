const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 600;
const MAX_LEVELS = 10;

const GameState = Object.freeze({
  MENU: "MENU",
  LEVEL_SELECT: "LEVEL_SELECT",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER"
});

const Palette = Object.freeze({
  background: "#151721",
  panel: "#20232e",
  panelLight: "#292d3a",
  text: "#f6f0e5",
  muted: "#a5a2a3",
  ember: "#ff9d59",
  flame: "#f16443",
  unavailable: "#73727a",
  outline: "rgba(255, 227, 190, 0.16)"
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

  beginFrame() {
    this.resize();
    this.targets = [];
    this.context.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
    this.context.clearRect(0, 0, this.width, this.height);
    this.context.fillStyle = Palette.background;
    this.context.fillRect(0, 0, this.width, this.height);
    this.drawBackdrop();
  }

  drawBackdrop() {
    const { context: ctx } = this;
    const glow = ctx.createRadialGradient(490, 190, 15, 490, 260, 510);
    glow.addColorStop(0, "rgba(241, 100, 67, 0.16)");
    glow.addColorStop(0.55, "rgba(241, 100, 67, 0.035)");
    glow.addColorStop(1, "rgba(21, 23, 33, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.strokeStyle = "rgba(255, 227, 190, 0.035)";
    ctx.lineWidth = 1;
    for (let x = 56; x < this.width; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }
    for (let y = 40; y < this.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }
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
    const fill = !enabled
      ? "rgba(41, 45, 58, 0.58)"
      : accent
        ? hovered ? "#ffae6c" : Palette.ember
        : hovered ? "#343846" : Palette.panelLight;

    ctx.fillStyle = fill;
    ctx.strokeStyle = hovered && enabled ? "rgba(255, 190, 130, 0.7)" : Palette.outline;
    ctx.lineWidth = 1;
    this.roundRect(x, y, width, height, 9);
    ctx.fill();
    ctx.stroke();

    this.text(label, x + width / 2, detail ? y + height * 0.39 : y + height / 2, {
      size: 16,
      weight: 650,
      color: enabled && accent ? "#251914" : enabled ? Palette.text : Palette.unavailable
    });
    if (detail) {
      this.text(detail, x + width / 2, y + height * 0.72, {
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
    if (action) this.game.performAction(action);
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
      this.game.performAction(actions[this.focusedAction] ?? actions[0]);
    }
  }
}

class Game {
  constructor(canvas) {
    this.renderer = new CanvasRenderer(canvas, VIEW_WIDTH, VIEW_HEIGHT);
    this.states = new StateManager(GameState.MENU);
    this.levels = new LevelRegistry();
    this.currentLevel = null;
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

    this.render();
    requestAnimationFrame(this.loop);
  }

  requestRender() {
    if (this.frameRequested) return;
    this.frameRequested = true;
    requestAnimationFrame(() => {
      this.frameRequested = false;
      this.render();
    });
  }

  render() {
    const renderer = this.renderer;
    renderer.beginFrame();

    switch (this.states.current) {
      case GameState.MENU:
        this.renderMenu();
        break;
      case GameState.LEVEL_SELECT:
        this.renderLevelSelect();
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
      default:
        throw new Error(`Cannot render state: ${this.states.current}`);
    }
  }

  renderBrand(subtitle) {
    this.renderer.text("EMBER", VIEW_WIDTH / 2, 112, {
      size: 15,
      color: Palette.ember,
      weight: 750,
      tracking: 7
    });
    this.renderer.text("APERTURE", VIEW_WIDTH / 2, 160, {
      size: 42,
      color: Palette.text,
      weight: 760,
      tracking: 5
    });
    this.renderer.text(subtitle, VIEW_WIDTH / 2, 198, {
      size: 14,
      color: Palette.muted,
      tracking: 1
    });
  }

  renderMenu() {
    this.renderBrand("A 2D CANVAS GAME");
    this.renderer.panel(330, 250, 300, 204);
    this.renderer.text("A world awaits beyond the light.", 480, 293, {
      size: 14,
      color: Palette.muted
    });
    this.renderer.button("CHOOSE A LEVEL", 370, 327, 220, 54, "levels", { accent: true });
    this.renderer.text("10 level slots · level data is registered by the game", 480, 490, {
      size: 12,
      color: Palette.muted
    });
  }

  renderLevelSelect() {
    this.renderer.text("SELECT A LEVEL", VIEW_WIDTH / 2, 72, {
      size: 25,
      weight: 700,
      tracking: 2
    });
    this.renderer.text("Only levels with registered content can be started.", VIEW_WIDTH / 2, 106, {
      size: 13,
      color: Palette.muted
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
      this.renderer.panel(x, y, cardWidth, cardHeight, level ? Palette.panel : "rgba(32, 35, 46, 0.55)");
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

    this.renderer.button("BACK", 32, 535, 112, 42, "menu");
  }

  renderPauseOverlay() {
    this.renderer.context.fillStyle = "rgba(10, 11, 16, 0.72)";
    this.renderer.context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    this.renderer.panel(330, 205, 300, 210);
    this.renderer.text("PAUSED", 480, 253, { size: 26, weight: 700, tracking: 2 });
    this.renderer.button("RESUME", 370, 290, 220, 48, "resume", { accent: true });
    this.renderer.button("LEVEL SELECT", 370, 350, 220, 42, "levels");
  }

  renderResult(title, subtitle, actionLabel, action) {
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
    if (action === "levels") {
      this.states.change(GameState.LEVEL_SELECT);
    } else if (action === "menu") {
      this.states.change(GameState.MENU);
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
    } else if (this.states.current === GameState.LEVEL_SELECT) {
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
