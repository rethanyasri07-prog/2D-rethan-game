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

    this.levels.set(
      level.id,
      Object.freeze(Object.assign(Object.create(Object.getPrototypeOf(level)), level))
    );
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
    this.interactions = [];
    this.hoveredTarget = null;
    this.hoveredInteraction = null;
    this.clickEffect = null;
    this.buttonMotion = new Map();
    this.particles = Array.from({ length: 42 }, () => ({
      x: 300 + Math.random() * 360,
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
    this.interactions = [];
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

    ctx.fillStyle = "rgba(7, 6, 5, 0.28)";
    ctx.fillRect(0, 0, this.width, 500);
    ctx.strokeStyle = "rgba(221, 153, 94, 0.07)";
    ctx.lineWidth = 1.5;
    for (let y = 38; y < 470; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
      const offset = Math.floor(y / 44) % 2 ? 40 : 0;
      for (let x = offset; x < this.width; x += 112) {
        ctx.beginPath();
        ctx.moveTo(x, y - 42);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
    }

    ctx.fillStyle = "#19120d";
    ctx.fillRect(0, 0, 34, 500);
    ctx.fillRect(this.width - 34, 0, 34, 500);
    ctx.fillStyle = "#3a271b";
    ctx.fillRect(31, 0, 9, 500);
    ctx.fillRect(this.width - 40, 0, 9, 500);
    ctx.fillStyle = "rgba(8, 6, 5, 0.6)";
    ctx.fillRect(0, 462, this.width, 30);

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

    this.drawGear(260, 292, 42, 12, time, "#a26b3e");
    this.drawGear(710, 320, 32, 10, -time * 0.55, "#765137");
    this.drawBellows(time);
    this.drawForge(time);
    this.drawAnvil();
    this.drawWallTools();
    this.drawSmoke(time);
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
    const glow = ctx.createRadialGradient(480, 370, 18, 480, 370, 310);
    glow.addColorStop(0, `rgba(255, 105, 31, ${0.25 * flicker})`);
    glow.addColorStop(0.48, `rgba(219, 65, 20, ${0.11 * flicker})`);
    glow.addColorStop(1, "rgba(166, 49, 18, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(190, 90, 580, 490);

    ctx.fillStyle = "#2b2018";
    ctx.strokeStyle = "#795338";
    ctx.lineWidth = 5;
    this.roundRect(350, 190, 260, 324, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#17100c";
    ctx.fillRect(432, 117, 96, 91);
    ctx.fillStyle = "#443020";
    ctx.fillRect(423, 109, 114, 13);
    ctx.fillStyle = "#21170f";
    ctx.fillRect(440, 127, 80, 77);
    ctx.strokeStyle = "#795338";
    ctx.lineWidth = 3;
    ctx.strokeRect(432, 117, 96, 91);

    ctx.fillStyle = "#17100c";
    ctx.beginPath();
    ctx.moveTo(382, 478);
    ctx.lineTo(382, 335);
    ctx.bezierCurveTo(382, 238, 578, 238, 578, 335);
    ctx.lineTo(578, 478);
    ctx.closePath();
    ctx.fill();

    const fireGlow = ctx.createRadialGradient(480, 400, 8, 480, 400, 130);
    fireGlow.addColorStop(0, `rgba(255, 197, 91, ${0.78 * flicker})`);
    fireGlow.addColorStop(0.45, `rgba(255, 91, 28, ${0.52 * flicker})`);
    fireGlow.addColorStop(1, "rgba(184, 42, 15, 0)");
    ctx.fillStyle = fireGlow;
    ctx.fillRect(378, 290, 204, 198);

    for (let index = 0; index < 6; index += 1) {
      const x = 402 + index * 31 + Math.sin(time * 3 + index * 1.8) * 7;
      const height = 36 + (Math.sin(time * 5 + index * 2.4) + 1) * 25;
      ctx.fillStyle = index % 2 ? "#f05a21" : "#ff9d38";
      ctx.beginPath();
      ctx.moveTo(x - 15, 474);
      ctx.bezierCurveTo(x - 22, 448 - height * 0.35, x + 7, 445 - height, x + 2, 421 - height);
      ctx.bezierCurveTo(x + 33, 450 - height * 0.45, x + 18, 464, x + 20, 474);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = "#453020";
    ctx.fillRect(336, 490, 288, 28);
    ctx.fillStyle = "#8a5730";
    ctx.fillRect(332, 485, 296, 8);
    ctx.fillStyle = "#332319";
    ctx.fillRect(365, 518, 20, 22);
    ctx.fillRect(575, 518, 20, 22);
    for (const x of [365, 595]) {
      ctx.fillStyle = "#c18a51";
      ctx.beginPath();
      ctx.arc(x, 218, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, 468, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawGear(x, y, radius, teeth, time, color) {
    const { context: ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 0.12);
    ctx.shadowColor = "rgba(0, 0, 0, 0.8)";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#17110d";
    ctx.strokeStyle = "#4d3827";
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let tooth = 0; tooth < teeth * 4; tooth += 1) {
      const angle = tooth * Math.PI * 2 / (teeth * 4);
      const toothRadius = tooth % 4 < 2 ? radius : radius * 0.78;
      const pointX = Math.cos(angle) * toothRadius;
      const pointY = Math.sin(angle) * toothRadius;
      if (tooth === 0) ctx.moveTo(pointX, pointY);
      else ctx.lineTo(pointX, pointY);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#241911";
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.46, 0);
    ctx.lineTo(radius * 0.46, 0);
    ctx.moveTo(0, -radius * 0.46);
    ctx.lineTo(0, radius * 0.46);
    ctx.stroke();
    ctx.restore();
  }

  drawBellows(time) {
    const { context: ctx } = this;
    const squeeze = Math.sin(time * 2.4) * 5;
    ctx.save();
    ctx.strokeStyle = "#68462d";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(238, 382);
    ctx.lineTo(351, 382);
    ctx.stroke();
    ctx.fillStyle = "#3d2b1d";
    ctx.strokeStyle = "#8a603a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(118, 337);
    ctx.lineTo(184, 325 + squeeze);
    ctx.lineTo(247, 350);
    ctx.lineTo(247, 408);
    ctx.lineTo(184, 430);
    ctx.lineTo(118, 411);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#b17a47";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(126, 332);
    ctx.lineTo(126, 416);
    ctx.moveTo(238, 345);
    ctx.lineTo(238, 412);
    ctx.stroke();
    ctx.fillStyle = "#b17a47";
    ctx.fillRect(105, 368, 16, 10);
    ctx.fillRect(246, 375, 22, 10);
    ctx.restore();
  }

  drawWallTools() {
    const { context: ctx } = this;
    ctx.save();
    ctx.strokeStyle = "#60452f";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(824, 290);
    ctx.lineTo(824, 385);
    ctx.moveTo(855, 286);
    ctx.lineTo(855, 378);
    ctx.stroke();
    ctx.fillStyle = "#272019";
    ctx.strokeStyle = "#8d633d";
    ctx.lineWidth = 2;
    this.roundRect(810, 276, 28, 17, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(848, 286);
    ctx.lineTo(864, 277);
    ctx.lineTo(870, 285);
    ctx.lineTo(855, 296);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawSmoke(time) {
    const { context: ctx } = this;
    for (let index = 0; index < 7; index += 1) {
      const progress = (time * 0.12 + index / 7) % 1;
      const drift = Math.sin(time * 0.9 + index * 1.6) * (8 + progress * 24);
      const x = 480 + drift;
      const y = 109 - progress * 132;
      const radius = 8 + progress * 16;
      const alpha = (1 - progress) * (0.23 + Math.sin(time * 1.7 + index) ** 2 * 0.08);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(time + index) * 0.18);
      ctx.fillStyle = `rgba(115, 107, 96, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.2, radius * 0.75, 0, 0, Math.PI * 2);
      ctx.ellipse(-radius * 0.65, radius * 0.18, radius * 0.78, radius * 0.58, 0, 0, Math.PI * 2);
      ctx.ellipse(radius * 0.65, radius * 0.2, radius * 0.82, radius * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawIris(x, y, radius, rotation, opening, focus, time, aligned) {
    const { context: ctx } = this;
    const centerRadius = radius * (0.12 + opening * 0.64);
    const bladeCount = 7;

    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = aligned ? "#ffd078" : "#f36a2d";
    ctx.shadowBlur = aligned ? 24 : 12;
    ctx.fillStyle = "#160e09";
    ctx.beginPath();
    ctx.arc(0, 0, radius + 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.clip();
    const fire = ctx.createRadialGradient(0, 0, 2, 0, 0, radius);
    fire.addColorStop(0, `rgba(255, 215, 120, ${0.42 + opening * 0.45})`);
    fire.addColorStop(0.55, `rgba(246, 94, 31, ${0.28 + opening * 0.32})`);
    fire.addColorStop(1, "rgba(102, 27, 12, 0.95)");
    ctx.fillStyle = fire;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.globalAlpha = 0.5 + focus * 0.4;
    for (let index = 0; index < 4; index += 1) {
      const flameX = Math.sin(time * 2.4 + index * 1.7) * radius * 0.4;
      const flameHeight = radius * (0.38 + 0.08 * Math.sin(time * 4 + index));
      ctx.fillStyle = index % 2 ? "#ff7a2d" : "#ffd078";
      ctx.beginPath();
      ctx.moveTo(flameX - radius * 0.16, radius * 0.58);
      ctx.quadraticCurveTo(flameX - radius * 0.05, radius * 0.12, flameX, -flameHeight);
      ctx.quadraticCurveTo(flameX + radius * 0.24, radius * 0.12, flameX + radius * 0.12, radius * 0.58);
      ctx.closePath();
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    const bladeWidth = radius * 0.39;
    for (let blade = 0; blade < bladeCount; blade += 1) {
      const bladeAngle = rotation + blade * Math.PI * 2 / bladeCount + (1 - opening) * 0.42;
      ctx.save();
      ctx.rotate(bladeAngle);
      const metal = ctx.createLinearGradient(centerRadius, -bladeWidth, radius, bladeWidth);
      metal.addColorStop(0, "#bc7842");
      metal.addColorStop(0.45, blade % 2 ? "#69432c" : "#8a5634");
      metal.addColorStop(1, "#38241a");
      ctx.fillStyle = metal;
      ctx.strokeStyle = "rgba(255, 202, 143, 0.45)";
      ctx.lineWidth = Math.max(0.8, radius * 0.018);
      ctx.beginPath();
      ctx.moveTo(centerRadius, -bladeWidth * 0.16);
      ctx.bezierCurveTo(centerRadius + radius * 0.16, -bladeWidth * 0.52, radius * 0.76, -bladeWidth * 0.66, radius * 0.96, -bladeWidth * 0.34);
      ctx.lineTo(radius * 0.98, bladeWidth * 0.3);
      ctx.bezierCurveTo(radius * 0.74, bladeWidth * 0.62, centerRadius + radius * 0.18, bladeWidth * 0.5, centerRadius, bladeWidth * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    ctx.strokeStyle = aligned ? "#ffd078" : "rgba(255, 190, 130, 0.9)";
    ctx.lineWidth = Math.max(2, radius * 0.045);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#2a1a12";
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawAnvil() {
    const { context: ctx } = this;
    ctx.fillStyle = "rgba(8, 8, 8, 0.86)";
    ctx.beginPath();
    ctx.moveTo(238, 439);
    ctx.lineTo(315, 439);
    ctx.lineTo(339, 453);
    ctx.lineTo(328, 467);
    ctx.lineTo(308, 472);
    ctx.lineTo(300, 508);
    ctx.lineTo(263, 508);
    ctx.lineTo(270, 472);
    ctx.lineTo(235, 464);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#563a27";
    ctx.fillRect(248, 432, 86, 8);
    ctx.fillStyle = "rgba(114, 75, 47, 0.38)";
    ctx.fillRect(244, 508, 78, 10);
    ctx.strokeStyle = "rgba(194, 143, 88, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(258, 515);
    ctx.lineTo(310, 515);
    ctx.stroke();
  }

  drawParticles(time) {
    const { context: ctx } = this;
    for (const particle of this.particles) {
      particle.y -= particle.speed / 60;
      particle.x += Math.sin(time + particle.phase) * particle.drift / 120;
      if (particle.y < 115) {
        particle.y = 510;
        particle.x = 360 + Math.random() * 240;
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

  interaction(id, x, y, width, height, label = "Interact") {
    const zone = { id, x, y, width, height, label };
    this.interactions.push(zone);

    if (this.hoveredInteraction === id) {
      const { context: ctx } = this;
      ctx.strokeStyle = Palette.ember;
      ctx.lineWidth = 2;
      ctx.shadowColor = Palette.flame;
      ctx.shadowBlur = 12;
      this.roundRect(x, y, width, height, 8);
      ctx.stroke();
      ctx.shadowBlur = 0;
      this.text(label, x + width / 2, y - 15, {
        size: 12,
        color: Palette.ember,
        weight: 650
      });
    }
  }

  interactionAt(x, y) {
    for (let index = this.interactions.length - 1; index >= 0; index -= 1) {
      const item = this.interactions[index];
      if (
        x >= item.x && x <= item.x + item.width &&
        y >= item.y && y <= item.y + item.height
      ) return item;
    }
    return null;
  }

  nearestInteraction(x, y, maxDistance = Infinity, isEligible = () => true) {
    let nearest = null;
    let nearestDistance = maxDistance;
    for (const item of this.interactions) {
      if (!isEligible(item)) continue;
      const centerX = item.x + item.width / 2;
      const centerY = item.y + item.height / 2;
      const distance = Math.hypot(centerX - x, centerY - y);
      if (distance <= nearestDistance) {
        nearest = item;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  actions() {
    return this.targets.map((target) => target.action);
  }

  setHoveredAction(action) {
    this.hoveredTarget = action;
  }

  setHoveredInteraction(id) {
    this.hoveredInteraction = id;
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

  playBeat(accent = false) {
    if (!this.soundEnabled || !this.context) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const now = this.context.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(accent ? 1046 : 784, now);
    gain.gain.setValueAtTime(this.soundVolume * (accent ? 0.12 : 0.075), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.06);
  }

  playTimingFeedback(judgement) {
    if (!this.soundEnabled || !this.context) return;
    const frequencies = { perfect: 988, good: 698, miss: 196 };
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const now = this.context.currentTime;
    oscillator.type = judgement === "miss" ? "triangle" : "sine";
    oscillator.frequency.setValueAtTime(frequencies[judgement], now);
    gain.gain.setValueAtTime(this.soundVolume * 0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.14);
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

class RhythmClock {
  constructor() {
    this.beatDuration = 0.9;
    this.elapsed = 0;
    this.beatIndex = 0;
    this.perfectWindow = 0.1;
    this.goodWindow = 0.23;
  }

  reset(audio) {
    this.elapsed = 0;
    this.beatIndex = 0;
    audio.playBeat(true);
  }

  update(deltaSeconds, audio) {
    this.elapsed += deltaSeconds;
    const nextBeatIndex = Math.floor(this.elapsed / this.beatDuration);
    while (this.beatIndex < nextBeatIndex) {
      this.beatIndex += 1;
      audio.playBeat(this.beatIndex % 3 === 0);
    }
  }

  get beatOffset() {
    const phase = this.elapsed % this.beatDuration;
    return phase <= this.beatDuration / 2
      ? phase
      : phase - this.beatDuration;
  }

  get nearestBeatIndex() {
    return Math.round(this.elapsed / this.beatDuration);
  }

  judge() {
    const offset = Math.abs(this.beatOffset);
    if (offset <= this.perfectWindow) return { grade: "perfect", offset };
    if (offset <= this.goodWindow) return { grade: "good", offset };
    return { grade: "miss", offset };
  }
}

const MECHANICAL_CONTROLS = Object.freeze({
  aperture: Object.freeze({ x: 730, y: 500, radius: 36 }),
  focus: Object.freeze({ x: 822, y: 500, left: 788, right: 856 }),
  shutter: Object.freeze({ x: 904, top: 478, bottom: 540, hitWidth: 30 })
});
const MECHANICAL_CONTROL_DOCK = Object.freeze({ x: 690, y: 420, width: 250, height: 160 });

class CinderHearthLevel {
  constructor() {
    this.id = 1;
    this.name = "The First Ember";
    this.description = "Wake the first forge ember";
    this.state = {
      stage: 0,
      feedback: "Turn Node 01, focus Node 02, then open the shutter.",
      aligned: false,
      lightRemaining: 0,
      judgement: "",
      judgementRemaining: 0,
      attempts: 0,
      score: 0,
      misses: 0,
      patternHits: 0,
      feedbackRemaining: 0,
      captured: false
    };
    this.lightDuration = 3.6;
    this.captureTarget = { x: 630, y: 340, rotation: 0.86, focus: 0.65 };
    this.pattern = ["TAP", "REST", "TAP"];
  }

  reset(game) {
    this.state.stage = 0;
    this.state.feedback = "Turn Node 01, focus Node 02, then open the shutter.";
    this.state.aligned = false;
    this.state.lightRemaining = 0;
    this.state.judgement = "";
    this.state.judgementRemaining = 0;
    this.state.attempts = 0;
    this.state.score = 0;
    this.state.misses = 0;
    this.state.patternHits = 0;
    this.state.feedbackRemaining = 0;
    this.state.captured = false;
    game.setApertureRotation(0);
    game.setShutterOpening(0.18);
    game.setFocus(0.5);
  }

  alignment(game) {
    const angleError = Math.abs(Math.atan2(
      Math.sin(game.mechanics.apertureRotation - this.captureTarget.rotation),
      Math.cos(game.mechanics.apertureRotation - this.captureTarget.rotation)
    ));
    const focusError = Math.abs(game.mechanics.focus - this.captureTarget.focus);
    return {
      angleError,
      focusError,
      rotationAligned: angleError <= 0.12,
      focusAligned: focusError <= 0.045,
      shutterOpen: game.mechanics.shutterOpening >= 0.78
    };
  }

  resetPattern(game) {
    this.state.patternHits = 0;
    this.state.lightRemaining = 0;
    game.setShutterOpening(0.18);
  }

  registerMiss(game, feedback) {
    this.state.misses += 1;
    this.state.judgement = "miss";
    this.state.judgementRemaining = 0.9;
    this.state.feedbackRemaining = 1.5;
    this.state.feedback = feedback;
    this.resetPattern(game);
    game.audio.playTimingFeedback("miss");
    if (this.state.misses >= 3) {
      this.state.feedback = "Three misses — restart the ember and try again.";
      game.endGame();
    }
  }

  interact(id, game) {
    if (id !== "aperture" || this.state.captured) return;
    const timingGrade = game.rhythm.judge().grade;
    const beatSlot = game.rhythm.nearestBeatIndex % this.pattern.length;
    const restStep = beatSlot === 1;
    const missingFirstTap = beatSlot === 2 && this.state.patternHits === 0;
    const wrongPatternStep = restStep || missingFirstTap;
    this.state.attempts += 1;

    if (timingGrade === "miss" || wrongPatternStep) {
      this.registerMiss(game, wrongPatternStep
        ? restStep
          ? "REST on beat 2. Restart with TAP on beat 1."
          : "Start with TAP on beat 1, then REST and TAP."
        : "MISS — reopen the shutter and restart TAP · REST · TAP.");
      return;
    }

    const { rotationAligned, focusAligned, shutterOpen } = this.alignment(game);
    if (!rotationAligned || !focusAligned || !shutterOpen) {
      this.registerMiss(game, !rotationAligned
        ? "Turn Node 01 until its blade tick meets the target."
        : !focusAligned
          ? "Tune Node 02 until the focus marker meets its notch."
          : "Open the shutter with X or its slider before the pattern.");
      return;
    }

    this.state.judgement = timingGrade;
    this.state.judgementRemaining = 0.9;
    this.state.feedbackRemaining = 1.5;
    this.state.score += timingGrade === "perfect" ? 100 : 65;
    game.audio.playTimingFeedback(timingGrade);

    if (beatSlot === 0) {
      this.state.patternHits = 1;
      this.state.lightRemaining = this.lightDuration;
      this.state.feedback = "TAP caught. Hold REST, then TAP on beat 3.";
      return;
    }

    if (beatSlot === 2 && this.state.patternHits === 1 && this.state.lightRemaining > 0) {
      this.state.patternHits = 2;
      this.state.captured = true;
      this.state.stage = 1;
      this.state.feedback = "Silhouette captured — the first ember is yours!";
      game.completeLevel();
    }
  }

  update(deltaSeconds, input, game) {
    if (this.state.captured) return;

    this.state.judgementRemaining = Math.max(0, this.state.judgementRemaining - deltaSeconds);
    this.state.feedbackRemaining = Math.max(0, this.state.feedbackRemaining - deltaSeconds);
    const lightWasActive = this.state.lightRemaining > 0;
    this.state.lightRemaining = Math.max(0, this.state.lightRemaining - deltaSeconds);
    if (lightWasActive && this.state.lightRemaining === 0) {
      if (this.state.patternHits > 0) {
        this.state.attempts += 1;
        this.registerMiss(game, "Light faded. Reopen the shutter and restart the pattern.");
        if (game.states.current !== GameState.PLAYING) return;
      } else {
        this.resetPattern(game);
      }
    }

    const { angleError, focusError, rotationAligned, focusAligned, shutterOpen } = this.alignment(game);
    this.state.aligned = rotationAligned && focusAligned && shutterOpen && this.state.lightRemaining > 0;
    if (this.state.feedbackRemaining <= 0) {
      if (!rotationAligned) {
        this.state.feedback = angleError < 0.5
          ? "Almost aligned — fine-tune Node 01."
          : "Rotate Node 01 toward the marked blade tick.";
      } else if (!focusAligned) {
        this.state.feedback = game.mechanics.focus < this.captureTarget.focus
          ? "Node 02 is soft — raise the furnace focus."
          : "Node 02 is tight — lower the furnace focus.";
      } else if (!shutterOpen) {
        this.state.feedback = "Hold X or drag the shutter slider open.";
      } else if (this.state.patternHits === 0) {
        this.state.feedback = "Follow the pattern: TAP · REST · TAP.";
      } else {
        this.state.feedback = "Light is fading — finish the pattern with TAP on beat 3.";
      }
    }
  }

  render(renderer, game) {
    const { context: ctx } = renderer;
    const mechanics = game.mechanics;
    const { angleError, focusError, rotationAligned, focusAligned, shutterOpen } = this.alignment(game);
    const focusAccuracy = Math.round(Math.max(0, 1 - focusError / 0.3) * 100);
    const bladeAccuracy = Math.round(Math.max(0, 1 - angleError / Math.PI) * 100);
    const geometryAligned = rotationAligned && focusAligned;

    renderer.fillRoundRect(38, 42, 390, 202, 16, "rgba(12, 9, 7, 0.84)");
    renderer.text("THE FIRST EMBER", 64, 72, {
      size: 12, color: Palette.ember, weight: 750, align: "left", tracking: 2
    });
    renderer.text("OBJECTIVE 01  /  CAPTURE THE SHADOW", 64, 105, {
      size: 14, color: Palette.text, weight: 700, align: "left", tracking: 0.5
    });
    renderer.text("NODE 01  Q/E BLADES   ·   NODE 02  V/C FOCUS", 64, 137, {
      size: 10, color: Palette.muted, align: "left", tracking: 0.4
    });
    renderer.text("HOLD X TO OPEN  ·  Z CLOSES THE SHUTTER", 64, 158, {
      size: 10, color: Palette.muted, align: "left", tracking: 0.35
    });
    renderer.text(this.state.feedback, 64, 185, {
      size: 11,
      color: this.state.aligned ? "#ffd078" : Palette.text,
      weight: this.state.aligned ? 700 : 500,
      align: "left"
    });
    renderer.text(`BLADE ALIGN  ${bladeAccuracy}%     FOCUS  ${focusAccuracy}%`, 64, 218, {
      size: 10,
      color: geometryAligned ? "#ffd078" : Palette.muted,
      weight: 650,
      align: "left",
      tracking: 0.4
    });
    const aperture = { x: 480, y: 340, radius: 73 };
    const lightStrength = this.state.lightRemaining / this.lightDuration;
    const beamStrength = Math.max(0, (mechanics.shutterOpening - 0.18) / 0.82) * lightStrength;

    ctx.save();
    ctx.globalAlpha = 0.18 + beamStrength * 0.82;
    const link = ctx.createLinearGradient(532, 380, 692, 457);
    link.addColorStop(0, "rgba(255, 202, 104, 0.9)");
    link.addColorStop(0.7, "rgba(255, 116, 44, 0.52)");
    link.addColorStop(1, "rgba(255, 93, 33, 0.08)");
    ctx.strokeStyle = link;
    ctx.lineWidth = 5;
    ctx.shadowColor = "#ff8c35";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(aperture.x + aperture.radius * 0.7, aperture.y + aperture.radius * 0.72);
    ctx.bezierCurveTo(585, 391, 639, 432, 692, 457);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = beamStrength * (geometryAligned ? 0.9 : 0.22);
    const captureBeam = ctx.createLinearGradient(530, 340, this.captureTarget.x - 26, this.captureTarget.y);
    captureBeam.addColorStop(0, "rgba(255, 220, 135, 0.75)");
    captureBeam.addColorStop(1, "rgba(255, 130, 45, 0.08)");
    ctx.strokeStyle = captureBeam;
    ctx.lineWidth = 2 + (1 - focusAccuracy / 100) * 12;
    ctx.shadowColor = "#ff9a3c";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(530, 340);
    ctx.lineTo(this.captureTarget.x - 25, this.captureTarget.y);
    ctx.stroke();
    ctx.restore();

    this.renderSilhouette(ctx, focusAccuracy, geometryAligned && shutterOpen);

    renderer.drawIris(
      aperture.x,
      aperture.y,
      aperture.radius,
      mechanics.apertureRotation,
      mechanics.shutterOpening,
      mechanics.focus,
      game.lastTime / 1000,
      this.state.aligned
    );
    const markerX = aperture.x + Math.cos(this.captureTarget.rotation) * (aperture.radius + 6);
    const markerY = aperture.y + Math.sin(this.captureTarget.rotation) * (aperture.radius + 6);
    ctx.save();
    ctx.fillStyle = "#ffe08a";
    ctx.shadowColor = Palette.ember;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(markerX, markerY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    renderer.interaction("aperture", aperture.x - 49, aperture.y - 49, 98, 98, "Tap on beat");
    renderer.text("FURNACE NODE 01", aperture.x, 425, {
      size: 10, color: Palette.ember, weight: 700, tracking: 1
    });
  }

  renderSilhouette(ctx, focusAccuracy, aligned) {
    const { x, y } = this.captureTarget;
    ctx.save();
    ctx.translate(x, y);

    ctx.strokeStyle = aligned ? "#ffd078" : "rgba(255, 154, 60, 0.52)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 39, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#0b0908";
    ctx.beginPath();
    ctx.arc(0, -25, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-10, -15);
    ctx.lineTo(7, -16);
    ctx.lineTo(13, 1);
    ctx.lineTo(8, 11);
    ctx.lineTo(-8, 11);
    ctx.lineTo(-14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-9, -11);
    ctx.lineTo(-20, -3);
    ctx.lineTo(-15, 5);
    ctx.lineTo(-9, 1);
    ctx.moveTo(7, -11);
    ctx.lineTo(17, -19);
    ctx.lineTo(22, -15);
    ctx.lineTo(12, -3);
    ctx.moveTo(-6, 9);
    ctx.lineTo(-11, 25);
    ctx.lineTo(-5, 26);
    ctx.lineTo(1, 12);
    ctx.moveTo(3, 10);
    ctx.lineTo(7, 25);
    ctx.lineTo(13, 23);
    ctx.lineTo(9, 8);
    ctx.strokeStyle = "#0b0908";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();

    ctx.strokeStyle = "#090807";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(19, -20);
    ctx.lineTo(24, -31);
    ctx.stroke();
    ctx.fillStyle = "#090807";
    ctx.fillRect(19, -35, 12, 6);
    ctx.restore();

    const labelColor = aligned && focusAccuracy >= 85 ? "#ffd078" : Palette.muted;
    ctx.save();
    ctx.fillStyle = labelColor;
    ctx.font = "700 9px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(this.state.captured ? "CAPTURED" : "SHADOW TARGET", x, y - 51);
    ctx.restore();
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
    this.dragControl = null;
    this.pointerId = null;
    this.pointer = {
      x: VIEW_WIDTH / 2,
      y: VIEW_HEIGHT / 2,
      down: false,
      pressed: false,
      released: false,
      deltaX: 0,
      deltaY: 0
    };

    canvas.addEventListener("pointerdown", (event) => this.onPointerDown(event));
    window.addEventListener("pointermove", (event) => this.onPointerMove(event));
    window.addEventListener("pointerup", (event) => this.onPointerUp(event));
    window.addEventListener("pointercancel", () => this.onPointerUp());
    window.addEventListener("keydown", (event) => this.onKeyDown(event));
    window.addEventListener("keyup", (event) => this.keysDown.delete(event.code));
    window.addEventListener("blur", () => this.clearHeldInput());
  }

  update(deltaSeconds, active = true) {
    const pressed = this.keysPressed;
    const isDown = (code) => this.keysDown.has(code);
    const activeInput = (code) => isDown(code) || pressed.has(code);
    const axis = (positive, negative) => Number(positive) - Number(negative);
    const moveX = active ? axis(
      activeInput("KeyD") || activeInput("ArrowRight"),
      activeInput("KeyA") || activeInput("ArrowLeft")
    ) : 0;
    const moveY = active ? axis(
      activeInput("KeyS") || activeInput("ArrowDown"),
      activeInput("KeyW") || activeInput("ArrowUp")
    ) : 0;
    const rotationAxis = active ? axis(activeInput("KeyE"), activeInput("KeyQ")) : 0;
    const shutterAxis = active ? axis(activeInput("KeyX"), activeInput("KeyZ")) : 0;
    const focusAxis = active ? axis(activeInput("KeyC"), activeInput("KeyV")) : 0;
    const rotationDelta = rotationAxis * 2.4 * deltaSeconds;
    const shutterDelta = shutterAxis * 0.8 * deltaSeconds;
    const focusDelta = focusAxis * 0.55 * deltaSeconds;

    if (rotationDelta) {
      this.game.setApertureRotation(this.game.mechanics.apertureRotationTarget + rotationDelta);
    }
    if (shutterDelta) {
      this.game.setShutterOpening(this.game.mechanics.shutterTarget + shutterDelta);
    }
    if (focusDelta) {
      this.game.setFocus(this.game.mechanics.focusTarget + focusDelta);
    }

    const state = {
      isDown,
      wasPressed: (code) => pressed.has(code),
      moveX,
      moveY,
      rotationAxis,
      rotationDelta,
      shutterAxis,
      shutterDelta,
      focusAxis,
      focusDelta,
      interactPressed: pressed.has("Space") || pressed.has("Enter"),
      pointer: Object.freeze({ ...this.pointer }),
      apertureRotation: this.game.mechanics.apertureRotation,
      shutterOpening: this.game.mechanics.shutterOpening
    };

    this.keysPressed = new Set();
    this.pointer.pressed = false;
    this.pointer.released = false;
    this.pointer.deltaX = 0;
    this.pointer.deltaY = 0;
    return state;
  }

  canvasPoint(event) {
    const bounds = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * VIEW_WIDTH / bounds.width,
      y: (event.clientY - bounds.top) * VIEW_HEIGHT / bounds.height
    };
  }

  updatePointer(point) {
    this.pointer.deltaX += point.x - this.pointer.x;
    this.pointer.deltaY += point.y - this.pointer.y;
    this.pointer.x = point.x;
    this.pointer.y = point.y;
  }

  onPointerMove(event) {
    if (this.pointer.down && event.pointerId !== this.pointerId) return;
    const point = this.canvasPoint(event);
    this.updatePointer(point);

    if (this.pointer.down && this.dragControl) {
      this.updateMechanicalDrag(point);
    } else if (this.game.states.current === GameState.PLAYING) {
      const inDock = this.isMechanicalDockAt(point);
      const interaction = inDock ? null : this.renderer.interactionAt(point.x, point.y);
      this.renderer.setHoveredInteraction(interaction?.id ?? null);
      this.renderer.setHoveredAction(null);
      const control = this.mechanicalControlAt(point);
      this.canvas.style.cursor = control ? "grab" : interaction ? "pointer" : "default";
    } else {
      const action = this.renderer.activateAt(point.x, point.y);
      this.renderer.setHoveredAction(action);
      this.renderer.setHoveredInteraction(null);
      this.canvas.style.cursor = action ? "pointer" : "default";
    }

    this.game.requestRender();
  }

  onPointerDown(event) {
    if (event.button !== 0 || this.pointer.down) return;
    this.canvas.focus();
    const point = this.canvasPoint(event);
    this.pointerId = event.pointerId;
    this.updatePointer(point);
    this.pointer.down = true;
    this.pointer.pressed = true;
    this.canvas.setPointerCapture?.(event.pointerId);

    if (this.game.states.current === GameState.PLAYING) {
      const inDock = this.isMechanicalDockAt(point);
      this.dragControl = this.mechanicalControlAt(point);
      if (this.dragControl) {
        event.preventDefault();
        this.updateMechanicalDrag(point);
        this.canvas.style.cursor = "grabbing";
      } else if (!inDock) {
        const interaction = this.renderer.interactionAt(point.x, point.y);
        if (interaction) this.game.interact(interaction.id);
      }
      this.game.requestRender();
      return;
    }

    const action = this.renderer.activateAt(point.x, point.y);
    if (action) {
      this.renderer.press(action);
      this.game.performAction(action);
    }
  }

  onPointerUp(event) {
    if (
      event &&
      (event.pointerId !== this.pointerId || !this.pointer.down)
    ) return;
    if (event) this.updatePointer(this.canvasPoint(event));
    this.pointer.down = false;
    this.pointer.released = true;
    this.dragControl = null;
    this.pointerId = null;
    this.canvas.style.cursor = "default";
    this.game.requestRender();
  }

  mechanicalControlAt(point) {
    const aperture = MECHANICAL_CONTROLS.aperture;
    const bounds = this.canvas.getBoundingClientRect();
    const cssScaleX = Math.max(bounds.width / VIEW_WIDTH, 0.001);
    const cssScaleY = Math.max(bounds.height / VIEW_HEIGHT, 0.001);
    const apertureHitRadius = Math.max(aperture.radius, 22 / cssScaleX);
    if (Math.hypot(point.x - aperture.x, point.y - aperture.y) <= apertureHitRadius) {
      return "aperture";
    }

    const shutter = MECHANICAL_CONTROLS.shutter;
    const shutterHitWidth = Math.max(shutter.hitWidth, 44 / cssScaleX);
    const shutterHitMargin = Math.max(10, 22 / cssScaleY);
    if (
      Math.abs(point.x - shutter.x) <= shutterHitWidth / 2 &&
      point.y >= shutter.top - shutterHitMargin &&
      point.y <= shutter.bottom + shutterHitMargin
    ) {
      return "shutter";
    }
    const focus = MECHANICAL_CONTROLS.focus;
    if (
      Math.abs(point.x - focus.x) <= Math.max(14, 18 / cssScaleX) &&
      Math.abs(point.y - focus.y) <= Math.max(16, 20 / cssScaleY)
    ) {
      return "focus";
    }
    return null;
  }

  isMechanicalDockAt(point) {
    const dock = MECHANICAL_CONTROL_DOCK;
    return (
      point.x >= dock.x && point.x <= dock.x + dock.width &&
      point.y >= dock.y && point.y <= dock.y + dock.height
    );
  }

  updateMechanicalDrag(point) {
    if (this.dragControl === "aperture") {
      const { x, y } = MECHANICAL_CONTROLS.aperture;
      const offsetX = point.x - x;
      const offsetY = point.y - y;
      if (Math.hypot(offsetX, offsetY) < 4) return;
      const angle = Math.atan2(offsetY, offsetX) + Math.PI / 2;
      this.game.setApertureRotation(angle);
    } else if (this.dragControl === "shutter") {
      const { top, bottom } = MECHANICAL_CONTROLS.shutter;
      const progress = Math.max(0, Math.min(1, (point.y - top) / (bottom - top)));
      this.game.setShutterOpening(1 - progress);
    } else if (this.dragControl === "focus") {
      const { left, right } = MECHANICAL_CONTROLS.focus;
      const progress = Math.max(0, Math.min(1, (point.x - left) / (right - left)));
      this.game.setFocus(progress);
    }
  }

  onKeyDown(event) {
    if (this.game.states.current === GameState.PLAYING && this.isGameplayKey(event.code)) {
      event.preventDefault();
    }

    const alreadyDown = this.keysDown.has(event.code);
    if (!alreadyDown) {
      this.keysDown.add(event.code);
      this.keysPressed.add(event.code);
    }

    if (alreadyDown || event.repeat) return;

    if (event.code === "Escape") {
      event.preventDefault();
      this.game.handleEscape();
      return;
    }

    if (this.game.states.current === GameState.PLAYING) {
      if (this.isGameplayKey(event.code)) event.preventDefault();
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
      this.keysPressed.delete(event.code);
      const action = actions[this.focusedAction] ?? actions[0];
      this.renderer.press(action);
      this.game.performAction(action);
    }
  }

  isGameplayKey(code) {
    return [
      "KeyW", "KeyA", "KeyS", "KeyD",
      "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
      "KeyQ", "KeyE", "KeyZ", "KeyX", "KeyC", "KeyV", "Space", "Enter"
    ].includes(code);
  }

  clearHeldInput() {
    this.keysDown.clear();
    this.keysPressed.clear();
    this.pointer.down = false;
    this.pointer.released = true;
    this.dragControl = null;
    this.pointerId = null;
  }
}

class Game {
  constructor(canvas) {
    this.renderer = new CanvasRenderer(canvas, VIEW_WIDTH, VIEW_HEIGHT);
    this.states = new StateManager(GameState.MENU);
    this.levels = new LevelRegistry();
    this.levels.register(new CinderHearthLevel());
    this.currentLevel = null;
    this.mechanics = {
      apertureRotation: 0,
      apertureRotationTarget: 0,
      shutterOpening: 1,
      shutterTarget: 1,
      focus: 0.5,
      focusTarget: 0.5
    };
    this.audio = new AudioSystem();
    this.rhythm = new RhythmClock();
    this.notice = "";
    this.resultStartedAt = 0;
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

    const playing = this.states.current === GameState.PLAYING;
    const input = this.input.update(deltaSeconds, playing);
    if (playing && this.currentLevel) {
      this.rhythm.update(deltaSeconds, this.audio);
      this.updateMechanics(deltaSeconds);
      if (input.interactPressed) this.interact("aperture");
      this.currentLevel.update(deltaSeconds, input, this);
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
        if (this.currentLevel) {
          this.currentLevel.render(renderer, this);
          this.renderMechanicalControls();
          this.renderRhythmMeter();
        }
        break;
      case GameState.PAUSED:
        if (this.currentLevel) {
          this.currentLevel.render(renderer, this);
          this.renderMechanicalControls();
          this.renderRhythmMeter();
        }
        this.renderPauseOverlay();
        break;
      case GameState.LEVEL_COMPLETE:
        this.renderLevelResult(true);
        break;
      case GameState.GAME_OVER:
        this.renderLevelResult(false);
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
    this.renderer.text("Q/E ROTATE   V/C FOCUS   SPACE ON BEAT", 548, 565, {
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
      ["NODE 01", "Hold Q / E to turn the shutter blades toward the gold rim marker."],
      ["NODE 02", "Hold V / C to focus furnace light until the slider meets its gold notch."],
      ["SHUTTER", "Hold X to open, Z to close, or drag the shutter slider."],
      ["RHYTHM", "Follow TAP · REST · TAP. Press Space or click the iris on TAP beats."],
      ["OBJECTIVE", "Aim both nodes at the shadow, keep the shutter open, and finish before light fades."],
      ["PAUSE", "Press Escape at any time to pause or return to the menu."],
    ];
    instructions.forEach(([heading, description], index) => {
      const y = 180 + index * 46;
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
    this.renderer.button("BACK TO MENU", 142, 470, 180, 44, "menu");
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

  renderMechanicalControls() {
    const renderer = this.renderer;
    const ctx = renderer.context;
    const aperture = MECHANICAL_CONTROLS.aperture;
    const focus = MECHANICAL_CONTROLS.focus;
    const shutter = MECHANICAL_CONTROLS.shutter;
    const { apertureRotation, shutterOpening } = this.mechanics;
    const dock = MECHANICAL_CONTROL_DOCK;

    renderer.fillRoundRect(dock.x, dock.y, dock.width, dock.height, 14, "rgba(12, 9, 7, 0.9)");
    renderer.panel(dock.x, dock.y, dock.width, dock.height, "rgba(35, 25, 19, 0.82)");
    renderer.text("NODE 01", aperture.x, 449, {
      size: 10,
      color: Palette.muted,
      weight: 700,
      tracking: 1
    });
    renderer.text("NODE 02", focus.x, 449, {
      size: 10,
      color: Palette.muted,
      weight: 700,
      tracking: 1
    });
    renderer.text("SHUTTER", shutter.x, 449, {
      size: 10,
      color: Palette.muted,
      weight: 700,
      tracking: 1
    });

    ctx.save();
    const nodeLink = ctx.createLinearGradient(690, 457, focus.x, focus.y);
    nodeLink.addColorStop(0, "rgba(255, 116, 44, 0.18)");
    nodeLink.addColorStop(1, "rgba(255, 202, 104, 0.78)");
    ctx.strokeStyle = nodeLink;
    ctx.lineWidth = 3;
    ctx.shadowColor = "#ff8c35";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(690, 457);
    ctx.lineTo(focus.x, focus.y);
    ctx.stroke();
    ctx.restore();

    renderer.drawIris(
      aperture.x,
      aperture.y,
      aperture.radius * 0.82,
      apertureRotation,
      shutterOpening,
      this.mechanics.focus,
      this.lastTime / 1000,
      false
    );

    ctx.strokeStyle = "#17110d";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(focus.left, focus.y);
    ctx.lineTo(focus.right, focus.y);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 190, 130, 0.72)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(focus.left, focus.y);
    ctx.lineTo(focus.right, focus.y);
    ctx.stroke();
    const targetFocus = this.currentLevel?.captureTarget?.focus;
    if (Number.isFinite(targetFocus)) {
      const targetX = focus.left + targetFocus * (focus.right - focus.left);
      ctx.strokeStyle = "#ffe08a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(targetX, focus.y - 10);
      ctx.lineTo(targetX, focus.y + 10);
      ctx.stroke();
    }
    const focusX = focus.left + this.mechanics.focus * (focus.right - focus.left);
    ctx.fillStyle = Palette.ember;
    ctx.beginPath();
    ctx.arc(focusX, focus.y, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#17110d";
    renderer.roundRect(shutter.x - 5, shutter.top, 10, shutter.bottom - shutter.top, 5);
    ctx.fill();
    const knobY = shutter.bottom - shutterOpening * (shutter.bottom - shutter.top);
    ctx.fillStyle = Palette.ember;
    renderer.roundRect(shutter.x - 8, knobY - 5, 16, 10, 5);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 190, 130, 0.85)";
    ctx.lineWidth = 1;
    ctx.stroke();

    renderer.text(`${Math.round(shutterOpening * 100)}% OPEN`, shutter.x, 565, {
      size: 9,
      color: Palette.ember,
      weight: 650
    });
    renderer.text("Q / E", aperture.x, 557, { size: 9, color: Palette.muted });
    renderer.text(`${Math.round(this.mechanics.focus * 100)}%`, focus.x, 565, {
      size: 9, color: Palette.ember, weight: 650
    });
    renderer.text("V / C", focus.x, 578, { size: 7, color: Palette.muted });
    renderer.text("Z / X", shutter.x, 578, { size: 7, color: Palette.muted });
  }

  renderRhythmMeter() {
    const renderer = this.renderer;
    const ctx = renderer.context;
    const { rhythm } = this;
    const x = 545;
    const y = 42;
    const width = 377;
    const height = 210;
    const trackLeft = x + 36;
    const trackRight = x + width - 36;
    const trackCenter = (trackLeft + trackRight) / 2;
    const trackHalfWidth = (trackRight - trackLeft) / 2;
    const perfectWidth = trackHalfWidth * rhythm.perfectWindow / (rhythm.beatDuration / 2);
    const goodWidth = trackHalfWidth * rhythm.goodWindow / (rhythm.beatDuration / 2);
    const offsetRatio = Math.max(-1, Math.min(1, rhythm.beatOffset / (rhythm.beatDuration / 2)));
    const playheadX = trackCenter + offsetRatio * trackHalfWidth;
    const pulse = Math.max(0, 1 - Math.abs(rhythm.beatOffset) / (rhythm.beatDuration / 2));
    const lightRemaining = this.currentLevel?.state?.lightRemaining ?? 0;
    const lightDuration = this.currentLevel?.lightDuration ?? 1;
    const lightRatio = Math.max(0, Math.min(1, lightRemaining / lightDuration));
    const attempts = this.currentLevel?.state?.attempts ?? 0;
    const score = this.currentLevel?.state?.score ?? 0;
    const accuracy = attempts ? `${Math.round(score / attempts)}%` : "--";
    const levelState = this.currentLevel?.state;
    const pattern = this.currentLevel?.pattern ?? ["TAP", "REST", "TAP"];
    const beatSlot = rhythm.nearestBeatIndex % pattern.length;
    const patternHits = levelState?.patternHits ?? 0;

    renderer.fillRoundRect(x, y, width, height, 16, "rgba(12, 9, 7, 0.84)");
    renderer.text("RHYTHM", x + 24, y + 29, {
      size: 11,
      color: Palette.ember,
      weight: 750,
      align: "left",
      tracking: 2
    });
    renderer.text(`SCORE  ${score}     ACCURACY  ${accuracy}`, x + width - 22, y + 29, {
      size: 10,
      color: Palette.text,
      weight: 650,
      align: "right",
      tracking: 0.4
    });

    renderer.fillRoundRect(trackLeft, y + 47, trackRight - trackLeft, 22, 8, "#17110d");
    renderer.fillRoundRect(trackCenter - goodWidth, y + 49, goodWidth * 2, 18, 6, "rgba(255, 154, 60, 0.18)");
    renderer.fillRoundRect(trackCenter - perfectWidth, y + 49, perfectWidth * 2, 18, 6, "rgba(255, 208, 120, 0.3)");
    ctx.save();
    ctx.strokeStyle = `rgba(255, 208, 120, ${0.72 + pulse * 0.28})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(trackCenter, y + 42);
    ctx.lineTo(trackCenter, y + 74);
    ctx.stroke();
    ctx.shadowColor = Palette.ember;
    ctx.shadowBlur = 7 + pulse * 12;
    ctx.fillStyle = Palette.text;
    ctx.beginPath();
    ctx.arc(playheadX, y + 58, 5 + pulse * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    renderer.text("PATTERN", x + 24, y + 91, {
      size: 9,
      color: Palette.ember,
      weight: 650,
      align: "left",
      tracking: 1
    });
    renderer.text(`${patternHits}/2 COMPLETE`, x + 24, y + 108, {
      size: 9,
      color: Palette.muted,
      align: "left"
    });
    renderer.text(`MISSES ${levelState?.misses ?? 0}/3`, x + 24, y + 124, {
      size: 8,
      color: levelState?.misses ? "#ed6c51" : Palette.muted,
      align: "left",
      weight: 650
    });
    pattern.forEach((step, index) => {
      const stepX = x + 140 + index * 70;
      const current = index === beatSlot;
      const complete = index === 0 && patternHits > 0;
      renderer.fillRoundRect(
        stepX - 28,
        y + 82,
        56,
        34,
        7,
        complete ? "rgba(255, 154, 60, 0.28)" : current ? "rgba(255, 208, 120, 0.2)" : "#17110d"
      );
      ctx.strokeStyle = current ? "#ffd078" : "rgba(255, 173, 91, 0.24)";
      ctx.lineWidth = current ? 1.5 : 1;
      renderer.roundRect(stepX - 28, y + 82, 56, 34, 7);
      ctx.stroke();
      renderer.text(step, stepX, y + 104, {
        size: 9,
        color: current ? "#ffe08a" : Palette.muted,
        weight: current ? 750 : 600,
        tracking: 0.5
      });
    });

    renderer.text("LIGHT", x + 24, y + 141, {
      size: 9,
      color: lightRatio > 0 ? Palette.ember : Palette.muted,
      weight: 700,
      align: "left",
      tracking: 1
    });
    renderer.fillRoundRect(x + 76, y + 129, width - 100, 14, 6, "#17110d");
    if (lightRatio > 0) {
      renderer.fillRoundRect(x + 78, y + 131, (width - 104) * lightRatio, 10, 4, Palette.ember);
    }

    const judgement = levelState?.judgement;
    const judgementVisible = judgement && levelState.judgementRemaining > 0;
    if (judgementVisible) {
      const judgementColors = { perfect: "#ffe08a", good: "#ffad5b", miss: "#ed6c51" };
      ctx.save();
      ctx.globalAlpha = Math.min(1, levelState.judgementRemaining / 0.25);
      renderer.text(judgement.toUpperCase(), x + 24, y + 168, {
        size: 13,
        color: judgementColors[judgement],
        weight: 800,
        align: "left",
        tracking: 1
      });
      ctx.restore();
    }
    renderer.text(levelState?.feedback ?? "", x + width - 22, y + 168, {
      size: 10,
      color: levelState?.aligned ? "#ffd078" : Palette.muted,
      weight: 550,
      align: "right"
    });
    renderer.text("SPACE / CLICK ON TAP BEATS", x + width / 2, y + 190, {
      size: 9,
      color: Palette.muted,
      tracking: 0.7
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

  renderCompletionAnimation(timestamp) {
    const ctx = this.renderer.context;
    const elapsed = Math.max(0, (timestamp - this.resultStartedAt) / 1000);
    const cycle = elapsed % 2.2;
    const progress = cycle / 2.2;
    const alpha = 1 - progress;

    ctx.save();
    ctx.globalAlpha = alpha * 0.75;
    ctx.strokeStyle = `rgba(255, 190, 91, ${0.72 * alpha})`;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = "#ff8c35";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.roundRect(228 - progress * 8, 85 - progress * 8, 504 + progress * 16, 430 + progress * 16, 22);
    ctx.stroke();

    for (let index = 0; index < 28; index += 1) {
      const angle = index * Math.PI * 2 / 28 + elapsed * 0.18;
      const distance = 266 + progress * 42 + (index % 3) * 8;
      const x = 480 + Math.cos(angle) * distance;
      const y = 300 + Math.sin(angle) * distance * 0.82;
      const size = 1.5 + (index % 3) * 0.75;
      ctx.fillStyle = index % 3 === 0 ? "#fff0a8" : "#ff9a3c";
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderLevelResult(completed) {
    const renderer = this.renderer;
    const ctx = renderer.context;
    const state = this.currentLevel?.state;
    const attempts = state?.attempts ?? 0;
    const score = state?.score ?? 0;
    const accuracy = attempts ? `${Math.round(score / attempts)}%` : "--";
    const title = completed ? "SILHOUETTE CAPTURED" : "THE EMBER FADES";
    const subtitle = completed
      ? "The first ember is yours. The forge remembers your rhythm."
      : "Three misses. Reset the forge and try the capture again.";

    renderer.fillRoundRect(235, 92, 490, 416, 20, "rgba(12, 9, 7, 0.9)");
    renderer.panel(266, 112, 428, 376);
    renderer.text(title, 480, 166, {
      size: completed ? 22 : 25,
      color: completed ? "#ffe08a" : Palette.text,
      weight: 800,
      tracking: 1
    });
    renderer.text(subtitle, 480, 198, {
      size: 12,
      color: Palette.muted
    });

    renderer.text("RHYTHM SCORE", 390, 236, {
      size: 9, color: Palette.muted, weight: 700, tracking: 1
    });
    renderer.text(String(score), 390, 265, {
      size: 22, color: Palette.ember, weight: 750
    });
    renderer.text("ACCURACY", 570, 236, {
      size: 9, color: Palette.muted, weight: 700, tracking: 1
    });
    renderer.text(accuracy, 570, 265, {
      size: 22, color: Palette.text, weight: 750
    });
    renderer.text(
      `${attempts} INPUT${attempts === 1 ? "" : "S"}   ·   ${state?.misses ?? 0} / 3 MISSES`,
      480,
      292,
      { size: 10, color: Palette.muted, weight: 650, tracking: 0.5 }
    );

    if (completed) {
      renderer.button("CONTINUE TO LEVEL 2", 344, 318, 272, 46, "next", { accent: true });
      renderer.button("RESTART LEVEL 1", 344, 373, 272, 42, "retry");
      renderer.button("LEVEL SELECT", 344, 424, 272, 38, "levels");
    } else {
      renderer.button("RETRY LEVEL 1", 344, 334, 272, 48, "retry", { accent: true });
      renderer.button("LEVEL SELECT", 344, 394, 272, 42, "levels");
    }
    if (completed) this.renderCompletionAnimation(this.lastTime);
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
    } else if (action === "next" && this.currentLevel) {
      const nextLevel = this.levels.get(this.currentLevel.id + 1);
      if (nextLevel) {
        this.startLevel(nextLevel.id);
      } else {
        this.notice = "Level 2 is not registered yet. Replay The First Ember from level select.";
        this.states.change(GameState.LEVEL_SELECT);
      }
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
    this.resultStartedAt = 0;
    this.input.clearHeldInput();
    this.renderer.setHoveredInteraction(null);
    this.rhythm.reset(this.audio);
    this.setApertureRotation(0);
    this.setShutterOpening(1);
    level.reset?.(this);
    this.states.change(GameState.PLAYING);
  }

  setApertureRotation(radians) {
    const fullTurn = Math.PI * 2;
    this.mechanics.apertureRotationTarget = ((radians % fullTurn) + fullTurn) % fullTurn;
  }

  setShutterOpening(value) {
    this.mechanics.shutterTarget = Math.max(0, Math.min(1, value));
  }

  setFocus(value) {
    this.mechanics.focusTarget = Math.max(0, Math.min(1, value));
  }

  updateMechanics(deltaSeconds) {
    const { mechanics } = this;
    const rotationDelta = Math.atan2(
      Math.sin(mechanics.apertureRotationTarget - mechanics.apertureRotation),
      Math.cos(mechanics.apertureRotationTarget - mechanics.apertureRotation)
    );
    mechanics.apertureRotation = (
      mechanics.apertureRotation + rotationDelta * (1 - Math.exp(-7 * deltaSeconds)) +
      Math.PI * 2
    ) % (Math.PI * 2);
    const shutterEase = 1 - Math.exp(-8 * deltaSeconds);
    mechanics.shutterOpening += (mechanics.shutterTarget - mechanics.shutterOpening) * shutterEase;
    mechanics.focus += (mechanics.focusTarget - mechanics.focus) * (1 - Math.exp(-9 * deltaSeconds));
  }

  interact(id) {
    if (this.states.current !== GameState.PLAYING || !this.currentLevel) return;
    if (typeof this.currentLevel.interact !== "function") {
      throw new Error(`Level ${this.currentLevel.id} registers interactions but does not implement interact(id, game).`);
    }
    this.currentLevel.interact(id, this);
  }

  interactNearest() {
    const target = this.renderer.nearestInteraction(
      this.input.pointer.x,
      this.input.pointer.y,
      Infinity,
      (zone) => !this.input.isMechanicalDockAt({
        x: zone.x + zone.width / 2,
        y: zone.y + zone.height / 2
      })
    );
    if (target) {
      this.renderer.setHoveredInteraction(target.id);
      this.interact(target.id);
      this.requestRender();
    }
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
    this.resultStartedAt = performance.now();
    this.states.change(GameState.LEVEL_COMPLETE);
    this.requestRender();
  }

  endGame() {
    if (this.states.current !== GameState.PLAYING) return;
    this.resultStartedAt = performance.now();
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
