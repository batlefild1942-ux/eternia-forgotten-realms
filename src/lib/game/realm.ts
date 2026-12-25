import type { Skill, SkillRanks } from "./skills";
import type { Role, Mode } from "./classes";

export const BIOMES = [
  { name: "Bosque de Cinza", guardian: "Raiz Antiga", color: "#93e891", ground: "#2c594d", shots: 5 },
  { name: "Cripta de Ossos", guardian: "Rei dos Mortos", color: "#cbadfc", ground: "#4a405e", shots: 7 },
  { name: "Forja de Magma", guardian: "Fúria de Basalto", color: "#ff8255", ground: "#65393e", shots: 9 },
  { name: "Vazio Estelar", guardian: "Devorador de Astros", color: "#77e7ff", ground: "#283860", shots: 11 },
] as const;
export const CANVAS_W = 640;
export const CANVAS_H = 400;
export const CENTER = { x: CANVAS_W / 2, y: CANVAS_H / 2 };
export const REGION_W = 1152;
export const REGION_H = 832;
export const LUNGE = .18;
export type Vec = { x: number; y: number };
export type Status = "ready" | "playing" | "paused" | "dead";
export type Sound = "sword" | "fire" | "dash" | "pickup" | "upgrade" | "level" | "hurt" | "dead" | "kill" | "portal" | "click";
export type EnemyKind = "slime" | "bat" | "aqua" | "skeleton" | "wraith" | "brute";
export type ItemKind = "coin" | "potion" | "gem" | "heart" | "mana" | "chest";
export type Action = "attack" | "magic" | "dodge" | "potion" | "interact" | "pause" | "resume" | "reset" | Skill;
export type Setup = { role: Role; heroName: string; mode: Mode; party: string };
export interface Input {
  move: Vec;
  aim: Vec | null;
  attack: boolean;
  magic: boolean;
}
export function idle(): Input { return { move: { x: 0, y: 0 }, aim: null, attack: false, magic: false }; }

export interface Avatar extends Vec {
  id: number; role: Role; name: string; facing: Vec; walking: boolean; stride: number;
  hp: number; maxHp: number; stealth: number; shield: number; haste: number;
  dashTimer: number; dashX: number; dashY: number; hurtFlash: number; swing: number; swingAngle: number;
}
export interface Hero extends Avatar {
  status: Status; mp: number; maxMp: number; xp: number; xpNext: number; heroLevel: number; skills: SkillRanks;
  gold: number; score: number; kills: number; bosses: number; potions: number; combo: number; comboTimer: number;
  attackCd: number; spellCd: number; dashCd: number; invuln: number; shieldTime: number;
  seconds: number; deepest: number; raidDamage: number; message: string; messageTime: number;
}
export interface Enemy extends Vec {
  id: number; kind: EnemyKind; zone: string; biome: number; level: number; radius: number; hp: number; maxHp: number;
  speed: number; damage: number; boss: boolean; phase: number; hitFlash: number; shootCd: number; attackCd: number;
  slow: number; stun: number; respawn: number; warning: number; home: Vec;
}
export interface Item extends Vec { kind: ItemKind; phase: number; used: boolean }
export interface Area extends Vec {
  key: string; biome: number; level: number; goal: number; progress: number; cleared: boolean; boss: Enemy | null;
}
export interface Region extends Area { enemies: Enemy[]; drops: Item[]; lastSeen: number; resetTimer: number }
export interface Projectile extends Vec {
  id: number; owner: number; vx: number; vy: number; damage: number; radius: number;
  kind: "arrow" | "fire" | "light" | "curse"; life: number; hits: number[]; pierce: number;
}
export interface Effect extends Vec {
  kind: "text" | "pulse" | "particles"; color: string; size: number; label?: string;
}
export interface EventList { effects: Effect[]; sounds: Sound[] }
export interface Snapshot {
  player: Hero; seed: number; area: Area; enemies: Enemy[]; items: Item[]; shots: Projectile[];
  allies: Avatar[]; players: number; events: EventList; nearby: AreaMark[];
}
export interface AreaMark extends Vec { progress: number; cleared: boolean; boss: boolean }
export interface Checkpoint {
  version: 2; seed: number; player: Hero; regions: Region[]; counter: number; time: number;
}
export interface Admission {
  token: string; snapshot: Snapshot;
}
export type Connection = "local" | "online" | "reconnecting" | "lost";
export interface Hud {
  status: Status; level: number; biome: string; score: number; hp: number; maxHp: number; mp: number; maxMp: number;
  xp: number; xpNext: number; heroLevel: number; skills: SkillRanks; points: number; kills: number; gold: number;
  potions: number; combo: number; seconds: number; message: string; dashCd: number; attackCd: number; spellCd: number;
  role: Role; mode: Mode; bosses: number; area: Area; heroPosition: Vec; nearby: AreaMark[];
  markers: { x: number; y: number; type: "enemy" | "boss" | "player" | "chest" }[];
  players: number; connection: Connection; shield: number; stealth: number; seed: number;
}
export interface Result {
  heroName: string; role: Role; mode: Mode; bosses: number; score: number; level: number; heroLevel: number;
  skills: SkillRanks; kills: number; gold: number; seconds: number; raidDamage: number;
  outcome: "fallen" | "retired"; seed: number;
}

