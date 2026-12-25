import { CLASSES, dashPower, primary, skillInfo, special, type Role } from "./classes";
import {
  BIOMES, LUNGE, REGION_H, REGION_W, distance, foe, idle, keyOf, populate, regionAt, regionInfo, unit,
  type Action, type Area, type Avatar, type Checkpoint, type Effect, type Enemy, type EventList, type Hero,
  type Input, type Item, type Projectile, type Region, type Snapshot, type Sound, type Vec,
} from "./realm";
import { MAX_RANK, SKILLS, availablePoints, firstRanks, type Skill } from "./skills";

interface Member {
  hero: Hero;
  input: Input;
  ready: boolean;
  dashHits: Set<number>;
  events: EventList;
  regions: Region[];
}
const emptyEvents = (): EventList => ({ effects: [], sounds: [] });
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const tau = Math.PI * 2;
const gold = "#ffe18b";
const dot = (a: Vec, b: Vec, f: Vec) => (b.x - a.x) * f.x + (b.y - a.y) * f.y;
const lifespan = (n: number, dt: number) => Math.max(0, n - dt);

export function newHero(id: number, role: Role, name: string): Hero {
  const spec = CLASSES[role];
  return {
    id, name, role, x: 0, y: 0, status: "ready", facing: { x: .8, y: .6 }, walking: false, stride: 0,
    hp: spec.hp, maxHp: spec.hp, mp: spec.mp, maxMp: spec.mp, xp: 0, xpNext: 65, heroLevel: 1,
    score: 0, gold: 0, kills: 0, bosses: 0, potions: 3, skills: firstRanks(), combo: 0, comboTimer: 0,
    attackCd: 0, spellCd: 0, dashCd: 0, dashTimer: 0, dashX: 1, dashY: 0, swing: 0, swingAngle: 0,
    hurtFlash: 0, invuln: 1.05, shield: 0, shieldTime: 0, stealth: 0, haste: 0, seconds: 0, deepest: 1,
    raidDamage: 0, message: "", messageTime: 0,
  };
}

export function emptyArea(seed: number): Area {
  return { ...regionInfo(0, 0, seed), progress: 0, cleared: false, boss: null };
}

/** One simulation, either owned by the browser for solo play or by the server for the group. */
export class RealmWorld {
  readonly seed: number;
  readonly coop: boolean;
  readonly members = new Map<number, Member>();
  readonly regions = new Map<string, Region>();
  private shots: Projectile[] = [];
  private counter = 0;
  private time = 0;
  private lastPrune = 0;
  private nextId = () => ++this.counter;

  constructor(seed: number, coop = false, saved?: Checkpoint) {
    this.seed = seed;
    this.coop = coop;
    if (saved) {
      this.time = saved.time;
      this.counter = saved.counter;
      for (const region of saved.regions) {
        region.boss = region.enemies.find(e => e.boss && e.hp > 0) ?? null;
        this.regions.set(region.key, region);
      }
    }
  }

  private region(coord: Vec) {
    const key = keyOf(coord);
    let area = this.regions.get(key);
    if (!area) {
      area = populate(coord.x, coord.y, this.seed, this.nextId);
      this.regions.set(key, area);
    }
    area.lastSeen = this.time;
    return area;
  }

  // Load the surroundings before they can scroll into view. No portals or camera teleports.
  private activeRegions(p: Vec) {
    const min = regionAt({ x: p.x - 480, y: p.y - 340 });
    const max = regionAt({ x: p.x + 480, y: p.y + 340 });
    const regions: Region[] = [];
    for (let y = min.y; y <= max.y; y++) for (let x = min.x; x <= max.x; x++) regions.push(this.region({ x, y }));
    return regions;
  }

