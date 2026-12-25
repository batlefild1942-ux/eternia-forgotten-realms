import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Check, ChevronRight, CircleHelp, Keyboard, Mouse, Pencil, Plus, RotateCcw } from "lucide-react";
import { MAX_RANK, SKILLS, usedPoints, type Skill } from "@/lib/game/skills";
import { CLASSES, ROLES, dashPower, effectsText, primary, skillInfo, special, type Role } from "@/lib/game/classes";
import type { Expedition } from "@/lib/game/expedition";
import { BIOMES, REGION_W, REGION_H, regionInfo, type Hud, type Vec } from "@/lib/game/realm";

export type Panel = "pause" | "result" | "ranking" | "raid" | "controls" | "settings" | "profile" | "map" | "reset" | "skills" | Skill;
export type Open = (panel: Panel) => void;
export type GameRef = { current: Expedition | null };

const numbers = new Intl.NumberFormat("pt-BR");
export const num = (value: number) => numbers.format(Math.round(value));
export const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
export const styleColor = (color: string) => ({ "--tone": color } as CSSProperties);

export function Relic({ id, className = "" }: { id: number; className?: string }) {
  return <span className={`relic ${className}`} aria-hidden="true" style={{ backgroundPosition: `${(id % 3) * 50}% ${Math.floor(id / 3) * 50}%` }} />;
}

export function PixelIcon({ kind }: { kind: "hp" | "mp" | "skull" | "star" | "mouse" | "tree" }) {
  return <svg aria-hidden="true" className={`pixel-icon ${kind}`} viewBox="0 0 16 16" shapeRendering="crispEdges" fill="currentColor">
    {kind === "hp" && <>
      <path fill="#bc264b" d="M2 3h5v1h2V3h5v2h2v5h-2v1h-1v1h-2v2H9v1H7v-1H5v-2H3v-1H2v-1H0V5h2z"/>
      <path fill="#ff536b" d="M2 2h4v1h1v1h2V3h1V2h4v2h1v4h-2v2h-2v1H9v2H7v-2H5v-1H3V8H1V4h1z"/>
      <path fill="#ffacb4" d="M3 3h3v1H4v2H2V4h1z"/>
    </>}
    {kind === "mp" && <>
      <path fill="#3874ef" d="M7 0h2v2h1v2h2v2h1v2h1v5h-2v2H4v-2H2V8h1V6h1V4h2V2h1z"/>
      <path fill="#5ab4ff" d="M7 1h1v2h1v2h1v2h1v5H9v1H5v-1H3V9h1V7h1V5h1V3h1z"/>
      <path fill="#b7ecff" d="M6 6h1v2H6v3H4V8h1V7h1z"/>
    </>}
    {kind === "skull" && <>
      <path fill="#aaa4bf" d="M4 2h8v1h2v2h1v6h-2v1h-1v3H4v-3H3v-1H1V5h1V3h2z"/>
      <path fill="#eee9f6" d="M5 1h6v1h2v2h1v6h-2v1h-1v3H5v-3H3v-1H2V4h1V2h2z"/>
      <path fill="#312c42" d="M3 6h4v4H4V9H3zm6 0h4v3h-1v1H9zM6 12h1v3H6zm3 0h1v3H9zm-2-2h2v1H7z"/>
    </>}
    {kind === "star" && <>
      <path fill="#e9942c" d="M7 1h2v2h1v2h1v1h5v2h-1v1h-2v1h-1v2h1v3h-2v-1H9v-1H7v1H5v1H3v-3h1v-2H3V9H1V8H0V6h5V5h1V3h1z"/>
      <path fill="#ffdc6b" d="M7 1h2v2h1v3h5v1h-2v2h-2v3h1v1h-2v-1H8v-1H7v1H5v1H4v-1h1V9H3V7H1V6h5V3h1z"/>
    </>}
    {kind === "tree" && <>
      <path fill="#422d40" d="M6 10h4v6H6z"/><path fill="#d29c56" d="M7 11h2v4H7z"/>
      <path fill="#188484" d="M7 0h2v2h1v1h1v2h1v1h-2v1h2v1h1v1h-2v1h2v1h1v2H2v-2h1v-1h2V9H3V8h1V7h2V6H4V5h1V3h1V2h1z"/>
      <path fill="#4cdf93" d="M7 1h2v2h1v1H8v1H5V4h1V3h1zM6 6h4v1H8v1H4V7h2zm-1 4h5v1H7v1H3v-1h2z"/>
      <path fill="#beffa5" d="M7 1h1v2H7zM5 7h2v1H5zm0 3h2v1H5z"/>
    </>}
    {kind === "mouse" && <path fillRule="evenodd" d="M5 0h6v1h2v2h1v10h-1v2h-2v1H5v-1H3v-2H2V3h1V1h2zm4 2v4h3V3h-1V2zM4 8v5h1v1h6v-1h1V8z"/>}
  </svg>;
}

