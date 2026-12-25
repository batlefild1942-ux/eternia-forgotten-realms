import { randomInt, randomUUID } from "node:crypto";
import { MAX_PLAYERS, isRole } from "@/lib/game/classes";
import { packet } from "@/lib/game/wire";
import { RealmWorld } from "@/lib/game/simulation";
import { idle, limitMove, unit, type Action, type Input, type Vec } from "@/lib/game/realm";
import { sanitizeName } from "@/lib/raid";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Session = {
  token: string; id: number; lobby: string; world: RealmWorld;
  heartbeat: number; seq: number; lastStream: number;
  writer?: ReadableStreamDefaultController<Uint8Array>;
  autoPaused?: boolean;
};

const encoder = new TextEncoder();
const allowed = new Set<Action>(["attack", "magic", "interact", "pause", "resume", "potion", "dodge", "dash", "reset", "slash", "fire", "vitality"]);
const answer = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
const expired = () => answer({ error: "A sessão expirou. Entre novamente." }, 410);
function vector(raw: unknown, aim = false): Vec | null {
  if (!raw || typeof raw !== "object") return null;
  const { x, y } = raw as Vec;
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 2 || Math.abs(y) > 2) return null;
  if (!aim) return limitMove(x, y);
  return x || y ? unit(x, y) : null;
}

// One authoritative simulation per lobby. Only input intent crosses the trust boundary;
// hits, cooldowns, positions, boss objectives and support effects are calculated here.
class WorldService {
  readonly worlds = new Map<string, RealmWorld>();
  readonly seats = new Map<string, Session>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private last = 0;
  private serial = 0;

  join(lobby: string, name: string, role: unknown) {
    if (!isRole(role)) return answer({ error: "Classe inválida." }, 400);
    if (lobby && !/^[A-Z0-9]{3,12}$/.test(lobby)) return answer({ error: "Use de 3 a 12 letras ou números no código." }, 400);
    const world = this.worlds.get(lobby) ?? new RealmWorld(randomInt(1, 1_900_000_000), true);
    if (world.members.size >= MAX_PLAYERS || this.seats.size >= 400) return answer({ error: "Mundo cheio. Escolha outro código ou jogue solo." }, 409);
    this.worlds.set(lobby, world);
    const token = randomUUID();
    const id = ++this.serial;
    world.add(id, role, name);
    this.seats.set(token, { token, lobby, id, world, seq: -1, lastStream: 0, heartbeat: Date.now() });
    if (!this.timer) {
      this.last = performance.now();
      this.timer = setInterval(() => this.step(), 40);
      this.timer.unref();
    }
    return answer({ token, snapshot: world.snapshot(id) });
  }

  leave(session: Session) {
    this.seats.delete(session.token);
    session.world.remove(session.id);
    if (!session.world.members.size) this.worlds.delete(session.lobby);
    try { session.writer?.close(); } catch { /* Stream already cancelled by the client. */ }
    session.writer = undefined;
    if (!this.seats.size && this.timer) { clearInterval(this.timer); this.timer = undefined; }
  }

  connect(session: Session, signal: AbortSignal) {
    try { session.writer?.close(); } catch { /* Replacing a stale stream. */ }
    let sink: ReadableStreamDefaultController<Uint8Array>;
    const detach = () => { if (session.writer === sink) session.writer = undefined; };
    const stream = new ReadableStream<Uint8Array>({
      start: controller => {
        session.writer = sink = controller;
        session.lastStream = 0;
        controller.enqueue(encoder.encode(": eternia\n\n"));
        signal.addEventListener("abort", detach, { once: true });
      },
      cancel: detach,
    }, { highWaterMark: 2 });
    return new Response(stream, { headers: {
      "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no",
    } });
  }

  private step() {
    const now = performance.now(), wall = Date.now();
    const delta = Math.min(.12, (now - this.last) / 1000);
    this.last = now;
    const steps = Math.max(1, Math.ceil(delta / .045));
    for (const world of this.worlds.values()) for (let i = 0; i < steps; i++) world.step(delta / steps);
    for (const seat of this.seats.values()) {
      const elapsed = wall - seat.heartbeat;
      if (elapsed > 25_000) { this.leave(seat); continue; }
      if (elapsed > 5_000 && seat.world.members.get(seat.id)?.hero.status === "playing") {
        seat.autoPaused = true;
        seat.world.control(seat.id, idle(), ["pause"]);
      }
      const writer = seat.writer;
      if (!writer || now - seat.lastStream < (seat.world.members.size > 35 ? 151 : 77) || (writer.desiredSize ?? 0) < 1) continue;
      seat.lastStream = now;
      try {
        const snapshot = packet(seat.world.snapshot(seat.id));
        writer.enqueue(encoder.encode(`data: ${JSON.stringify(snapshot)}\n\n`));
      } catch { seat.writer = undefined; }
    }
  }
}

const scope = globalThis as typeof globalThis & { __eterniaWorlds?: WorldService };
const service = scope.__eterniaWorlds ??= new WorldService();

export function GET() {
  return answer({ players: service.seats.size, publicPlayers: service.worlds.get("")?.members.size ?? 0, capacity: MAX_PLAYERS });
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json")) return answer({ error: "JSON obrigatório" }, 415);
  if (Number(request.headers.get("content-length")) > 4096) return answer({ error: "Mensagem muito longa" }, 413);
  let payload: Record<string, unknown>;
  try { payload = await request.json(); } catch { return answer({ error: "Mensagem inválida" }, 400); }
  if (!payload || typeof payload !== "object") return answer({ error: "Mensagem inválida" }, 400);
  const { type, token } = payload;
  if (type === "join") {
    const party = String(payload.party ?? "").trim().toUpperCase();
    return service.join(party, sanitizeName(payload.heroName), payload.role);
  }
  const seat = typeof token === "string" && service.seats.get(token);
  if (!seat) return expired();
  seat.heartbeat = Date.now();
  if (type === "stream") return service.connect(seat, request.signal);
  if (type === "leave") { service.leave(seat); return answer({ ok: true }); }
  if (type === "roster") {
    const allies = Array.from(seat.world.members.values())
      .filter(({ hero }) => hero.id !== seat.id && hero.status !== "dead")
      .map(({ hero: h }) => ({ id: h.id, name: h.name, x: Math.round(h.x), y: Math.round(h.y), level: h.heroLevel, role: h.role, state: h.status }));
    return answer({ allies });
  }
  if (type !== "input" && type !== "sync") return answer({ error: "Ação desconhecida" }, 400);
  const { seq, input, commands, name } = payload;
  if (typeof seq === "number" && Number.isSafeInteger(seq) && seq > seat.seq && input && typeof input === "object") {
    const v = input as Input;
    const actions: Action[] = Array.isArray(commands) ? commands.filter(k => allowed.has(k)).slice(0, 12) : [];
    if (seat.autoPaused && !actions.includes("pause")) actions.unshift("resume");
    seat.autoPaused = false;
    seat.seq = seq;
    if (typeof name === "string" && name) seat.world.members.get(seat.id)!.hero.name = sanitizeName(name);
    seat.world.control(seat.id, {
      move: vector(v.move) ?? { x: 0, y: 0 }, aim: vector(v.aim, true), attack: v.attack === true, magic: v.magic === true,
    }, actions);
  }
  return type === "sync" ? answer(packet(seat.world.snapshot(seat.id))) : new Response(null, { status: 204 });
}