  add(id: number, role: Role, name: string, saved?: Hero) {
    const hero = saved ?? newHero(id, role, name);
    Object.assign(hero, { id, name, walking: false, status: "ready", invuln: 1, dashTimer: 0, hurtFlash: 0, swing: 0, message: "", messageTime: 0 });
    if (this.coop && this.members.size) {
      const angle = id * 2.39996;
      const dist = Math.min(98, Math.sqrt(this.members.size) * 23 + 22);
      hero.x = Math.round(dist * Math.sin(angle));
      hero.y = Math.round(dist * Math.cos(angle));
    }
    this.members.set(id, { hero, input: idle(), ready: true, dashHits: new Set(), events: emptyEvents(), regions: this.activeRegions(hero) });
    return hero;
  }

  remove(id: number) {
    this.members.delete(id);
    this.shots = this.shots.filter(s => s.owner !== id);
  }

  checkpoint(id: number): Checkpoint {
    return {
      version: 2, seed: this.seed, player: this.members.get(id)!.hero, counter: this.counter, time: this.time,
      regions: Array.from(this.regions.values()).sort((a, b) => b.lastSeen - a.lastSeen).slice(0, 20),
    };
  }

  nearbyArea(p: Vec) { return this.region(regionAt(p)); }

  private effect(point: Vec, kind: Effect["kind"], color: string, size: number, label?: string) {
    const e: Effect = { x: Math.round(point.x), y: Math.round(point.y), kind, color, size, label };
    for (const m of this.members.values()) {
      if (m.hero.status !== "paused" && Math.abs(point.x - m.hero.x) < 450 && Math.abs(point.y - m.hero.y) < 320 && m.events.effects.length < 44) m.events.effects.push(e);
    }
  }

  private sound(m: Member, sound: Sound) {
    if (!m.events.sounds.includes(sound)) m.events.sounds.push(sound);
  }

  private notify(p: Hero, text: string, time = 2.15) { p.message = text; p.messageTime = time; }

  private skill(m: Member, action: Skill | "reset") {
    const p = m.hero;
    const old = p.skills.vitality;
    if (action === "reset") {
      p.skills = firstRanks();
      this.notify(p, "Pontos de habilidade devolvidos");
    } else {
      if (p.skills[action] >= MAX_RANK || !availablePoints(p.skills, p.heroLevel)) return;
      const rank = ++p.skills[action];
      this.notify(p, `${skillInfo(p.role, action).name} · Nível ${rank}`);
      this.sound(m, "upgrade");
      this.effect(p, "particles", skillInfo(p.role, action).color, 20);
    }
    const change = (p.skills.vitality - old) * 20;
    if (change) {
      p.hp *= (p.maxHp + change) / p.maxHp;
      p.maxHp += change;
    }
    p.dashCd = Math.min(p.dashCd, dashPower(p.role, p.skills.dash).cooldown);
  }

  control(id: number, input: Input, commands: Action[]) {
    const m = this.members.get(id);
    if (!m || m.hero.status === "dead") return;
    const p = m.hero;
    m.input = input;
    for (const command of commands) {
      if (command === "pause") { p.status = "paused"; p.walking = false; m.input = idle(); continue; }
      if (command === "resume") { p.status = m.ready ? "ready" : "playing"; continue; }
      if (command === "reset" || SKILLS.includes(command as Skill)) { this.skill(m, command as Skill | "reset"); continue; }
      if (p.status === "paused") continue;
      if (command === "potion") { this.potion(m); continue; }
      if (command === "interact") { this.interact(m, true); continue; }
      p.status = "playing";
      m.ready = false;
      this.orient(m);
      if (command === "dodge") this.dash(m);
      if (command === "attack") this.attack(m);
      if (command === "magic") this.cast(m, true);
    }
    if (p.status !== "paused") {
      this.orient(m);
      if (input.move.x || input.move.y || input.attack || input.magic) { p.status = "playing"; m.ready = false; }
    }
  }

  private orient(m: Member) {
    const { move, aim } = m.input;
    if (aim) m.hero.facing = { ...aim };
    else if (move.x || move.y) m.hero.facing = unit(move.x, move.y);
  }