export function Meter({ type, value, max }: { type: "hp" | "mp" | "xp"; value: number; max: number }) {
  return <div className={`meter ${type}`}>
    {type === "xp" ? <b>XP</b> : <PixelIcon kind={type} />}
    <div className="meter-track" role="meter" aria-label={({ hp: "Vida", mp: "Mana", xp: "Experiência" })[type]} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div style={{ width: `${Math.min(100, value / max * 100)}%` }} />
    </div>
    <div className="meter-count">{value} <span>/ {max}</span></div>
  </div>;
}

export function Character({ hud, hero, portrait, open }: { hud: Hud; hero: string; portrait: string; open: Open }) {
  return <section className="character ui-panel" aria-label="Ficha do herói">
    <div className="hero-info">
      <button type="button" className="portrait" onClick={() => open("profile")} aria-label="Editar personagem">
        <span className="portrait-image" style={{ backgroundImage: `url('${portrait}')` }} />
      </button>
      <div className="identity">
        <div className="name-row">
          <button className="name-button" type="button" onClick={() => open("profile")} title="Editar nome e personagem">
            <strong>{hero}</strong><Pencil size={14} strokeWidth={2.1}/>
          </button>
          <span className="level-badge">Nv. {hud.heroLevel}</span>
        </div>
        <Meter type="xp" value={hud.xp} max={hud.xpNext}/>
      </div>
    </div>
    <div className="class-tag"><span style={{color:CLASSES[hud.role].color}}>{CLASSES[hud.role].title}</span><i/><span>{hud.bosses === 1 ? "1 guardião" : `${hud.bosses} guardiões`}</span></div>
    <div className="resources">
      <Meter type="hp" value={hud.hp} max={hud.maxHp} />
      <Meter type="mp" value={hud.mp} max={hud.maxMp} />
    </div>
    <div className="counters">
      <div><strong><Relic id={8} />{num(hud.score)}</strong><span>Pontuação</span></div>
      <div><strong><Relic id={5} />{num(hud.gold)}</strong><span>Ouro</span></div>
      <div><strong><PixelIcon kind="skull"/>{num(hud.kills)}</strong><span>Abates</span></div>
    </div>
  </section>;
}

export function Power({ role, skill }: { role: Role; skill: Skill }) {
  if (skill === "vitality") return <Relic id={3}/>;
  return <span aria-hidden="true" className="power-pic" style={{ backgroundPosition: `${ROLES.indexOf(role) * 20}% ${SKILLS.indexOf(skill) * 50}%` }}/>;
}
export function SkillIcon({ skill, role }: { skill: Skill; role: Role }) {
  return <span className="skill-icon" style={styleColor(skillInfo(role, skill).color)}><Power role={role} skill={skill}/></span>;
}

