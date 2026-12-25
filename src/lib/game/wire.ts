import type { Avatar, Enemy, Item, Projectile, Snapshot } from "./realm";

// The scalar player and objective are sent once. High-count collections use positional
// records with screen-pixel precision, leaving home positions, AI and hit history private.
const q = Math.round;
function actor(a: Avatar) {
  return [a.id, a.name, a.role, q(a.x), q(a.y), q(a.facing.x * 100), q(a.facing.y * 100), +a.walking,
    q(a.stride * 100), q(a.hp), a.maxHp, +(a.stealth > 0), a.shield, +(a.haste > 0), +(a.dashTimer > 0),
    q(a.dashX * 100), q(a.dashY * 100), +(a.hurtFlash > 0), q(a.swing * 100), q(a.swingAngle * 100)] as const;
}
function mob(e: Enemy) {
  return [e.id, e.kind, e.biome, q(e.x), q(e.y), e.radius, e.hp, e.maxHp, +e.boss, q(e.phase * 10),
    +(e.hitFlash > 0), +(e.stun > 0), +(e.slow > 0), q(e.warning * 100)] as const;
}
function shot(s: Projectile) {
  return [s.id, s.kind, q(s.x), q(s.y), q(s.vx), q(s.vy), s.radius] as const;
}
function drop(d: Item) { return [d.kind, q(d.x), q(d.y), q(d.phase * 10), +d.used] as const; }

export function packet(s: Snapshot) {
  return {
    player: s.player, seed: s.seed, area: s.area, players: s.players, events: s.events, nearby: s.nearby,
    allies: s.allies.map(actor), enemies: s.enemies.map(mob), shots: s.shots.map(shot), items: s.items.map(drop),
  };
}
export type Packet = ReturnType<typeof packet>;
export type DisplayEnemy = Pick<Enemy, "id" | "kind" | "biome" | "x" | "y" | "radius" | "hp" | "maxHp" | "boss" | "phase" | "hitFlash" | "stun" | "slow" | "warning">;
export type DisplayShot = Pick<Projectile, "id" | "kind" | "x" | "y" | "vx" | "vy" | "radius">;
export type SceneFrame = Omit<Snapshot, "enemies" | "shots"> & { enemies: DisplayEnemy[]; shots: DisplayShot[] };

export function readPacket(s: Packet): SceneFrame {
  return {
    ...s,
    allies: s.allies.map(([id, name, role, x, y, fx, fy, walk, stride, hp, maxHp, stealth, shield, haste, dashTimer, dx, dy, hurtFlash, swing, swingAngle]) => ({
      id, name, role, x, y, facing: { x: fx / 100, y: fy / 100 }, walking: !!walk, stride: stride / 100, hp, maxHp, stealth,
      shield, haste, dashTimer, dashX: dx / 100, dashY: dy / 100, hurtFlash, swing: swing / 100, swingAngle: swingAngle / 100,
    })),
    enemies: s.enemies.map(([id, kind, biome, x, y, radius, hp, maxHp, boss, phase, hitFlash, stun, slow, warning]) => ({
      id, kind, biome, x, y, radius, hp, maxHp, boss: !!boss, phase: phase / 10, hitFlash, stun, slow, warning: warning / 100,
    })),
    shots: s.shots.map(([id, kind, x, y, vx, vy, radius]) => ({ id, kind, x, y, vx, vy, radius })),
    items: s.items.map(([kind, x, y, phase, used]) => ({ kind, x, y, phase: phase / 10, used: !!used })),
  };
}