  private autoAim(m: Member, range: number) {
    const p = m.hero;
    let target: Enemy | undefined;
    for (const r of m.regions) for (const foe of r.enemies) {
      if (foe.hp <= 0) continue;
      const dist = distance(foe, p);
      if (dist > range || (m.input.aim && dot(p, foe, p.facing) < dist * .91)) continue;
      target = foe;
      range = dist;
    }
    if (target && !m.input.aim) p.facing = unit(target.x - p.x, target.y - p.y);
    return target;
  }

  private shoot(owner: number, origin: Vec, dir: Vec, delta: number, kind: Projectile["kind"], damage: number, speed: number, range: number, pierce = 0) {
    const angle = Math.atan2(dir.y, dir.x) + delta;
    const x = Math.cos(angle), y = Math.sin(angle);
    this.shots.push({
      id: this.nextId(), owner, kind, damage, x: origin.x + x * 12, y: origin.y + y * 12, vx: x * speed, vy: y * speed,
      life: range / speed, radius: kind === "fire" ? 7 : kind === "arrow" ? 4 : 6, hits: [], pierce,
    });
  }

  private attack(m: Member) {
    const p = m.hero;
    if (p.attackCd > 0) return;
    const { damage, cooldown, range } = primary(p.role, p.skills.slash, p.heroLevel);
    p.attackCd = cooldown;
    this.autoAim(m, range + 18);
    this.sound(m, "sword");
    if (p.role === "mago") this.shoot(p.id, p, p.facing, 0, "fire", damage, 335, range);
    else if (p.role === "arqueira") this.shoot(p.id, p, p.facing, 0, "arrow", damage, 510, range, Number(p.skills.slash >= 3));
    else if (p.role === "sacerdotisa") this.shoot(p.id, p, p.facing, 0, "light", damage, 384, range);
    else {
      p.swing = .18;
      p.swingAngle = Math.atan2(p.facing.y, p.facing.x);
      const hidden = p.stealth > 0;
      const critical = p.role === "assassino" && (hidden || Math.random() < .25);
      const mult = hidden ? 3 : critical ? 2 : p.role === "berserker" && p.hp <= p.maxHp / 2 ? 1.5 : 1;
      const threshold = p.role === "berserker" ? -.4 : -.06;
      for (const r of m.regions) for (const e of r.enemies.slice()) {
        if (e.hp <= 0) continue;
        const d = distance(p, e);
        if (d < range + e.radius && (dot(p, e, p.facing) >= d * threshold || d < 17)) {
          this.hit(m, e, Math.round(damage * mult), critical, 9);
        }
      }
      p.stealth = 0;
    }
  }

  private shield(p: Hero, amount: number, duration: number) {
    p.shield = Math.max(p.shield, amount);
    p.shieldTime = Math.max(p.shieldTime, duration);
  }

  private cast(m: Member, first: boolean) {
    const p = m.hero;
    if (p.spellCd > 0) return;
    const s = special(p.role, p.skills.fire, p.heroLevel);
    if (p.mp < s.cost) { if (first) this.notify(p, "Mana insuficiente", 1.2); return; }
    p.mp -= s.cost;
    p.spellCd = s.cooldown;
    this.sound(m, "fire");
    if (p.role === "arqueira") {
      this.autoAim(m, 400);
      for (let i = 0; i < s.count; i++) this.shoot(p.id, p, p.facing, (i - (s.count - 1) / 2) * .146, "arrow", s.damage, 480, 430, 3);
      return;
    }
    if (p.role === "assassino") {
      p.stealth = s.stealth;
      this.effect(p, "particles", "#c584ff", 24);
      this.effect(p, "text", "#edb5ff", 18, "Invisível");
      return;
    }
    let center: Vec = p;
    if (p.role === "mago") {
      const target = this.autoAim(m, 325);
      center = target ?? { x: p.x + p.facing.x * 130, y: p.y + p.facing.y * 130 };
    }
    if (p.role === "sacerdotisa") {
      for (const ally of this.members.values()) {
        const friend = ally.hero;
        if (friend.status === "dead" || distance(friend, p) > s.radius) continue;
        const amount = Math.min(s.heal, friend.maxHp - friend.hp);
        friend.hp += amount;
        this.shield(friend, s.shield, 6);
        this.effect(friend, "text", "#a5ffbe", 19, amount > 0 ? `+${Math.ceil(amount)} HP` : `+${s.shield} escudo`);
      }
    }
    if (p.role === "guerreiro") this.shield(p, s.shield, 6);
    this.blast(m, center, s.radius, s.damage, skillInfo(p.role, "fire").color, true);
  }

