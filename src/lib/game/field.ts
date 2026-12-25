import { CLASSES, ROLES, primary, type Role } from "./classes";
import { Landscape, glow } from "./landscape";
import {
  CANVAS_W as W, CANVAS_H as H, CENTER, type Avatar, type Effect, type Item, type Vec,
} from "./realm";

import type { SceneFrame as Snapshot, DisplayEnemy as Enemy, DisplayShot as Projectile } from "./wire";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const { round, sin, cos, abs } = Math;
const PALETTE = ["#76dd74", "#d2c8ff", "#ff582a", "#66ebff"];
function load(src: string) { const img = new Image(); img.src = src; return img; }
function box(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(round(x), round(y), round(w), round(h));
}
function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, line = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (line) { ctx.lineWidth = line; ctx.strokeStyle = color; ctx.stroke(); }
  else { ctx.fillStyle = color; ctx.fill(); }
}
function sparkle(ctx: Ctx, x: number, y: number, size: number, color: string) {
  box(ctx, x - size, y, 2 * size + 1, 1, color);
  box(ctx, x, y - size, 1, 2 * size + 1, color);
  box(ctx, x, y, 1, 1, "#fffeec");
}
function label(ctx: Ctx, t: string, x: number, y: number, fill: string, size: number, width = 220) {
  ctx.font = `${size}px 'Jersey 10', monospace`;
  ctx.textAlign = "center";
  ctx.fillStyle = fill; ctx.strokeStyle = "#090822";
  ctx.lineWidth = 2.8; ctx.lineJoin = "round";
  ctx.strokeText(t, round(x), round(y), width);
  ctx.fillText(t, round(x), round(y), width);
}
function sprite(ctx: Ctx, atlas: HTMLImageElement, id: number, x: number, y: number, w: number, h: number) {
  if (!atlas.naturalWidth) return;
  ctx.drawImage(atlas, (id % 4) * 64, Math.floor(id / 4) * 64, 64, 64, round(x - w / 2), round(y - h / 2), round(w), round(h));
}

function drawItem(ctx: Ctx, atlas: HTMLImageElement, obj: Item, t: number) {
  const x = round(obj.x);
  if (obj.kind === "chest") {
    const y = round(obj.y);
    ellipse(ctx, x, y + 11, 23, 7, "#06141a99");
    if (!obj.used) glow(ctx, x, y - 3, 35, "#ffd26355");
    sprite(ctx, atlas, obj.used ? 7 : 6, x, y - (obj.used ? 7 : 2), 36, obj.used ? 39 : 29);
    if (!obj.used) for (let i = 0; i < 2; i++) {
      const s = round(3.5 * sin(t * 3.8 + obj.phase + i * 2));
      if (s > 0) sparkle(ctx, x + (i ? 11 : -12), y - (i ? 13 : 19), s, "#fff6ad");
    }
    return;
  }
  const y = round(obj.y - 3 + sin(t * 3 + obj.phase) * 2);
  ellipse(ctx, x, obj.y + 7, 10, 4, "#04111a88");
  const color = { coin: "#ffe248", mana: "#55c9ff", potion: "#ff8274", gem: "#dc87ff", heart: "#ff5069" }[obj.kind];
  glow(ctx, x, y, 22, color + "88");
  if (obj.kind === "coin") sprite(ctx, atlas, 10, x, y, 21, 18);
  if (obj.kind === "gem") sprite(ctx, atlas, 8, x, y, 14, 20);
  if (obj.kind === "potion") sprite(ctx, atlas, 9, x, y, 14, 19);
  if (obj.kind === "heart") {
    box(ctx, x - 7, y - 5, 6, 6, color); box(ctx, x + 1, y - 5, 6, 6, color);
    for (let j = 0; j < 4; j++) box(ctx, x - 7 + j * 2, y + j * 2, 14 - 4 * j, 2, color);
    box(ctx, x - 5, y - 4, 2, 2, "white");
  }
  if (obj.kind === "mana") {
    for (let j = -3; j <= 3; j++) box(ctx, x - 7 + abs(j) * 2, y + j * 2, 14 - abs(j) * 4, 2, color);
    sparkle(ctx, x - 1, y - 1, 3, "#eef6ff");
  }
  if (sin(obj.phase + t * 3) > .36) sparkle(ctx, x + 8, y - 9, 2, "#ffeccb");
}

