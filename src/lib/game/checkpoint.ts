import { validRanks } from "./skills";
import type { Role } from "./classes";
import type { Checkpoint } from "./realm";
import { newHero } from "./simulation";

export const freshSeed = () => 1 + Math.floor(Math.random() * 1_900_000_000);
const saveKey = (role: Role) => `eternia-solo-2-${role}`;

export function readCheckpoint(role: Role): Checkpoint | null {
  try {
    const stored = localStorage.getItem(saveKey(role));
    if (!stored && role === "guerreiro") {
      // Keep progression from the previous room-based release, but start on the continuous map.
      const prev = JSON.parse(localStorage.getItem("reinos-pixel-adventure-v1") ?? "null");
      const p = prev?.player;
      if (prev?.version === 1 && p?.hp > 0 && validRanks(p.skills, p.heroLevel)) {
        const hero = newHero(1, role, "Kuro");
        Object.assign(hero, { heroLevel: p.heroLevel, xpNext: p.xpNext, xp: p.xp, gold: p.gold, score: p.score,
          kills: p.kills, skills: p.skills, hp: p.hp + 40, maxHp: p.maxHp + 40, mp: p.mp, maxMp: p.maxMp,
          potions: p.potions, seconds: prev.seconds, raidDamage: prev.raidDamage });
        return { version: 2, seed: freshSeed(), player: hero, regions: [], counter: 0, time: 0 };
      }
    }
    if (!stored) return null;
    const save = JSON.parse(stored) as Checkpoint;
    const p = save.player;
    if (save.version !== 2 || p.role !== role || !(p.hp > 0) || !Number.isFinite(p.x) || !Number.isFinite(p.y)
      || !Number.isInteger(p.heroLevel) || !validRanks(p.skills, p.heroLevel) || !Array.isArray(save.regions)
      || !save.regions.every(r => Array.isArray(r.enemies) && Array.isArray(r.drops))) return null;
    return save;
  } catch { return null; }
}

export function writeCheckpoint(role: Role, data: Checkpoint | null) {
  try {
    if (data) localStorage.setItem(saveKey(role), JSON.stringify(data));
    else localStorage.removeItem(saveKey(role));
    if (role === "guerreiro") localStorage.removeItem("reinos-pixel-adventure-v1");
    return true;
  } catch { return false; }
}