  private blast(m: Member, center: Vec, radius: number, damage: number, color: string, enhanced = false) {
    const pos = { x: center.x, y: center.y };
    this.effect(pos, "pulse", color, radius);
    this.effect(pos, "particles", color, enhanced ? 22 : 12);
    for (const r of m.regions) for (const e of r.enemies.slice()) {
      if (e.hp <= 0 || distance(e, pos) > radius + e.radius) continue;
      if (enhanced && m.hero.role === "mago") e.slow = 3;
      if (enhanced && m.hero.role === "berserker") e.stun = 1;
      this.hit(m, e, damage, false, enhanced ? 11 : 0);
    }
  }

  private dash(m: Member) {
    const p = m.hero;
    if (p.dashCd > 0) return;
    const move = m.input.move;
    const dir = move.x || move.y ? unit(move.x, move.y) : p.facing;
    p.dashX = dir.x; p.dashY = dir.y; p.dashTimer = LUNGE;
    p.dashCd = dashPower(p.role, p.skills.dash).cooldown;
    p.invuln = Math.max(p.invuln, .38);
    m.dashHits.clear();
    if (p.role === "arqueira") p.haste = 2;
    if (p.role === "sacerdotisa") for (const other of this.members.values()) {
      if (distance(p, other.hero) < 150) this.shield(other.hero, 8 + p.skills.dash * 2, 3);
    }
    if (p.role === "mago") this.blast(m, p, 64, 12 + p.heroLevel * 4 + p.skills.dash * 3, "#849dff");
    this.effect(p, "particles", "#74ebff", 13);
    this.sound(m, "dash");
  }

  private potion(m: Member) {
    const p = m.hero;
    if (!p.potions) { this.notify(p, "Sem poções. Procure um baú.", 1.45); return; }
    if (p.hp >= p.maxHp) { this.notify(p, "Sua vida já está cheia", 1.3); return; }
    p.potions--;
    const gain = Math.min(p.maxHp - p.hp, 45 + (p.skills.vitality - 1) * 8);
    p.hp += gain;
    this.sound(m, "pickup");
    this.effect(p, "text", "#99ffa2", 18, `+${Math.round(gain)} HP`);
    this.effect(p, "particles", "#7ce577", 14);
  }

  private interact(m: Member, manual = false) {
    const p = m.hero;
    let count = 0;
    for (const r of m.regions) for (const obj of r.drops) {
      if (obj.used || distance(p, obj) > (manual ? 55 : obj.kind === "chest" ? 28 : 23)) continue;
      obj.used = true;
      count++;
      this.collect(m, obj, r.level);
    }
    if (manual && !count) this.notify(p, "Aproxime-se de um item ou baú", 1.6);
  }

  private collect(m: Member, item: Item, level: number) {
    const p = m.hero;
    let message = "";
    if (item.kind === "chest" || item.kind === "coin") {
      const chest = item.kind === "chest";
      const amount = chest ? 35 + 10 * level : 12 + 3 * level;
      p.gold += amount;
      p.score += chest ? 90 + level * 25 : amount * 4;
      if (chest) {
        p.potions += 1;
        this.award(m, 25);
      }
      message = `+${amount} ouro${chest ? " · +25 XP · +1 poção" : ""}`;
    } else if (item.kind === "gem") {
      p.score += 60 + level * 20; this.award(m, 18); message = "+18 XP";
    } else if (item.kind === "heart") {
      p.hp = Math.min(p.maxHp, p.hp + 24); message = "+24 HP";
    } else if (item.kind === "mana") {
      p.mp = Math.min(p.maxMp, p.mp + 28); message = "+28 MP";
    } else { p.potions += 1; message = "+1 poção"; }
    this.sound(m, "pickup");
    this.effect(item, "particles", gold, 12);
    this.effect(item, "text", gold, 17, message);
  }

