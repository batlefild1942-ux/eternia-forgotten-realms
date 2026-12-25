import { idle, type Action, type Admission, type Connection, type Input } from "./realm";
import { readPacket, type SceneFrame as Snapshot } from "./wire";
import type { Setup } from "./realm";

// Avoid releasing a live seat during React’s development-only mount probe.
const leaving = new Map<string, number>();
const send = (payload: object, signal?: AbortSignal, keepalive = false) => fetch("/api/world", {
  method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), signal, keepalive,
});

export async function joinWorld(setup: Setup): Promise<Admission> {
  let response: Response;
  try { response = await send({ ...setup, type: "join" }, AbortSignal.timeout(12_000)); }
  catch { throw new Error("Não foi possível conectar ao mundo. Tente novamente ou jogue solo."); }
  const data = await response.json();
  if (!response.ok || !data.token) throw new Error(data.error ?? "Servidor indisponível.");
  return data;
}

export function leaveWorld(token: string) {
  void send({ token, type: "leave" }, undefined, true).catch(() => undefined);
}

/** Push state over a single long-lived event stream. When a proxy buffers streaming
 * responses we switch to bounded, serialized snapshots over the input endpoint. */
export class RealmLink {
  private token: string;
  private receive: (s: Snapshot) => void;
  private status: (value: Connection) => void;
  private channel = new AbortController();
  private poll = false;
  private stopped = false;
  private inFlight = false;
  private dirty = false;
  private lastFrame = performance.now();
  private lastSend = 0;
  private seq = 0;
  private timer: number;
  private input: Input = idle();
  private queue: Action[] = [];
  private nextName: string | undefined;
  private connection: Connection = "online";

  constructor(token: string, receive: (s: Snapshot) => void, status: (value: Connection) => void) {
    clearTimeout(leaving.get(token));
    leaving.delete(token);
    this.token = token;
    this.receive = receive;
    this.status = status;
    this.timer = window.setInterval(() => this.flush(), 36);
    void this.listen();
  }

  private change(value: Connection) {
    if (this.connection === value) return;
    this.connection = value;
    this.status(value);
  }

  private deliver(frame: Snapshot) {
    if (this.stopped) return;
    this.lastFrame = performance.now();
    this.change("online");
    this.receive(frame);
  }

  private async listen() {
    try {
      const response = await send({ type: "stream", token: this.token }, this.channel.signal);
      if (response.status === 410) { this.change("lost"); return; }
      const reader = response.body?.getReader();
      if (!response.ok || !reader) throw new Error("No stream");
      const decoder = new TextDecoder();
      let backlog = "";
      while (!this.stopped && !this.poll) {
        const { done, value } = await reader.read();
        if (done) break;
        backlog += decoder.decode(value, { stream: true });
        const records = backlog.split("\n\n");
        backlog = records.pop()!;
        for (const event of records) if (event.startsWith("data: ")) this.deliver(readPacket(JSON.parse(event.slice(6))));
      }
    } catch { /* The snapshot transport below supports non-streaming hosts. */ }
    if (!this.stopped) this.poll = true;
  }

  update(input: Input, commands: Action[] = [], name?: string) {
    this.input = input;
    this.dirty = true;
    if (this.queue.length < 12) this.queue.push(...commands);
    if (name) this.nextName = name;
    if (commands.length || name) this.flush(true);
  }

  private flush(urgent = false) {
    if (this.stopped || this.connection === "lost" || this.inFlight) return;
    const now = performance.now();
    if (now - this.lastFrame > 2100 && !this.poll) {
      this.poll = true;
      this.channel.abort();
    }
    if (now - this.lastFrame > 12_000) { this.change("lost"); return; }
    if (now - this.lastFrame > 2600) this.change("reconnecting");
    const gap = this.poll ? 110 : this.dirty ? 49 : 1700;
    if (!urgent && now - this.lastSend < gap) return;
    this.lastSend = now;
    const payload = {
      type: this.poll ? "sync" : "input", token: this.token, seq: ++this.seq,
      input: this.input, commands: this.queue.splice(0, 12), name: this.nextName,
    };
    this.nextName = undefined;
    this.inFlight = true;
    this.dirty = false;
    void send(payload, AbortSignal.timeout(2700)).then(async res => {
      if (this.stopped) return;
      if (res.status === 410) this.change("lost");
      else if (!res.ok) throw new Error("Sync failed");
      else if (payload.type === "sync") this.deliver(readPacket(await res.json()));
    }).catch(() => { this.dirty = true; }).finally(() => {
      this.inFlight = false;
      if (this.queue.length) this.flush(true);
    });
  }

  stop(immediate = true) {
    if (this.stopped) return;
    this.stopped = true;
    window.clearInterval(this.timer);
    this.channel.abort();
    if (immediate) leaveWorld(this.token);
    else leaving.set(this.token, window.setTimeout(() => {
      leaving.delete(this.token);
      leaveWorld(this.token);
    }, 0));
  }
}
