import { isRole } from "@/lib/game/classes";
import { db } from "@/db";
import { runs } from "@/db/schema";
import { clampInt, sanitizeName } from "@/lib/raid";
import { firstRanks, validRanks } from "@/lib/game/skills";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const heroLevel = clampInt(body.heroLevel, 1, 1000, 1);
    const ranks = body.skills ?? firstRanks();
    if (!validRanks(ranks, heroLevel)) {
      return Response.json({ ok: false, error: "Pontos de habilidade inválidos." }, { status: 400 });
    }
    const { slash, fire, dash, vitality } = ranks;
    const [created] = await db
      .insert(runs)
      .values({
        heroName: sanitizeName(body.heroName),
        score: clampInt(body.score, 0, 100_000_000),
        level: clampInt(body.level, 1, 1000, 1),
        heroLevel,
        skills: { slash, fire, dash, vitality },
        role: isRole(body.role) ? body.role : "guerreiro",
        mode: body.mode === "coop" ? "coop" : "solo",
        bosses: clampInt(body.bosses, 0, 100000),
        kills: clampInt(body.kills, 0, 1_000_000),
        gold: clampInt(body.gold, 0, 10_000_000),
        seconds: clampInt(body.seconds, 0, 1_000_000),
        raidDamage: clampInt(body.raidDamage, 0, 10_000_000),
        outcome: body.outcome === "retired" ? "retired" : "fallen",
        seed: clampInt(body.seed, 0, 2_000_000_000),
      })
      .returning({ id: runs.id, score: runs.score, heroName: runs.heroName });
    return Response.json({ ok: true, run: created }, { status: 201 });
  } catch (error) {
    console.error("save run error", error);
    return Response.json({ ok: false, error: "Não foi possível guardar a aventura." }, { status: 500 });
  }
}
