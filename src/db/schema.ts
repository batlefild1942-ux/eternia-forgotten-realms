import type { SkillRanks } from "@/lib/game/skills";
import {
  integer,
  jsonb,
  pgTable,
  serial,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

export const runs = pgTable("runs", {
  id: serial("id").primaryKey(),
  heroName: varchar("hero_name", { length: 24 }).notNull(),
  score: integer("score").notNull(),
  level: integer("level").notNull(),
  heroLevel: integer("hero_level").notNull(),
  skills: jsonb("skills").$type<SkillRanks>(),
  role: varchar("role", { length: 16 }).notNull().default("guerreiro"),
  mode: varchar("mode", { length: 8 }).notNull().default("solo"),
  bosses: integer("bosses").notNull().default(0),
  kills: integer("kills").notNull(),
  gold: integer("gold").notNull(),
  seconds: integer("seconds").notNull(),
  raidDamage: integer("raid_damage").notNull().default(0),
  outcome: varchar("outcome", { length: 16 }).notNull().default("fallen"),
  seed: integer("seed").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const raidState = pgTable("raid_state", {
  id: integer("id").primaryKey(),
  epoch: integer("epoch").notNull().default(1),
  hp: integer("hp").notNull(),
  maxHp: integer("max_hp").notNull(),
  totalDamage: integer("total_damage").notNull().default(0),
  defeats: integer("defeats").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const raidHits = pgTable("raid_hits", {
  id: serial("id").primaryKey(),
  heroName: varchar("hero_name", { length: 24 }).notNull(),
  damage: integer("damage").notNull(),
  epoch: integer("epoch").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Run = typeof runs.$inferSelect;
export type RaidState = typeof raidState.$inferSelect;