const monsters = {
  slime: [0, 33, 25], bat: [1, 46, 26], aqua: [2, 32, 28], skeleton: [3, 35, 39], wraith: [4, 33, 44], brute: [5, 65, 63],
};
const bosses = [[5, 89, 82], [3, 78, 90], [5, 97, 91], [4, 86, 101]];
function drawEnemy(ctx: Ctx, atlas: HTMLImageElement, e: Enemy, time: number) {
  const [id, w, h] = e.boss ? bosses[e.biome] : monsters[e.kind];
  const x = round(e.x), y = round(e.y);
  const phase = e.phase + time * 3;
  const flying = id === 1 || id === 4;
  const hop = flying ? 6 + round(sin(phase) * 3) : round(Math.max(0, sin(phase * 1.4)) ** 4 * 3);
  const squish = (id === 0 || id === 2) ? round(sin(phase * 1.4 + 1) * 1.35) : 0;
  ellipse(ctx, x, y + e.radius, e.radius + 3, e.radius * .38, "#040922ab");
  ctx.save();
  if (e.boss) glow(ctx, x, y, 64, PALETTE[e.biome] + "88");
  const tint = e.boss && e.biome === 0 ? "hue-rotate(99deg) " : "";
  ctx.filter = tint + (e.hitFlash > 0 ? "brightness(1.9)" : e.slow > 0 ? "brightness(1.35) hue-rotate(170deg)" : tint ? "brightness(1.15)" : "none");
  const bottom = y + e.radius - hop;
  if (id === 1 && atlas.naturalWidth) {
    const wing = round(sin(time * 12) * 8);
    const yWing = bottom - h + wing;
    ctx.drawImage(atlas, 64, 0, 22, 64, x - 23, yWing, 16, h - wing);
    ctx.drawImage(atlas, 106, 0, 22, 64, x + 7, yWing, 16, h - wing);
    ctx.drawImage(atlas, 86, 0, 20, 64, x - 7, bottom - h, 14, h);
  } else sprite(ctx, atlas, id, x, bottom - (h - squish) / 2, w + squish, h - squish);
  ctx.restore();
  const bar = e.boss ? 64 : 26;
  const top = bottom - h - (id === 1 ? 14 : e.boss ? 18 : 9);
  if (e.boss) {
    ctx.fillStyle = "#ffcf56";
    ctx.beginPath();
    ctx.moveTo(x - 9, top + 5); ctx.lineTo(x - 4, top + 9); ctx.lineTo(x, top + 4);
    ctx.lineTo(x + 4, top + 9); ctx.lineTo(x + 9, top + 5); ctx.lineTo(x + 7, top + 14);
    ctx.lineTo(x - 7, top + 14); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "#4e2422"; ctx.lineWidth = 1; ctx.stroke();
  }
  if (e.stun > 0) sparkle(ctx, x + sin(time * 9) * 11, top - 7, 4, "#ffe76c");
  box(ctx, x - bar / 2 - 1, top - 1, bar + 2, 5, "#160e21");
  box(ctx, x - bar / 2, top, bar, 3, "#502033");
  box(ctx, x - bar / 2, top, bar * e.hp / e.maxHp, 3, "#fa4d64");
  box(ctx, x - bar / 2, top, bar * e.hp / e.maxHp, 1, "#ff8b88");
}

function heroFrame(p: Avatar, time: number) {
  const { x, y } = p.facing;
  const blink = time % 4.9 > 4.76;
  if (!p.walking && p.dashTimer <= 0) {
    if (y < -.66) return 3;
    if (y > .9) return blink ? 15 : 0;
    if (y > .24) return blink ? 14 : 1;
    return 2;
  }
  const beat = Math.floor(p.stride * 8) % 8;
  if (abs(y) > .72) return (y < 0 ? 10 : 8) + Number(beat > 3);
  return p.dashTimer > 0 ? 6 : [4, 5, 6, 12, 7, 7, 6, 13][beat];
}

