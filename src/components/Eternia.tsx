"use client";

import {
  useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode,
} from "react";
import {
  ArrowLeft, Check, ChevronRight, Crown, FastForward, Keyboard, LockKeyhole, Maximize, Minimize,
  MousePointer2, Settings, Trophy, UserRound, Users, Volume2, VolumeX, X,
} from "lucide-react";
import { LivingVista, Wordmark } from "./LivingVista";
import { PreferencesPanel, type Preferences } from "./ControlMode";
import { Power } from "./GamePieces";
import { SKILLS } from "@/lib/game/skills";
import { Ranking } from "./GameDialogs";
import { useOnline } from "./useOnline";
import GameClient from "./GameClient";
import { GameAudio } from "@/lib/game/sound";
import { CLASSES, ROLES, MAX_PLAYERS, isRole, effectsText, skillInfo, type Role, type Mode } from "@/lib/game/classes";
import { readCheckpoint, writeCheckpoint } from "@/lib/game/checkpoint";
import { joinWorld } from "@/lib/game/network";
import type { Admission, Setup } from "@/lib/game/realm";
import { sanitizeName } from "@/lib/raid";

const DEFAULT = { audio: true, effects: true, mouse: true };
export const HERO_KEY = "reinos-pixel-hero";
export const PREFS_KEY = "reinos-pixel-preferences";
const ROLE_KEY = "eternia-last-role";
const SCENES = [
  "Há mil anos, a Estrela de Eternia caiu sobre os reinos do céu.",
  "Hoje, sua luz voltou a brilhar. E os antigos guardiões despertaram.",
  "Do alto do vale, você ouve o chamado da estrela.",
];
const CARDS = ["magma", "garden", "astral", "garden", "crypt", "magma"];

type Screen = "title" | "intro" | "classes";
type Menu = "settings" | "ranking" | "restart" | "powers";
export type Session = Setup & { admission?: Admission };
export interface PlayProps {
  session: Session;
  services: ReturnType<typeof useOnline>;
  sound: GameAudio;
  prefs: Preferences;
  configure: (key: keyof Preferences) => void;
  expanded: boolean;
  fullscreen: () => void;
  quit: (hero: string) => void;
}

