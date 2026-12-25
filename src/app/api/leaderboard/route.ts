import { db } from "@/db";
import { runs } from "@/db/schema";
import { count, desc, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

const columns = {
  role: runs.role, mode: runs.mode, bosses: runs.bosses,
  id: runs.id, heroName: runs.heroName, score: runs.score, level: runs.level,
  heroLevel: runs.heroLevel, skills: runs.skills, kills: runs.kills, seconds: runs.seconds,
  gold: runs.gold, createdAt: runs.createdAt, outcome: runs.outcome,
};

export async function GET() {
  try {
    const [top, recent, stats] = await Promise.all([
      db.select(columns).from(runs).orderBy(desc(runs.score), desc(runs.level), desc(runs.id)).limit(10),
      db.select(columns).from(runs).orderBy(desc(runs.createdAt), desc(runs.id)).limit(6),
      db
        .select({
          totalRuns: count(),
          totalKills: sql<number>`coalesce(sum(${runs.kills}), 0)::int`,
          totalGold: sql<number>`coalesce(sum(${runs.gold}), 0)::int`,
          bestScore: sql<number>`coalesce(max(${runs.score}), 0)::int`,
          deepestLevel: sql<number>`coalesce(max(${runs.level}), 0)::int`,
        }).from(runs),
    ]);
    return Response.json({ top, recent, stats: stats[0] }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("leaderboard error", error);
    return Response.json({ top: [], recent: [], stats: null }, { status: 503 });
  }
}