function drawHero(ctx: Ctx, atlas: HTMLImageElement, p: Avatar, time: number, mouse: boolean, local: boolean, reach: number, crowd: boolean) {
  const x = round(p.x), y = round(p.y);
  const frame = heroFrame(p, time);
  const bob = p.walking ? round(abs(sin(p.stride * TAU)) * -3) : round(sin(time * 2.7));
  const flip = p.facing.x < -.04 ? -1 : 1;
  const feet = y + 22;
  const color = CLASSES[p.role].color;
  ctx.save();
  ctx.globalAlpha = p.stealth > 0 ? .4 : crowd ? .67 : 1;
  ellipse(ctx, x, feet, 23, 7, "#080415a3");
  ellipse(ctx, x, feet, 23, 8, local ? "#fff4bbce" : "#73f8e0ca", 1.3);
  if (p.shield > 0) {
    glow(ctx, x, y, 49, "#72fcff77");
    ellipse(ctx, x, y - 6, 32, 38, "#b8fff9dc", 1.4);
    sparkle(ctx, x + cos(time * 3) * 32, y - 6 + sin(time * 3) * 38, 3, "#fff");
  }
  if (p.dashTimer > 0 || p.haste > 0) for (let i = 1; i <= 3; i++) {
    glow(ctx, x - i * p.dashX * 11, y - i * p.dashY * 11, 24, "#6bdfff66");
  }
  ctx.translate(x, feet); ctx.scale(flip, 1);
  if (p.hurtFlash > 0) ctx.filter = "brightness(1.8)";
  if (local) { ctx.shadowBlur = 2; ctx.shadowColor = "#ceefffc0"; }
  if (atlas.naturalWidth) ctx.drawImage(atlas, frame % 4 * 80, Math.floor(frame / 4) * 80, 80, 80, -40, -74 + bob, 80, p.walking ? 80 : 80 - bob);
  ctx.restore();
  if (local) {
    const marker = feet - 80 + round(sin(time * 3) * 1.5);
    for (let i = 0; i < 5; i++) {
      box(ctx, x - 7 + i * 1.5, marker + i * 2, 15 - 3 * i, 3, "#342450");
      if (i < 4) box(ctx, x - 6 + i * 1.5, marker + i * 2, 13 - i * 3, 2, i === 0 ? "#fffbea" : "#ffdd84");
    }
    if (mouse) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(p.facing.y, p.facing.x));
      ctx.fillStyle = "#ffe799"; ctx.beginPath(); ctx.moveTo(42, 0); ctx.lineTo(35, -4); ctx.lineTo(36, 0); ctx.lineTo(35, 4); ctx.fill(); ctx.restore();
    }
  } else if (!crowd || p.hp < p.maxHp) {
    label(ctx, p.name, x, y - 57, "#b4ffdb", 13, 84);
    box(ctx, x - 16, y - 54, 32, 4, "#081224"); box(ctx, x - 15, y - 53, 30 * p.hp / p.maxHp, 2, "#78fab4");
  }
  if (p.swing <= 0) return;
  const end = -.93 + (1 - p.swing / .18) * 2.54;
  ctx.save(); ctx.translate(x, y); ctx.rotate(p.swingAngle);
  ctx.globalAlpha = Math.min(1, p.swing * 16);
  ctx.shadowColor = color; ctx.shadowBlur = 6;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(0, 0, reach - 6 * i, Math.max(-1.56, end - 2.65), end);
    ctx.lineWidth = [3, 6, 5][i];
    ctx.strokeStyle = ["#fff5eb", color + "dd", color + "87"][i]; ctx.stroke();
  }
  sparkle(ctx, cos(end) * reach, sin(end) * reach, 5, "#fff"); ctx.restore();
}

function missile(ctx: Ctx, atlas: HTMLImageElement, shot: Projectile) {
  const { x, y, radius } = shot;
  const color = { fire: "#ff7658", arrow: "#affd79", light: "#ffdc57", curse: "#cf6eff" }[shot.kind];
  glow(ctx, x, y, radius * 4, color + "99");
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(shot.vy, shot.vx));
  if (shot.kind === "fire") { ctx.rotate(-Math.PI * .75); sprite(ctx, atlas, 11, 3, -3, radius * 3.6, radius * 3.6); }
  else if (shot.kind === "arrow") {
    box(ctx, -20,-1,24,2,color); box(ctx,-12,-1,14,1,"white");
    ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(-2,-4); ctx.lineTo(-1,4); ctx.fillStyle = "white"; ctx.fill();
  } else {
    ellipse(ctx, 0, 0, radius * 1.4, radius, color);
    sparkle(ctx, 0, 0, 3, "white");
  }
  ctx.restore();
}

function cursor(ctx: Ctx, pos: Vec) {
  const x = round(pos.x), y = round(pos.y);
  for (const [dx, dy] of [[1,0],[0,1],[-1,0],[0,-1]]) {
    box(ctx, x + dx * 6 - 1 - abs(dx), y + dy * 6 - 1 - abs(dy), 4 + abs(dx) * 2, 4 + abs(dy) * 2, "#170c2b");
    box(ctx, x + dx * 6 - abs(dx), y + dy * 6 - abs(dy), 2 + abs(dx) * 2, 2 + abs(dy) * 2, "#fff");
  }
  box(ctx, x, y, 2, 2, "#fec87c");
}

export class Field {
  private ctx: Ctx;
  private avatars: Record<Role, HTMLImageElement>;
  private entities = load("/game/entities.png");
  private custom?: HTMLImageElement;
  private landscape: Landscape;
  private vignette: CanvasGradient;
  private sparks: (Effect & { age: number })[] = [];
  private time = 0;
  effects = true;

