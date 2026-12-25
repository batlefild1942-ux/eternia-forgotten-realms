import { useCallback, useEffect, useRef, useState } from "react";
import type { Result } from "@/lib/game/realm";
import type { SkillRanks } from "@/lib/game/skills";

export type Entry = Omit<Result, "raidDamage" | "seed" | "skills"> & {
  id: number; createdAt: string; skills: SkillRanks | null;
};
export interface Board {
  top: Entry[];
  recent: Entry[];
  stats: { totalRuns: number; totalKills: number; totalGold: number; bestScore: number; deepestLevel: number };
}
export interface Raid {
  state: { epoch: number; hp: number; maxHp: number; totalDamage: number; defeats: number };
  contributors: { heroName: string; damage: number }[];
  hits: number;
  contributorCount: number;
}
export type SaveStatus = "saving" | "saved" | "error";

export function useOnline() {
  const [board, setBoard] = useState<Board | null>(null);
  const [raid, setRaid] = useState<Raid | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saving");
  const pending = useRef(new Map<string, number>());
  const posting = useRef(false);

  const updateBoard = useCallback(async () => {
    try {
      const response = await fetch("/api/leaderboard", { cache: "no-store" });
      const data: Board = await response.json();
      if (!response.ok || !data.stats) throw new Error();
      setOnline(true);
      setBoard(data);
    } catch { setOnline(false); }
  }, []);

  const updateRaid = useCallback(async () => {
    if (posting.current) return;
    try {
      const response = await fetch("/api/raid", { cache: "no-store" });
      const data: Raid = await response.json();
      if (!response.ok || !data.state) throw new Error();
      if (!posting.current) setRaid(prev => !prev || data.state.totalDamage >= prev.state.totalDamage ? data : prev);
    } catch { setOnline(false); }
  }, []);

  const flush = useCallback(async () => {
    if (posting.current) return;
    posting.current = true;
    try {
      for (const [heroName, value] of pending.current) {
        const amount = Math.min(5000, value);
        const response = await fetch("/api/raid", {
          method: "POST", keepalive: true, headers: { "content-type": "application/json" },
          body: JSON.stringify({ heroName, amount }),
        });
        if (!response.ok) throw new Error();
        const left = (pending.current.get(heroName) ?? 0) - amount;
        if (left > 0) pending.current.set(heroName, left);
        else pending.current.delete(heroName);
        setRaid(await response.json());
        setOnline(true);
      }
    } catch { setOnline(false); }
    finally { posting.current = false; }
  }, []);

  const contribute = useCallback((heroName: string, amount: number) => {
    pending.current.set(heroName, (pending.current.get(heroName) ?? 0) + amount);
    void flush();
  }, [flush]);

  const submit = useCallback(async (result: Result) => {
    setSaveStatus("saving");
    void flush();
    try {
      const response = await fetch("/api/runs", {
        method: "POST", keepalive: true, headers: { "content-type": "application/json" },
        body: JSON.stringify(result),
      });
      if (!response.ok) throw new Error();
      setSaveStatus("saved");
      void updateBoard();
    } catch { setSaveStatus("error"); }
  }, [flush, updateBoard]);

  useEffect(() => {
    const refresh = () => { void updateBoard(); void updateRaid(); void flush(); };
    refresh();
    const boardTimer = window.setInterval(updateBoard, 14000);
    const raidTimer = window.setInterval(updateRaid, 9000);
    const damageTimer = window.setInterval(flush, 5000);
    window.addEventListener("online", refresh);
    window.addEventListener("pagehide", flush);
    return () => {
      window.clearInterval(boardTimer);
      window.clearInterval(raidTimer);
      window.clearInterval(damageTimer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("pagehide", flush);
    };
  }, [flush, updateBoard, updateRaid]);

  return { online, board, raid, saveStatus, contribute, submit, updateBoard, updateRaid };
}