function PortalDialog({ children, close }: { children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return <dialog ref={ref} className="game-dialog portal-dialog" aria-labelledby="dialog-title" onClick={e => { if (e.target === ref.current) close(); }} onCancel={e => { e.preventDefault(); close(); }}>
    <div className="dialog-inner">
      <button className="round-tool dismiss" onClick={close} aria-label="Fechar"><X/></button>{children}
    </div>
  </dialog>;
}

function ClassCard({ role, active, select }: { role: Role; active: boolean; select: () => void }) {
  const spec = CLASSES[role];
  const index = ROLES.indexOf(role);
  return <button type="button" className="role-card" aria-label={spec.title} aria-pressed={active} onClick={select} style={{ "--role": spec.color, "--landscape": `url('/game/${CARDS[index]}.webp')` } as CSSProperties}>
    <span className="role-display">
      <span className="class-nimbus"/>
      <span className="class-platform"/>
      <span className="class-sprite" style={{ backgroundImage: `url('/eternia/${role}.png')` }}/>
    </span>
    {active && <span className="chosen"><Check size={15} strokeWidth={3}/></span>}
    <span className="role-info"><strong>{spec.title}</strong><span>{spec.description}</span></span>
  </button>;
}

export default function Eternia() {
  const services = useOnline();
  const [sound] = useState(() => new GameAudio());
  const [screen, setScreen] = useState<Screen>("title");
  const [chapter, setChapter] = useState(0);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [prefs, setPrefs] = useState<Preferences>(DEFAULT);
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState("Kuro");
  const [role, setRole] = useState<Role>("guerreiro");
  const [saved, setSaved] = useState<Partial<Record<Role, number>>>({});
  const [mode, setMode] = useState<Mode>("solo");
  const [party, setParty] = useState("");
  const [publicCount, setPublicCount] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const invite = new URLSearchParams(window.location.search).get("coop");
      if (invite && /^(?:publico|[A-Z0-9]{3,12})$/.test(invite)) {
        setMode("coop");
        setParty(invite === "publico" ? "" : invite);
      }
      try {
        const savedRole = localStorage.getItem(ROLE_KEY);
        if (isRole(savedRole)) setRole(savedRole);
        setName(sanitizeName(localStorage.getItem(HERO_KEY) || "Kuro"));
        const prefs = { ...DEFAULT, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") };
        sound.setEnabled(prefs.audio);
        setPrefs(prefs);
      } catch { /* No storage permissions: keep the default settings. */ }
    });
    const unlock = () => sound.unlock();
    const syncFullscreen = () => setExpanded(Boolean(document.fullscreenElement));
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      document.removeEventListener("fullscreenchange", syncFullscreen);
      sound.close();
    };
  }, [sound]);

  const configure = useCallback((key: keyof Preferences) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    sound.setEnabled(next.audio);
    if (next.audio) { sound.unlock(); sound.play("click"); }
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch { /* Temporary changes only. */ }
  }, [prefs, sound]);

  const fullscreen = useCallback(() => {
    if (expanded) {
      setExpanded(false);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    } else {
      setExpanded(true);
      if (document.fullscreenEnabled) void document.documentElement.requestFullscreen().catch(() => {});
    }
  }, [expanded]);

  const classes = useCallback(() => {
    sound.stopTheme();
    setScreen("classes");
    setSaved(Object.fromEntries(ROLES.map(c => [c, readCheckpoint(c)?.player.heroLevel])));
  }, [sound]);
  const enter = useCallback(() => {
    setChapter(0);
    setScreen("intro");
    sound.prologue();
  }, [sound]);
  useEffect(() => {
    if (screen !== "intro") return;
    const timeout = window.setTimeout(() => {
      if (chapter === SCENES.length - 1) classes(); else setChapter(chapter + 1);
    }, 3100);
    return () => window.clearTimeout(timeout);
  }, [screen, chapter, classes]);

  useEffect(() => {
    if (session || menu || joining) return;
    const keydown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || ["Tab", "F5", "F11", "F12", "Shift", "Control", "Alt", "Meta", "CapsLock"].includes(e.key)) return;
      if (e.key === "Escape" && expanded) { fullscreen(); return; }
      if (screen === "intro" && ["Enter", "Escape", " "].includes(e.key)) { e.preventDefault(); classes(); return; }
      if (screen === "title") {
        if (e.key === "Escape" || (["Enter", " "].includes(e.key) && e.target instanceof HTMLElement && e.target.closest("button"))) return;
        if (e.key.length === 1 || e.key === "Enter" || e.key.startsWith("Arrow")) { e.preventDefault(); enter(); }
      }
      if (screen === "classes" && e.key === "Escape") setScreen("title");
      if (screen === "classes" && !(e.target instanceof HTMLInputElement) && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        e.preventDefault();
        setRole(prev => ROLES[(ROLES.indexOf(prev) + (e.key === "ArrowLeft" ? 5 : 1)) % 6]);
        sound.play("click");
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [classes, enter, screen, menu, expanded, fullscreen, session, joining, sound]);

  useEffect(() => {
    if (session || screen !== "classes" || mode !== "coop") return;
    const count = async () => {
      try {
        const response = await fetch("/api/world", { cache: "no-store" });
        const data = await response.json();
        setPublicCount(data.publicPlayers);
      } catch { /* Errors when joining are displayed in the selection screen. */ }
    };
    void count();
    const timer = window.setInterval(count, 6000);
    return () => window.clearInterval(timer);
  }, [mode, screen, session]);

  const start = async () => {
    if (joining) return;
    setError("");
    if (mode === "coop" && party && party.length < 3) { setError("O código de grupo precisa de pelo menos 3 caracteres."); return; }
    const heroName = sanitizeName(name.trim() || "Kuro");
    const setup = { role, mode, heroName, party: mode === "coop" ? party : "" };
    setName(heroName);
    sound.play("portal");
    try {
      localStorage.setItem(HERO_KEY, heroName);
      localStorage.setItem(ROLE_KEY, role);
    } catch { /* No storage permissions. */ }
    setJoining(true);
    try {
      const admission = mode === "coop" ? await joinWorld(setup) : undefined;
      setSession({ ...setup, admission });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível entrar neste momento.");
    } finally { setJoining(false); }
  };

  const quit = (hero: string) => {
    setName(hero); setSession(null); setMenu(null); setError(""); classes();
    if (expanded) fullscreen();
  };

  if (session) return <GameClient {...{ session, services, sound, prefs, configure, expanded, fullscreen, quit }}/>;

  const resume = mode === "solo" && saved[role];
  return <main className={`gateway scene-${screen} shot-${chapter}${prefs.effects ? "" : " quiet"}${expanded ? " immersive" : ""}`}>
    <LivingVista effects={prefs.effects}/>
    {screen !== "intro" && <div className="sky-tools">
      <button className="round-tool" aria-label={prefs.audio ? "Silenciar" : "Ativar som"} title={prefs.audio ? "Silenciar" : "Ativar som"} onClick={() => configure("audio")}>
        {prefs.audio ? <Volume2/> : <VolumeX/>}
      </button>
      <button className="round-tool" title="Configurações" aria-label="Configurações" onClick={() => setMenu("settings")}><Settings/></button>
      <button className="round-tool" title={expanded ? "Sair da tela cheia" : "Tela cheia"} aria-label={expanded ? "Sair da tela cheia" : "Tela cheia"} onClick={fullscreen}>{expanded ? <Minimize/> : <Maximize/>}</button>
    </div>}
    {screen === "title" && <>
      <Wordmark/>
      <div className="gate-start">
        <button type="button" className="enter-gate" onClick={enter}><span>Entrar</span></button>
        <span className="start-hint">Ou pressione qualquer tecla</span>
      </div>
      <div className="gate-floor">
        <div className={`server-link${services.online === true ? " up" : services.online === false ? " down" : ""}`} role="status"><i/>{services.online === null ? "Conectando" : services.online ? "Servidor online" : "Modo offline"}</div>
        <button className="hall-link" onClick={() => { setMenu("ranking"); void services.updateBoard(); }}><Trophy/> Ranking</button>
      </div>
    </>}
    {screen === "intro" && <div className="story" aria-label="Prólogo de Eternia">
      {prefs.effects && <div className="star-sequence" aria-hidden="true" key={`star${chapter}`}><i/><i/><i/></div>}
      <div className="story-mask"/><div className="sky-flash" key={`light${chapter}`}/>
      <button className="skip" onClick={classes}>Pular <FastForward size={16}/></button>
      <div className="story-subtitle" aria-live="polite">
        <p key={chapter}>{SCENES[chapter]}</p>
        <div className="chapters" aria-hidden="true">{SCENES.map((line,i) => <i key={line} className={chapter === i ? "now" : ""}/>)}</div>
      </div>
    </div>}
    {screen === "classes" && <div className="camp">
      <button type="button" className="return" onClick={() => setScreen("title")} disabled={joining}><ArrowLeft size={18}/> Voltar</button>
      <form onSubmit={e => { e.preventDefault(); void start(); }}>
        <div className="camp-heading">
          <div className="chapter-label"><i/> Eternia <i/></div>
          <h1>Escolha sua classe</h1>
        </div>
        <div className="class-row" role="group" aria-label="Classes">
          {ROLES.map(c => <ClassCard key={c} role={c} active={role === c} select={() => { sound.play("click"); setRole(c); }} />)}
        </div>
        <button type="button" className="power-preview" key={role} aria-label={`Ver poderes de ${CLASSES[role].title}`} onClick={() => setMenu("powers")} style={{ "--role": CLASSES[role].color } as CSSProperties}>
          {(["slash", "fire", "dash"] as const).map(id => <span className="power-caption" key={id}>
            <Power role={role} skill={id}/>{CLASSES[role][id][0]}
          </span>)}
        </button>
        <div className="camp-options">
          <label className="camp-name"><span>Nome do herói</span>
            <input value={name} onChange={e => setName(e.target.value.replace(/[^a-zA-Z0-9 _À-ÿ-]/g, ""))} autoComplete="off" maxLength={20} placeholder="Kuro" onFocus={e => e.target.select()}/>
          </label>
          <fieldset className="modes"><legend>Modo de jogo</legend>
            <div>
              <button type="button" className="game-choice" aria-pressed={mode === "solo"} onClick={() => { setMode("solo"); setError(""); }}><UserRound/>Solo</button>
              <button type="button" className="game-choice" aria-pressed={mode === "coop"} onClick={() => { setMode("coop"); setError(""); }}><Users/>Cooperativo</button>
              <span title="PvP em desenvolvimento" className="future-choice"><LockKeyhole/>PvP <small>Em breve</small></span>
            </div>
          </fieldset>
          <div className="mode-setting"><span>Movimento</span>
            <button type="button" onClick={() => setMenu("settings")} className="game-choice">{prefs.mouse ? <MousePointer2/> : <Keyboard/>}{prefs.mouse ? "WASD + mouse" : "WASD livre"}<ChevronRight/></button>
          </div>
        </div>
        {mode === "coop" && <div className="co-op">
          <label>Código do grupo <small>(opcional)</small>
            <input aria-label="Código do grupo" placeholder="Mundo público" maxLength={12} value={party} onChange={e => { setParty(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")); setError(""); }}/>
          </label>
          <div>{party ? <><strong>Grupo {party} · até {MAX_PLAYERS} jogadores</strong>Quem usar o mesmo código entrará no seu mundo.</> : <><strong>Mundo público · {publicCount}/{MAX_PLAYERS} jogadores</strong>Para jogar só entre amigos, combinem um código de 3 a 12 caracteres.</>}</div>
        </div>}
        {error && <p role="alert" className="lobby-error">{error}</p>}
        <button type="submit" className="enter-gate camp-start" disabled={joining}><span>{joining ? "Conectando" : resume ? "Continuar" : "Jogar"}</span></button>
        {resume && <div className="restore-text">Nv. {resume} · {CLASSES[role].title} <button type="button" onClick={() => setMenu("restart")}>Recomeçar</button></div>}
      </form>
    </div>}
    {menu && <PortalDialog close={() => setMenu(null)}>
      {menu === "powers" && <>
        <h2 id="dialog-title">Poderes · {CLASSES[role].title}</h2>
        <p>{CLASSES[role].description} {CLASSES[role].hp} HP · {CLASSES[role].mp} MP</p>
        {SKILLS.map(id => {
          const info = skillInfo(role, id);
          return <div className="codex-power" key={id}>
            <Power role={role} skill={id}/>
            <div><strong style={{ color:info.color }}>{info.name}</strong><small>{info.key}</small>
              <p>{info.description}</p><span>{effectsText(role, id, 1, 1, CLASSES[role].hp, 1)}</span>
            </div>
          </div>;
        })}
        <button className="primary" onClick={() => setMenu(null)}>Voltar à seleção</button>
      </>}
      {menu === "settings" && <><h2 id="dialog-title"><Settings/>Configurações</h2><PreferencesPanel settings={prefs} configure={configure}/><button className="primary" onClick={() => setMenu(null)}>Concluir</button></>}
      {menu === "ranking" && <Ranking board={services.board} online={services.online}/>}
      {menu === "restart" && <><h2 id="dialog-title"><Crown/>Nova aventura?</h2>
        <p>Isso apaga apenas a aventura solo de {CLASSES[role].title} deste navegador. As outras classes e o ranking serão mantidos.</p>
        <button className="primary" onClick={() => { writeCheckpoint(role, null); setSaved({ ...saved, [role]: undefined }); setMenu(null); void start(); }}>Recomeçar</button>
        <button className="secondary" onClick={() => setMenu(null)}>Cancelar</button>
      </>}
    </PortalDialog>}
  </main>;
}