  constructor(canvas: HTMLCanvasElement, seed: number) {
    this.avatars = Object.fromEntries(ROLES.map(role => [role, load(`/eternia/${role}.png`)])) as Record<Role, HTMLImageElement>;
    this.landscape = new Landscape(seed);
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas indisponível");
    this.ctx = ctx;
    ctx.imageSmoothingEnabled = false;
    this.vignette = ctx.createRadialGradient(W / 2, H / 2, 118, W / 2, H / 2, 385);
    this.vignette.addColorStop(0, "transparent");
    this.vignette.addColorStop(1, "rgba(1,3,20,.65)");
  }
  setHero(url?: string) { this.custom = url ? load(url) : undefined; }
  push(effects: Effect[]) {
    for (const effect of effects) this.sparks.push({ ...effect, age: 0 });
    if (this.sparks.length > 80) this.sparks.splice(0, this.sparks.length - 80);
  }
  draw(frame: Snapshot, dt: number, pointer: Vec | null) {
    this.time += dt;
    const ctx = this.ctx, p = frame.player;
    ctx.save();
    ctx.translate(CENTER.x - round(p.x), CENTER.y - round(p.y));
    this.landscape.draw(ctx, p, this.time, this.effects);
    for (const item of frame.items) drawItem(ctx, this.entities, item, this.time);
    for (const f of frame.enemies) if (f.warning > 0) {
      ellipse(ctx, f.x, f.y, 82, 82, "#ff36364b");
      ellipse(ctx, f.x, f.y, 82, 82, "#ff5656", 2);
      const size = 82 * Math.max(0, 1 - f.warning / .63);
      ellipse(ctx, f.x, f.y, size, size, "#ffbb7c", 2);
    }
    const actors = [...frame.enemies, ...frame.allies].sort((a, b) => a.y - b.y);
    for (const a of actors) {
      if ("kind" in a) drawEnemy(ctx, this.entities, a, this.time);
      else drawHero(ctx, this.avatars[a.role], a, this.time, false, false, CLASSES[a.role].range, frame.allies.length > 13);
    }
    const art = this.custom?.naturalWidth ? this.custom : this.avatars[p.role];
    drawHero(ctx, art, p, this.time, !!pointer, true, primary(p.role, p.skills.slash, p.heroLevel).range, false);
    for (const s of frame.shots) missile(ctx, this.entities, s);
    for (const fx of this.sparks) {
      const { x, y, color, size, kind } = fx;
      fx.age += dt;
      const a = fx.age;
      ctx.globalAlpha = Math.max(0, Math.min(1, (1 - a) * 2.5));
      if (kind === "text") label(ctx, fx.label!, x, y - 22 - a * 35, color, size);
      if (kind === "pulse" && a < .5) {
        const r = size * Math.min(1, 3.4 * a);
        ctx.globalAlpha = Math.max(0, 1 - a * 2);
        ellipse(ctx, x, y, r, r, color + "31");
        ellipse(ctx, x, y, r, r, color, 3);
        ellipse(ctx, x, y, r * .93, r * .93, "#fff", 1.2);
        for (let i = 0; i < 12; i++) sparkle(ctx, x + r * cos(i * TAU / 12 + a), y + r * sin(i * TAU / 12 + a), 2, "white");
      }
      if (kind === "particles" && a < .6 && this.effects) {
        ctx.globalAlpha = 1 - a / .6;
        for (let i = 0; i < size; i++) {
          const angle = i * 2.4;
          const radius = (22 + (i * 7) % 23) * sin(a * 3.25);
          box(ctx, x + radius * cos(angle), y + radius * sin(angle) - a * 26, i % 3 + 1, i % 3 + 1, color);
        }
      }
    }
    if (this.sparks.length) this.sparks = this.sparks.filter(s => s.age < 1);
    ctx.restore();
    ctx.fillStyle = this.vignette;
    ctx.fillRect(0, 0, W, H);
    if (p.hurtFlash > 0 && this.effects) box(ctx, 0, 0, W, H, "#ff355d2b");
    const boss = frame.area.boss;
    if (boss && (abs(boss.x - p.x) > 306 || abs(boss.y - p.y) > 181)) {
      const dir = Math.atan2(boss.y - p.y, boss.x - p.x);
      const dist = Math.min(267 / abs(cos(dir)), 123 / abs(sin(dir)));
      ctx.save(); ctx.translate(CENTER.x + cos(dir) * dist, CENTER.y + sin(dir) * dist);
      ctx.rotate(dir); glow(ctx, 0, 0, 16, "#f9464dce");
      ctx.beginPath(); ctx.moveTo(11,0); ctx.lineTo(-5,-8); ctx.lineTo(-2,0); ctx.lineTo(-5,8);
      ctx.fillStyle="#ffac60"; ctx.fill();ctx.strokeStyle="#3a0c17";ctx.lineWidth=1.4;ctx.closePath();ctx.stroke(); ctx.restore();
    }
    if (pointer) cursor(ctx, pointer);
  }
}
