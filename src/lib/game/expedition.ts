import type { Mode, Role } from "./classes";
import { availablePoints, type Skill } from "./skills";
import type { SceneFrame as Snapshot } from "./wire";
import { Field } from "./field";
import { RealmWorld, emptyArea, newHero } from "./simulation";
import { RealmLink } from "./network";
import { freshSeed, readCheckpoint, writeCheckpoint } from "./checkpoint";
import {
  BIOMES, CENTER, limitMove, unit, type Action, type Admission, type Connection, type Hud, type Input,
  type Result, type Setup, type Sound, type Vec,
} from "./realm";

export const MOTION_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
interface Options {
  onHud: (hud: Hud) => void;
  onGameOver: (result: Result) => void;
  onRaidDamage: (damage: number) => void;
  onSound: (sound: Sound) => void;
}

function unpack(frame: Snapshot, mode: Mode, connection: Connection): Hud {
  const p = frame.player;
  const markers: Hud["markers"] = [];
  for (const e of frame.enemies) markers.push({ x: e.x, y: e.y, type: e.boss ? "boss" : "enemy" });
  for (const h of frame.allies) markers.push({ x: h.x, y: h.y, type: "player" });
  for (const i of frame.items) if (i.kind === "chest" && !i.used) markers.push({ x: i.x, y: i.y, type: "chest" });
  return {
    status: p.status, level: frame.area.level, biome: BIOMES[frame.area.biome].name, score: p.score,
    hp: Math.ceil(p.hp), maxHp: p.maxHp, mp: Math.floor(p.mp), maxMp: p.maxMp, xp: p.xp, xpNext: p.xpNext,
    heroLevel: p.heroLevel, skills: { ...p.skills }, points: availablePoints(p.skills, p.heroLevel), kills: p.kills,
    gold: p.gold, potions: p.potions, combo: p.combo, seconds: Math.floor(p.seconds), message: p.message,
    dashCd: p.dashCd, attackCd: p.attackCd, spellCd: p.spellCd, role: p.role, mode, bosses: p.bosses,
    area: frame.area, heroPosition: { x: p.x, y: p.y }, nearby: frame.nearby, markers, players: frame.players,
    connection, shield: p.shield, stealth: p.stealth, seed: frame.seed,
  };
}
export function initialState(session: Setup): Hud {
  return unpack({
    seed: 1, player: newHero(1, session.role, session.heroName), area: emptyArea(1), players: 1, events: { effects: [], sounds: [] },
    nearby: [], enemies: [], shots: [], items: [], allies: [],
  }, session.mode, session.mode === "solo" ? "local" : "online");
}

// Display interpolation never changes the coordinates used in the shared simulation.
function smooth<T extends Vec>(previous: T | undefined, next: T, weight: number): T {
  return previous ? { ...next, x: previous.x + (next.x - previous.x) * weight, y: previous.y + (next.y - previous.y) * weight } : next;
}
function blend<T extends Vec & { id: number }>(prev: T[], dest: T[], factor: number) {
  const byId = new Map(prev.map(v => [v.id, v]));
  return dest.map(v => smooth(byId.get(v.id), v, factor));
}

export class Expedition {
  private readonly field: Field;
  private readonly opts: Options;
  private readonly role: Role;
  private readonly mode: Mode;
  private world?: RealmWorld;
  private link?: RealmLink;
  private connection: Connection;
  private frame: Snapshot;
  private visual: Snapshot;
  private held = new Set<string>();
  private keys = new Set<string>();
  private stick: Vec = { x: 0, y: 0 };
  private pointer: Vec | null = null;
  private heading: Vec | null = null;
  private menu = false;
  private ended = false;
  private lastRaid = 0;
  private lastFrame = performance.now();
  private lastHud = 0;
  private saved = 0;
  private raf = 0;