export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export function unit(x: number, y: number) {
  const n = Math.hypot(x, y) || 1;
  return { x: x / n, y: y / n };
}
export function limitMove(x: number, y: number) { return Math.hypot(x, y) > 1 ? unit(x, y) : { x, y }; }
export function hash(x: number, y: number, seed: number) {
  let n = Math.imul(x | 0, 0x45d9f3b) ^ Math.imul(y | 0, 0x27d4eb2d) ^ seed;
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}
export function randomFor(x: number, y: number, seed: number) {
  let c = 0;
  return () => hash(x, y, seed + ++c * 397);
}
export function regionAt(pos: Vec): Vec {
  return { x: Math.floor(pos.x / REGION_W + .5), y: Math.floor(pos.y / REGION_H + .5) };
}
export const keyOf = ({ x, y }: Vec) => `${x}:${y}`;
export function regionInfo(x: number, y: number, seed: number) {
  const level = Math.floor(Math.hypot(x, y)) + 1;
  const variety = level > 2 ? Math.floor(hash(Math.floor(x / 3), Math.floor(y / 3), seed) * 3) : 0;
  const biome = ((x + 2 * y + variety) % 4 + 4) % 4;
  return { x, y, key: keyOf({ x, y }), level, biome, goal: Math.min(25, 7 + level) };
}

const BASE = {
  slime: [24, 37, 7, 13], aqua: [31, 43, 8, 14], bat: [20, 66, 6, 12],
  skeleton: [43, 50, 10, 15], wraith: [41, 42, 12, 14], brute: [305, 43, 18, 34],
};
export function foe(id: number, kind: EnemyKind, area: Area, pos: Vec, roll: number, allies = 1): Enemy {
  const [life, pace, hit, radius] = BASE[kind];
  const t = area.level - 1, boss = kind === "brute";
  const hp = Math.ceil(life * (1 + t * .34) * (boss ? 1 + Math.max(0, allies - 1) * .62 : 1));
  return {
    ...pos, id, home: { x: pos.x, y: pos.y }, kind, zone: area.key, biome: area.biome, level: area.level, boss,
    hp, maxHp: hp, radius, speed: pace * (1 + Math.min(.82, t * .05)), damage: Math.round(hit * (1 + t * .17)),
    phase: roll * Math.PI * 2, attackCd: 0, shootCd: 1.4 + roll, hitFlash: 0, respawn: 0, stun: 0, slow: 0, warning: 0,
  };
}

// Each region is populated deterministically on first approach, independently of discovery order.
export function populate(x: number, y: number, seed: number, next: () => number): Region {
  const random = randomFor(x, y, seed);
  const region: Region = { ...regionInfo(x, y, seed), progress: 0, boss: null, cleared: false, enemies: [], drops: [], lastSeen: 0, resetTimer: 0 };
  const origin = { x: x * REGION_W, y: y * REGION_H };
  function position(avoid = 40) {
    let point = origin;
    for (let i = 0; i < 120; i++) {
      point = { x: Math.round(origin.x + (random() - .5) * (REGION_W - 76)), y: Math.round(origin.y + (random() - .5) * (REGION_H - 76)) };
      if (Math.abs(point.x) < 338 && Math.abs(point.y) < 218) continue;
      if (region.enemies.every(e => distance(point, e) > avoid) && region.drops.every(e => distance(point, e) > 52)) break;
    }
    return point;
  }
  const add = (type: EnemyKind, pos: Vec) => region.enemies.push(foe(next(), type, region, pos, random()));
  const drop = (kind: ItemKind, pos: Vec) => region.drops.push({ ...pos, kind, used: false, phase: random() * 6 });
  if (!x && !y) {
    const pack: [EnemyKind, number, number][] = [["slime",-165,-49],["bat",112,-81],["aqua",161,63],["bat",-250,61],["slime",-65,112],["skeleton",236,-78],["slime",-75,-132],["aqua",264,22]];
    for (const [type, x0, y0] of pack) add(type, { x: x0, y: y0 });
    drop("chest", { x: -136, y: 72 }); drop("coin", { x: 54, y: 107 }); drop("gem", { x: -68, y: -76 });
  }
  const choices: EnemyKind[] = ["bat", "slime", "aqua", region.level > 1 ? "skeleton" : "slime"];
  if (region.level >= 2) choices.push("wraith", "skeleton");
  if (region.biome === 1) choices.push("skeleton");
  while (region.enemies.length < Math.min(59, 34 + 2 * region.level)) add(choices[Math.floor(random() * choices.length)], position(74));
  for (let i = 0; i < 3; i++) drop("chest", position());
  const kinds: ItemKind[] = ["gem", "gem", "coin", "coin", "potion", "mana", "heart"];
  for (let i = 0; i < 13; i++) drop(kinds[Math.floor(random() * kinds.length)], position());
  return region;
}