export function Points({ value }: { value: number }) {
  return <span className="points" key={value} aria-live="polite" title="Pontos de habilidade disponíveis"><Relic id={6}/>{value} {value === 1 ? "ponto" : "pontos"}</span>;
}
export function Skills({ hud, open, game }: { hud: Hud; open: Open; game: GameRef }) {
  const spent = usedPoints(hud.skills);
  return <section className="skills ui-panel" aria-label="Habilidades">
    <div className="skills-title">
      <h2><Relic id={7} />Habilidades</h2><Points value={hud.points} />
    </div>
    <div className="skill-list">
      {SKILLS.map(id => {
        const info = skillInfo(hud.role, id);
        const rank = hud.skills[id];
        const max = rank === MAX_RANK;
        const next = effectsText(hud.role, id, Math.min(rank + 1, MAX_RANK), hud.heroLevel, hud.maxHp, hud.skills.vitality);
        return <div className="skill-row" style={styleColor(info.color)} key={id}>
          <button type="button" className="skill-description" aria-label={`Ver ${info.name}, nível ${rank}`} onClick={() => open(id)}>
            <SkillIcon role={hud.role} skill={id}/>
            <span className="skill-text">
              <strong>{info.name}</strong>
              <span className="rank-line"><span>Nv. {rank}</span><span className="rank-dashes" key={rank}>
                {Array.from({ length: MAX_RANK }, (_, i) => <i key={i} className={i < rank ? "filled" : ""}/>)}
              </span></span>
            </span>
          </button>
          <button className={`level-button${max ? " max" : ""}`} type="button" disabled={max || !hud.points || hud.status === "dead"}
            onClick={() => game.current?.upgradeSkill(id)} aria-label={max ? `${info.name} no nível máximo` : `Melhorar ${info.name}`}
            title={max ? "Nível máximo" : hud.points ? `${info.name} · Nv. ${rank + 1}: ${next}` : "Suba de nível para ganhar pontos"}>
            {max ? <Check size={19} strokeWidth={3}/> : <Plus size={21} strokeWidth={2.7}/>}
          </button>
        </div>;
      })}
    </div>
    <div className="skills-footer">
      <span><Relic id={6} />{spent >= SKILLS.length * (MAX_RANK - 1) ? "Nível máximo" : "+1 ponto por nível"}</span>
      {spent ? <button type="button" onClick={() => open("reset")}><RotateCcw size={13}/>Redistribuir</button>
        : <button className="more-help" onClick={() => open("skills")} type="button" aria-label="Como melhorar as habilidades" title="Como melhorar as habilidades"><CircleHelp size={16}/></button>}
    </div>
  </section>;
}

export function WorldMap({ hud, big = false }: { hud: Hud; big?: boolean }) {
  const r = hud.area;
  if (!big) {
    const px = (x: number) => (x - hud.heroPosition.x) / 8.5;
    const py = (y: number) => (y - hud.heroPosition.y) / 8.5;
    const marks = { player: "#58e6fa", enemy: "#ff6c7e", chest: "#ffe07b", boss: "#ff9442" };
    return <svg className="dungeon" viewBox="-50 -35 100 70" aria-label="Radar da região">
      <defs><pattern id="survey" patternUnits="userSpaceOnUse" x={px(0) % 16} y={py(0) % 16} width="16" height="16"><path d="M0 16V0H16" fill="none" stroke="#7998c046"/></pattern></defs>
      <rect x={-50} y={-35} width={100} height={70} fill="url(#survey)"/>
      <rect x={px((r.x - .5)*REGION_W)} y={py((r.y - .5)*REGION_H)} width={REGION_W/8.5} height={REGION_H/8.5} stroke="#e8c47c" strokeDasharray="3 3" fill={BIOMES[r.biome].color+"17"}/>
      {hud.markers.map((marker,i) => <circle key={i} cx={px(marker.x)} cy={py(marker.y)} r={marker.type === "boss" ? 4.2 : 2.35} fill={marks[marker.type]} stroke="#0b1129" strokeWidth={.7}/>)}
      <path d="M0-5 4 0 0 5-4 0Z" fill="white" stroke="#4c46a7"/>
    </svg>;
  }
  return <div className="region-grid" aria-label="Territórios próximos">
    {Array.from({length:9}, (_,i) => {
      const x = r.x + (i % 3) - 1, y = r.y + Math.floor(i / 3) - 1;
      const cell = regionInfo(x,y,hud.seed);
      const discovered = hud.nearby.find(a => a.x === x && a.y === y);
      const bg = BIOMES[cell.biome];
      const left = (hud.heroPosition.x / REGION_W - r.x + .5)*100;
      const top = (hud.heroPosition.y / REGION_H - r.y + .5)*100;
      return <div key={cell.key} className={i === 4 ? "here" : ""} style={{backgroundColor:bg.ground, backgroundImage:`linear-gradient(${bg.ground}66,${bg.ground}bb),url('/eternia/floor${cell.biome}.webp')`}}>
        <b>{bg.name}</b><span>Região {cell.level}</span>
        {discovered?.cleared ? <Check size={15}/> : discovered?.boss ? <strong>Guardião</strong> : <small>{discovered?.progress ?? 0}/{cell.goal}</small>}
        {i === 4 && <i className="you-marker" style={{left:`${Math.max(6,Math.min(left,94))}%`,top:`${Math.max(37,Math.min(top,72))}%`}}/>}
      </div>;
    })}
  </div>;
}