  private award(m: Member, xp: number) {
    const p = m.hero;
    p.xp += xp;
    while (p.xp >= p.xpNext) {
      const before = availablePoints(p.skills, p.heroLevel);
      p.xp -= p.xpNext;
      p.heroLevel++;
      p.xpNext = 65 + p.heroLevel * 42 + p.heroLevel ** 2 * 3;
      p.maxHp += 12; p.hp = Math.min(p.maxHp, p.hp + 35);
      p.maxMp += 6; p.mp = p.maxMp; p.score += 250;
      this.sound(m, "level");
      this.effect(p, "particles", gold, 29);
      this.notify(p, `Nível ${p.heroLevel}! ${availablePoints(p.skills, p.heroLevel) > before ? "+1 ponto de habilidade" : "+Vida, mana e dano"}`, 2.6);
    }
  }

  private keepInRegion(e: Enemy) {
    const r = this.regions.get(e.zone)!;
    const cx = r.x * REGION_W, cy = r.y * REGION_H;
    e.x = clamp(e.x, cx - REGION_W / 2 + 4, cx + REGION_W / 2 - 4);
    e.y = clamp(e.y, cy - REGION_H / 2 + 4, cy + REGION_H / 2 - 4);
  }

  private hit(m: Member, e: Enemy, damage: number, critical = false, knock = 0) {
    if (e.hp <= 0) return;
    const p = m.hero;
    e.hp -= damage; e.hitFlash = .14;
    if (e.hp <= 0) { this.kill(m, e); return; }
    this.effect(e, "text", critical ? "#ffe060" : "#fff6f3", critical ? 22 : 17, `${critical ? "Crítico! " : ""}−${damage}`);
    if (!e.boss && knock) {
      const dir = unit(e.x - p.x, e.y - p.y);
      e.x += dir.x * knock; e.y += dir.y * knock;
      this.keepInRegion(e);
    }
  }

  private kill(m: Member, e: Enemy) {
    const p = m.hero, r = this.regions.get(e.zone)!;
    e.hp = 0;
    e.respawn = 38 + Math.random() * 18;
    p.kills++;
    p.combo = p.comboTimer > 0 ? p.combo + 1 : 1;
    p.comboTimer = 3.2;
    const score = Math.round((e.boss ? 820 : 55 + e.level * 8) * (1 + Math.min(10, p.combo) * .1) * (1 + .2 * (e.level - 1)));
    const xp = Math.round((e.boss ? 140 : e.kind === "slime" ? 14 : e.kind === "wraith" ? 28 : 18) * (1 + .16 * (e.level - 1)));
    p.score += score; p.gold += e.boss ? 85 : 3 + e.level;
    p.mp = Math.min(p.maxMp, p.mp + (e.boss ? 25 : 4));
    p.raidDamage += 26 + e.level * 9 + (e.boss ? 180 : 0);
    this.award(m, xp);
    this.sound(m, "kill");
    this.effect(e, "text", gold, 18, `+${score} · +${xp} XP`);
    this.effect(e, "particles", BIOMES[e.biome].color, e.boss ? 40 : 12);
    const group: Member[] = [];
    for (const ally of this.members.values()) {
      if (ally !== m && (ally.hero.status !== "playing" || distance(ally.hero, e) > 415)) continue;
      group.push(ally);
      if (ally !== m) {
        this.award(ally, Math.ceil(xp * .65));
        ally.hero.score += Math.ceil(score * .5);
        ally.hero.gold += e.boss ? 50 : 2;
      }
    }
    if (e.boss) {
      r.boss = null; r.cleared = true; r.resetTimer = 120;
      r.enemies = r.enemies.filter(item => !item.boss);
      for (const member of group) {
        const h = member.hero;
        h.bosses++; h.potions++; h.hp = Math.min(h.maxHp, h.hp + 42);
        this.sound(member, "portal");
        this.notify(h, `${BIOMES[e.biome].guardian} derrotado! Explore além desta região.`, 3.8);
      }
      r.drops.push({ x: e.x, y: e.y, kind: "chest", used: false, phase: 0 });
      return;
    }
    if (Math.random() < .21 && r.drops.length < 45) r.drops.push({ x: e.x, y: e.y, kind: Math.random() < .45 ? "heart" : "coin", used: false, phase: 0 });
    if (!r.cleared && !r.boss && ++r.progress >= r.goal) {
      const dx = r.x * REGION_W >= p.x ? 1 : -1;
      const spot = { x: p.x + 170 * dx, y: p.y + (r.y * REGION_H > p.y ? 75 : -75) };
      r.boss = foe(this.nextId(), "brute", r, spot, Math.random(), group.length);
      this.keepInRegion(r.boss);
      r.enemies.push(r.boss);
      this.effect(r.boss, "pulse", "#ff8955", 82);
      for (const member of this.members.values()) if (keyOf(regionAt(member.hero)) === r.key || member === m) {
        this.sound(member, "portal");
        this.notify(member.hero, `${BIOMES[e.biome].guardian} despertou!`, 3);
      }
    }
  }

