export const SKILLS = ["slash", "fire", "dash", "vitality"] as const;
export type Skill = (typeof SKILLS)[number];
export type SkillRanks = Record<Skill, number>;
export const MAX_RANK = 5;
export const INITIAL_POINTS = 3;

export function firstRanks(): SkillRanks {
  return { slash: 1, fire: 1, dash: 1, vitality: 1 };
}

export function usedPoints(ranks: SkillRanks) {
  return SKILLS.reduce((total, key) => total + ranks[key] - 1, 0);
}

export function availablePoints(ranks: SkillRanks, heroLevel: number) {
  const earned = Math.min(SKILLS.length * (MAX_RANK - 1), INITIAL_POINTS + heroLevel - 1);
  return Math.max(0, earned - usedPoints(ranks));
}

export function validRanks(value: unknown, heroLevel: number): value is SkillRanks {
  if (!value || typeof value !== "object") return false;
  const ranks = value as SkillRanks;
  return SKILLS.every((key) => Number.isInteger(ranks[key]) && ranks[key] >= 1 && ranks[key] <= MAX_RANK)
    && usedPoints(ranks) <= INITIAL_POINTS + heroLevel - 1;
}