export function ControlGuide({ open, mouse }: { open: Open; mouse: boolean }) {
  return <div className="guide ui-panel" aria-label="Comandos rápidos">
    <div className="guide-keys">
      <span><Mouse size={19} strokeWidth={1.9}/> {mouse ? "Mirar" : "Atacar"}</span>
      <span><kbd>W</kbd>{mouse ? "Avançar" : "Cima"}</span>
      <span><kbd>S</kbd>{mouse ? "Recuar" : "Baixo"}</span>
      <span><kbd>A</kbd><kbd>D</kbd>Lateral</span>
      <span className="use-key"><kbd>E</kbd>Interagir</span>
    </div>
    <button className="guide-button" type="button" onClick={() => open("controls")}><Keyboard size={19} />Controles <ChevronRight size={14}/></button>
  </div>;
}

function Joystick({ game }: { game: GameRef }) {
  const active = useRef<number | null>(null);
  const [knob, setKnob] = useState<Vec>({ x: 0, y: 0 });
  function update(e: PointerEvent<HTMLDivElement>) {
    if (active.current !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const r = rect.width / 2;
    let x = (e.clientX - rect.left - r) / (r * .69);
    let y = (e.clientY - rect.top - r) / (r * .69);
    const n = Math.max(1, Math.hypot(x, y));
    x /= n;
    y /= n;
    setKnob({ x: x * r * .55, y: y * r * .55 });
    game.current?.setTouchAxis(x, y);
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (active.current !== e.pointerId) return;
    active.current = null;
    setKnob({ x: 0, y: 0 });
    game.current?.setTouchAxis(0, 0);
  }
  return <div className="joystick" aria-label="Direcional de movimento" onPointerDown={e => {
    e.preventDefault();
    active.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    update(e);
  }} onPointerMove={update} onLostPointerCapture={release} onPointerUp={release} onPointerCancel={release}>
    <span style={{ transform: `translate(${knob.x}px,${knob.y}px)` }}/>
  </div>;
}

const ACTIONS = [
  { id: "attack", skill: "slash", key: "" },
  { id: "magic", skill: "fire", key: "F" },
  { id: "dash", skill: "dash", key: "Shift" },
  { id: "potion", skill: "vitality", key: "Q" },
] as const;

export function ActionBar({ game, hud }: { game: GameRef; hud: Hud }) {
  const primaryHit = primary(hud.role,hud.skills.slash,hud.heroLevel);
  const spell = special(hud.role,hud.skills.fire,hud.heroLevel);
  return <div className="action-zone">
    <Joystick game={game}/>
    <div className="hotbar" aria-label="Ações">
      {ACTIONS.map(({ id, skill, key }) => {
        const info = skillInfo(hud.role,skill);
        const potion = id === "potion";
        const tone = potion ? "#fe607b" : info.color;
        const label = potion ? "Usar poção" : info.name;
        const hotkey = potion ? "Q" : info.key;
        const cd = id === "attack" ? hud.attackCd : id === "magic" ? hud.spellCd : id === "dash" ? hud.dashCd : 0;
        const pct = cd / (id === "dash" ? dashPower(hud.role,hud.skills.dash).cooldown : id === "attack" ? primaryHit.cooldown : spell.cooldown);
        const unavailable = (potion && !hud.potions) || (id === "magic" && hud.mp < spell.cost);
        function handle(down: boolean, pointer: number) {
          if (id === "attack" || id === "magic") game.current?.holdAction(id, down, `slot-${pointer}`);
          else if (down) game.current?.trigger(id);
        }
        const stop = (e: PointerEvent<HTMLButtonElement>) => handle(false, e.pointerId);
        return <button type="button" key={id} aria-label={label} title={`${label} (${hotkey})`} style={styleColor(tone)} className={`action ${id}${unavailable ? " dimmed" : ""}`}
          onContextMenu={e => e.preventDefault()}
          onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); handle(true, e.pointerId); }}
          onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
          onClick={e => { if (!e.detail) { handle(true, 0); handle(false, 0); } }}>
          {potion ? <Relic id={4}/> : <Power role={hud.role} skill={skill}/>}
          {cd > 0 && <span className="cooldown" style={{ height: `${pct * 100}%` }}/>}
          {(id === "dash" || id === "magic") && cd > 0 && <span className="countdown">{cd.toFixed(1)}</span>}
          {id === "potion" && <b className="quantity">{hud.potions}</b>}
          <kbd>{key || <PixelIcon kind="mouse"/>}</kbd>
        </button>;
      })}
    </div>
  </div>;
}