  private hurt(m: Member, amount: number, source: Vec) {
    const p = m.hero;
    if (p.status !== "playing" || p.invuln > 0 || p.stealth > 0) return;
    const blocked = Math.min(amount, p.shield);
    p.shield -= blocked;
    p.hp = Math.max(0, p.hp - amount + blocked);
    p.invuln = .72;
    if (amount > blocked) {
      p.hurtFlash = .17; p.combo = p.comboTimer = 0;
      const dir = unit(p.x - source.x, p.y - source.y);
      p.x += dir.x * 7; p.y += dir.y * 7;
      this.sound(m, "hurt");
      this.effect({ x: p.x, y: p.y - 23 }, "text", "#ff879d", 17, `−${amount - blocked} HP`);
    } else this.effect(p, "text", "#92fafd", 17, "Bloqueio");
    if (!p.hp) { p.status = "dead"; p.walking = false; this.sound(m, "dead"); }
  }

  private advanceHero(m: Member, dt: number) {
    const p = m.hero;
    if (p.status === "paused" || p.status === "dead") return;
    if (p.messageTime > 0 && (p.messageTime -= dt) <= 0) p.message = "";
    if (p.status !== "playing") return;
    p.seconds += dt;
    p.invuln = lifespan(p.invuln, dt); p.hurtFlash = lifespan(p.hurtFlash, dt);
    p.attackCd = lifespan(p.attackCd, dt); p.spellCd = lifespan(p.spellCd, dt);
    p.dashCd = lifespan(p.dashCd, dt); p.swing = lifespan(p.swing, dt);
    p.stealth = lifespan(p.stealth, dt); p.haste = lifespan(p.haste, dt);
    if (p.shieldTime > 0 && (p.shieldTime -= dt) <= 0) p.shield = 0;
    if (p.comboTimer > 0 && (p.comboTimer -= dt) <= 0) p.combo = 0;
    p.mp = Math.min(p.maxMp, p.mp + (3.2 + p.maxMp * .014) * dt);
    this.orient(m);
    const before = { x: p.x, y: p.y };
    const prevRegion = keyOf(regionAt(p));
    if (p.dashTimer > 0) {
      const leap = dashPower(p.role, p.skills.dash).distance * Math.min(dt, p.dashTimer) / LUNGE;
      p.dashTimer = lifespan(p.dashTimer, dt);
      p.x += p.dashX * leap; p.y += p.dashY * leap;
      if (p.role === "guerreiro" || p.role === "berserker" || p.role === "assassino") {
        for (const r of m.regions) for (const e of r.enemies.slice()) {
          if (e.hp <= 0 || m.dashHits.has(e.id) || distance(p, e) > 24 + e.radius) continue;
          m.dashHits.add(e.id);
          this.hit(m, e, Math.round(primary(p.role, p.skills.slash, p.heroLevel).damage * .8));
        }
      }
    } else {
      const speed = (CLASSES[p.role].speed + Math.min(37, (p.heroLevel - 1) * 1.45)) * (p.haste > 0 || p.stealth > 0 ? 1.34 : 1);
      p.x += m.input.move.x * speed * dt;
      p.y += m.input.move.y * speed * dt;
    }
    const travel = distance(before, p);
    p.walking = travel > .001;
    if (p.walking) {
      p.stride = (p.stride + 1 + (dot(before, p, p.facing) < 0 ? -1 : 1) * travel / 72) % 1;
      m.regions = this.activeRegions(p);
      const region = this.nearbyArea(p);
      if (prevRegion !== region.key) {
        p.deepest = Math.max(p.deepest, region.level);
        this.notify(p, `${BIOMES[region.biome].name} · Região ${region.level}`, 1.5);
      }
    }
    if (m.input.attack) this.attack(m);
    if (m.input.magic) this.cast(m, false);
    this.interact(m);
  }