  constructor(canvas: HTMLCanvasElement, setup: Setup & { admission?: Admission }, opts: Options) {
    this.opts = opts;
    this.role = setup.role;
    this.mode = setup.mode;
    if (setup.mode === "coop" && setup.admission) {
      this.connection = "online";
      this.frame = setup.admission.snapshot;
      this.link = new RealmLink(setup.admission.token, frame => this.consume(frame), status => {
        this.connection = status;
        this.emit();
      });
    } else {
      this.connection = "local";
      const checkpoint = readCheckpoint(this.role);
      this.world = new RealmWorld(checkpoint?.seed ?? freshSeed(), false, checkpoint ?? undefined);
      this.world.add(1, this.role, setup.heroName, checkpoint?.player);
      this.frame = this.world.snapshot(1);
    }
    this.lastRaid = this.frame.player.raidDamage;
    this.visual = this.frame;
    this.field = new Field(canvas, this.frame.seed);
    this.emit();
    this.raf = requestAnimationFrame(this.loop);
  }
  get state() { return this.ended ? "dead" : this.menu ? "paused" : this.frame.player.status; }
  setEffects(value: boolean) { this.field.effects = value; }
  setSprites(url?: string) { this.field.setHero(url); }
  setName(name: string) {
    if (this.world) this.frame.player.name = name;
    this.link?.update(this.input(), [], name);
  }
  save() {
    if (!this.world || this.ended) return;
    const p = this.frame.player;
    if (p.seconds > 0 || availablePoints(p.skills, p.heroLevel) < 3 || p.score > 0) {
      writeCheckpoint(this.role, this.world.checkpoint(1));
    }
  }
  destroy(immediate = false) {
    cancelAnimationFrame(this.raf);
    this.link?.stop(immediate);
    this.save();
  }
  private emit() { this.opts.onHud(unpack(this.frame, this.mode, this.connection)); }
  private consume(frame: Snapshot) {
    if (this.ended) return;
    const old = this.frame.player;
    this.frame = frame;
    this.field.push(frame.events.effects);
    for (const sound of frame.events.sounds) this.opts.onSound(sound);
    if (frame.player.raidDamage > this.lastRaid) {
      this.opts.onRaidDamage(frame.player.raidDamage - this.lastRaid);
      this.lastRaid = frame.player.raidDamage;
      this.save();
    }
    if (frame.player.status === "dead") this.end("fallen");
    else if (this.link && (old.status !== frame.player.status || this.menu)) this.emit();
  }
  private input(): Input {
    const down = (key: string) => Number(this.keys.has(key));
    const forward = down("KeyW") - down("KeyS"), side = down("KeyD") - down("KeyA");
    const dx = down("ArrowRight") - down("ArrowLeft"), dy = down("ArrowDown") - down("ArrowUp");
    const aim = this.heading;
    const move = this.stick.x || this.stick.y ? this.stick : aim
      ? limitMove(dx + aim.x * forward - aim.y * side, dy + aim.y * forward + aim.x * side)
      : limitMove(dx + side, dy - forward);
    let attack = false, magic = false;
    for (const code of this.held) {
      if (code.startsWith("attack:")) attack = true; else magic = true;
    }
    return { move, aim, attack, magic };
  }
  private send(...actions: Action[]) {
    if (this.ended) return;
    const input = this.input();
    if (this.world) {
      this.world.control(1, input, actions);
      if (actions.length) {
        this.consume(this.world.snapshot(1));
        this.emit();
      }
    } else this.link?.update(input, actions);
  }
  private clear() {
    this.keys.clear(); this.held.clear();
    this.pointer = this.heading = null;
    this.stick = { x: 0, y: 0 };
  }
  clearInput() { this.clear(); this.send(); }
  pause() {
    if (this.ended || this.menu) return;
    this.clear();
    this.menu = true;
    this.send("pause");
    this.save();
  }
  resume() {
    if (this.ended || !this.menu) return;
    this.menu = false; this.lastFrame = performance.now(); this.send("resume");
  }
  upgradeSkill(key: Skill) { this.send(key); this.save(); }
  resetSkills() { this.send("reset"); this.save(); }
  setKey(code: string, down: boolean) {
    if (this.menu || this.ended) return;
    if (MOTION_KEYS.includes(code)) {
      if (down) this.keys.add(code); else this.keys.delete(code);
      if (!this.keys.size && !this.pointer) this.heading = null;
      this.send();
    } else if (code === "Space" || code === "KeyJ") this.holdAction("attack", down, code);
    else if (code === "KeyF" || code === "KeyL") this.holdAction("magic", down, code);
  }
  pointAt(x: number, y: number) {
    if (this.menu || this.ended) return;
    this.pointer = { x, y };
    if (Math.hypot(x - CENTER.x, y - CENTER.y) > 5) this.heading = unit(x - CENTER.x, y - CENTER.y);
    this.send();
  }
  leavePointer() {
    this.pointer = null;
    if (!this.keys.size) this.heading = null;
    this.send();
  }
  setTouchAxis(x: number, y: number) {
    if (this.menu || this.ended) return;
    this.pointer = this.heading = null;
    this.stick = Math.hypot(x, y) < .11 ? { x: 0, y: 0 } : limitMove(x, y);
    this.send();
  }
  holdAction(action: "attack" | "magic", down: boolean, source: string) {
    if (this.menu || this.ended) return;
    const key = `${action}:${source}`;
    if (this.held.has(key) === down) return;
    if (down) { this.held.add(key); this.send(action); }
    else { this.held.delete(key); this.send(); }
  }
  trigger(action: "dash" | "interact" | "potion") {
    if (!this.menu) this.send(action === "dash" ? "dodge" : action);
  }
  retire() { this.end("retired"); }
  private end(outcome: Result["outcome"]) {
    if (this.ended) return;
    this.ended = true;
    this.clear();
    this.link?.stop();
    if (this.world) writeCheckpoint(this.role, null);
    const p = this.frame.player;
    p.status = "dead";
    this.emit();
    this.opts.onGameOver({
      heroName: p.name, role: p.role, mode: this.mode, bosses: p.bosses, score: p.score, level: p.deepest,
      heroLevel: p.heroLevel, skills: { ...p.skills }, kills: p.kills, gold: p.gold, seconds: Math.floor(p.seconds),
      raidDamage: p.raidDamage, outcome, seed: this.frame.seed,
    });
  }
  private loop = (now: number) => {
    if (this.ended) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.max(0, Math.min(.065, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    if (this.menu) return;
    if (this.world) {
      const n = Math.ceil(dt / .025) || 1;
      for (let i = 0; i < n; i++) this.world.step(dt / n);
      this.consume(this.world.snapshot(1));
      this.visual = this.frame;
      if (now - this.saved > 2300 && this.state === "playing") { this.saved = now; this.save(); }
    } else {
      const dest = this.frame, prev = this.visual;
      const k = 1 - Math.exp(-dt * 18);
      const player = smooth(prev.player, dest.player, k);
      if (this.heading) player.facing = this.heading;
      this.visual = {
        ...dest, player,
        enemies: blend(prev.enemies, dest.enemies, k),
        allies: blend(prev.allies, dest.allies, k),
        shots: blend(prev.shots, dest.shots, k),
      };
    }
    this.field.draw(this.visual, dt, this.pointer);
    if (!this.ended && now - this.lastHud > 93) { this.lastHud = now; this.emit(); }
  };
}
