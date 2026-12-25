import { useEffect, useState } from "react";
import { Check, Link2, Navigation, Users } from "lucide-react";
import { CLASSES, MAX_PLAYERS, type Role } from "@/lib/game/classes";
import { BIOMES, distance, regionAt, regionInfo, type Hud, type Vec } from "@/lib/game/realm";

interface Companion extends Vec { id: number; name: string; role: Role; level: number; state: string }

export function Company({ party, token, hud }: { party: string; token: string; hud: Hud }) {
  const [friends, setFriends] = useState<Companion[]>([]);
  const [copied, setCopied] = useState(false);
  const [manualLink, setManualLink] = useState("");
  const [failed, setFailed] = useState(false);
  const [roster, setRoster] = useState(false);
  useEffect(() => {
    if (!roster) return;
    const abort = new AbortController();
    const refresh = async () => {
      try {
        const res = await fetch("/api/world", {
          method: "POST", headers: { "content-type": "application/json" }, signal: abort.signal,
          body: JSON.stringify({ type: "roster", token }),
        });
        if (!res.ok) throw new Error();
        const { allies }: { allies: Companion[] } = await res.json();
        if (abort.signal.aborted) return;
        setFailed(false);
        setFriends(allies);
      } catch { if (!abort.signal.aborted) setFailed(true); }
    };
    void refresh();
    const timer = window.setInterval(refresh, 2100);
    return () => { abort.abort(); window.clearInterval(timer); };
  }, [roster, token]);

  async function share() {
    const link = new URL(window.location.pathname, window.location.origin);
    link.searchParams.set("coop", party || "publico");
    try {
      await navigator.clipboard.writeText(link.toString());
      setCopied(true);
    } catch {
      setManualLink(link.toString());
    }
  }
  return <div className="company">
    <div className="company-bar">
      <b>{party ? `Grupo ${party}` : "Mundo público"}</b>
      <button onClick={() => setRoster(!roster)} aria-expanded={roster} title="Ver membros e direções"><Users size={15}/>{hud.players}/{MAX_PLAYERS}</button>
    </div>
    <div className="team-links"><button type="button" onClick={share}>{copied ? <Check size={15}/> : <Link2 size={15}/>}{copied ? "Convite copiado" : "Copiar convite"}</button>
      <button onClick={() => setRoster(!roster)}>{roster ? "Ocultar aliados" : "Localizar aliados"}</button>
    </div>
    {manualLink && <input aria-label="Link de convite" readOnly onFocus={e => e.target.select()} value={manualLink}/>}
    {roster && <div className="party-list">
      {failed ? <small>Não foi possível carregar a lista.</small> : !friends.length ? <small>Nenhum aliado no mundo agora.</small> : friends.map(ally => {
        const angle = Math.atan2(ally.y - hud.heroPosition.y, ally.x - hud.heroPosition.x) * 180 / Math.PI;
        const pos = regionAt(ally);
        const zone = regionInfo(pos.x, pos.y, hud.seed);
        return <div className="party-line" key={ally.id}>
          <span className="party-face" style={{ backgroundImage: `url('/eternia/${ally.role}-face.png')` }}/>
          <div><strong style={{ color: CLASSES[ally.role].color }}>{ally.name} · Nv. {ally.level}</strong>
            <small>{BIOMES[zone.biome].name}{ally.state === "paused" ? " · Em pausa" : ""}</small></div>
          <span>{Math.round(distance(ally,hud.heroPosition) / 10)} m</span>
          <Navigation style={{ transform: `rotate(${angle + 45}deg)` }} size={15}/>
        </div>;
      })}
    </div>}
  </div>;
}