  private advanceFoe(e: Enemy, area: Region, candidates: Member[], dt: number) {
    if (e.hp <= 0) {
      // A party clears a field faster than one hero. Reinforcements still cannot
      // materialize on top of a player or bypass the local guardian threshold.
      const pace = this.coop ? Math.min(7, 1 + (candidates.length - 1) * .4) : 1;
      if ((e.respawn -= dt * pace) <= 0) {
        if (candidates.some(m => distance(m.hero, e.home) < 130)) { e.respawn = 4; return; }
        e.x = e.home.x; e.y = e.home.y; e.hp = e.maxHp;
        e.stun = e.slow = e.hitFlash = e.attackCd = 0;
        e.shootCd = 1.2;
      }
      return;
    }
    e.hitFlash = lifespan(e.hitFlash, dt);
    e.attackCd = lifespan(e.attackCd, dt);
    e.slow = lifespan(e.slow, dt);
    if (e.stun > 0) { e.stun -= dt; return; }
    if (e.warning > 0 && (e.warning -= dt) <= 0) {
      this.effect(e, "pulse", "#ff7958", 82);
      for (const m of candidates) if (distance(e, m.hero) <= 82) this.hurt(m, Math.round(e.damage * 1.3), e);
    }
    let target: Member | undefined;
    let range = e.boss ? 715 : e.hp < e.maxHp ? 420 : 161 + Math.min(106, e.level * 7);
    for (const member of candidates) {
      const hero = member.hero;
      if (hero.stealth > 0 || hero.status !== "playing") continue;
      const d = distance(hero, e);
      if (d < range) { range = d; target = member; }
    }
    if (!target) return;
    const p = target.hero;
    const dir = unit(p.x - e.x, p.y - e.y);
    const approach = e.kind === "wraith" && range < 110 ? -.5 : range > e.radius + 9 ? 1 : 0;
    const step = (e.warning > 0 ? 0 : dt * e.speed * (e.slow > 0 ? .32 : 1)) * approach;
    const wobble = e.kind === "bat" ? Math.sin(this.time * 5 + e.phase) * .52 : 0;
    e.x += step * (dir.x - dir.y * wobble); e.y += step * (dir.y + dir.x * wobble);
    this.keepInRegion(e);
    if ((e.boss || e.kind === "wraith") && (e.shootCd -= dt) <= 0) {
      const count = e.boss ? BIOMES[area.biome].shots : 1;
      for (let i = 0; i < count; i++) {
        this.shoot(0, e, dir, tau / count * i, "curse", Math.round(e.damage * .8), e.boss ? 122 : 144, 415);
      }
      e.shootCd = e.boss ? 1.85 : 2.8;
    }
    if (e.attackCd <= 0) {
      if (e.boss && range < 74) { e.warning = .63; e.attackCd = 1.9; }
      else if (!e.boss && range < e.radius + 15) { this.hurt(target, e.damage, e); e.attackCd = .95; }
    }
  }

