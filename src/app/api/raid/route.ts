import { db } from "@/db";
import { raidHits, raidState } from "@/db/schema";
import { clampInt, RAID_BASE_HP, RAID_ID, raidMaxHp, sanitizeName } from "@/lib/raid";
import { desc, eq, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

async function ensureRaid() {
  await db
    .insert(raidState)
    .values({ id: RAID_ID, hp: RAID_BASE_HP, maxHp: RAID_BASE_HP })
    .onConflictDoNothing();
}

async function raidPayload() {
  await ensureRaid();

  const [state] = await db.select().from(raidState).where(eq(raidState.id, RAID_ID)).limit(1);
  const [hitStats] = await db
    .select({
      hits: sql<number>`count(*)::int`,
      contributors: sql<number>`count(distinct ${raidHits.heroName})::int`,
    })
    .from(raidHits);
  const contributors = await db
    .select({
      heroName: raidHits.heroName,
      damage: sql<number>`sum(${raidHits.damage})::int`,
    })
    .from(raidHits)
    .groupBy(raidHits.heroName)
    .orderBy(desc(sql`sum(${raidHits.damage})`))
    .limit(5);

  return {
    state: state ?? null,
    contributors,
    hits: hitStats?.hits ?? 0,
    contributorCount: hitStats?.contributors ?? 0,
  };
}

export async function GET() {
  try {
    return Response.json(await raidPayload(), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("raid get error", error);
    return Response.json({ state: null, contributors: [], hits: 0, contributorCount: 0 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const amount = clampInt(body.amount, 0, 5000);
    const heroName = sanitizeName(body.heroName);

    if (amount <= 0) {
      return Response.json(await raidPayload());
    }

    let hitEpoch = 1;
    await db.transaction(async (tx) => {
      await tx
        .insert(raidState)
        .values({ id: RAID_ID, hp: RAID_BASE_HP, maxHp: RAID_BASE_HP })
        .onConflictDoNothing();

      const [row] = await tx
        .select()
        .from(raidState)
        .where(eq(raidState.id, RAID_ID))
        .for("update");
      if (!row) return;

      const applied = Math.min(amount, row.hp);
      hitEpoch = row.epoch;
      let hp = row.hp - applied;
      let epoch = row.epoch;
      let maxHp = row.maxHp;
      let defeats = row.defeats;

      if (hp <= 0) {
        epoch += 1;
        defeats += 1;
        maxHp = raidMaxHp(epoch);
        hp = maxHp;
      }

      await tx
        .update(raidState)
        .set({
          hp,
          maxHp,
          epoch,
          defeats,
          totalDamage: row.totalDamage + applied,
          updatedAt: new Date(),
        })
        .where(eq(raidState.id, RAID_ID));
      await tx.insert(raidHits).values({ heroName, damage: applied, epoch: hitEpoch });
    });
    return Response.json(await raidPayload());
  } catch (error) {
    console.error("raid post error", error);
    return Response.json({ error: "O selo não recebeu o golpe." }, { status: 500 });
  }
}