  private advanceShot(shot: Projectile, dt: number) {
    shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.life -= dt;
    if (!shot.owner) {
      for (const m of this.members.values()) {
        if (m.hero.status !== "playing" || m.hero.stealth > 0 || distance(shot, m.hero) > 12 + shot.radius) continue;
        this.hurt(m, shot.damage, shot); shot.life = 0; return;
      }
      return;
    }
    const m = this.members.get(shot.owner);
    if (!m || m.hero.status === "dead" || m.hero.status === "paused") { shot.life = 0; return; }
    for (const region of m.regions) for (const e of region.enemies) {
      if (e.hp <= 0 || shot.hits.includes(e.id) || distance(shot, e) > shot.radius + e.radius) continue;
      if (shot.kind === "fire") this.blast(m, e, 51, shot.damage, "#ffac57");
      else this.hit(m, e, shot.damage);
      if (shot.kind === "light") m.hero.hp = Math.min(m.hero.maxHp, m.hero.hp + 2);
      shot.hits.push(e.id);
      if (shot.hits.length > shot.pierce) { shot.life = 0; return; }
    }
  }

  step(dt: number) {
    this.time += dt;
    const active = new Map<Region, Member[]>();
    for (const m of this.members.values()) {
      this.advanceHero(m, dt);
      if (m.hero.status === "dead") continue;
      for (const r of m.regions) {
        r.lastSeen = this.time;
        if (m.hero.status !== "playing") continue;
        const users = active.get(r);
        if (users) users.push(m); else active.set(r, [m]);
      }
    }
    for (const [area, candidates] of active) {
      for (const e of area.enemies) this.advanceFoe(e, area, candidates, dt);
      if (area.cleared && this.coop && (area.resetTimer -= dt) <= 0) {
        area.progress = 0; area.cleared = false;
        area.drops = area.drops.filter(item => !item.used);
      }
    }
    for (const shot of this.shots) this.advanceShot(shot, dt);
    if (this.shots.length) this.shots = this.shots.filter(s => s.life > 0);
    if (this.time - this.lastPrune > 12) {
      this.lastPrune = this.time;
      for (const [key, region] of this.regions) if (this.time - region.lastSeen > 180) this.regions.delete(key);
    }
  }

  snapshot(id: number): Snapshot {
    const m = this.members.get(id)!;
    const p = m.hero;
    const r = this.nearbyArea(p);
    const { x, y, key, biome, level, goal, progress, cleared } = r;
    const area: Area = { x, y, key, biome, level, goal, progress, cleared, boss: r.boss };
    const close = (obj: Vec) => Math.abs(obj.x - p.x) < 407 && Math.abs(obj.y - p.y) < 291;
    const enemies: Enemy[] = [], items: Item[] = [];
    for (const region of m.regions) {
      for (const e of region.enemies) if (e.hp > 0 && close(e)) enemies.push(e);
      for (const d of region.drops) if (close(d) && (!d.used || d.kind === "chest")) items.push(d);
    }
    const allies: Avatar[] = [];
    for (const { hero: h } of this.members.values()) {
      if (h === p || h.status === "dead" || !close(h)) continue;
      allies.push({
        id: h.id, name: h.name, role: h.role, x: Math.round(h.x), y: Math.round(h.y), hp: Math.ceil(h.hp), maxHp: h.maxHp,
        stride: Math.round(h.stride * 100) / 100, facing: { x: Math.round(h.facing.x * 100) / 100, y: Math.round(h.facing.y * 100) / 100 },
        walking: h.walking, swing: h.swing, swingAngle: h.swingAngle, hurtFlash: h.hurtFlash, dashTimer: h.dashTimer,
        dashX: h.dashX, dashY: h.dashY, stealth: h.stealth, haste: h.haste, shield: h.shield,
      });
    }
    const nearby = Array.from(this.regions.values()).filter(a => Math.abs(a.x - r.x) <= 1 && Math.abs(a.y - r.y) <= 1)
      .map(a => ({ x: a.x, y: a.y, progress: a.progress, cleared: a.cleared, boss: !!a.boss }));
    const events = m.events;
    m.events = emptyEvents();
    return { player: p, seed: this.seed, area, enemies, items, shots: this.shots.filter(close), allies, players: this.members.size, events, nearby };
  }
}
