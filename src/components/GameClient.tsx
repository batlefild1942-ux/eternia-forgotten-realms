"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Clock3, Gamepad2, Maximize, Minimize, Pause, Settings, Shield, Skull, Swords, Trophy, Users, Volume2, VolumeX } from "lucide-react";
import { Expedition, MOTION_KEYS, initialState } from "@/lib/game/expedition";
import { BIOMES, CANVAS_H, CANVAS_W, type Result } from "@/lib/game/realm";
import { MAX_PLAYERS } from "@/lib/game/classes";
import type { Skin } from "@/lib/game/appearance";
import { sanitizeName } from "@/lib/raid";
import type { PlayProps } from "./Eternia";
import { ActionBar, Character, clock, ControlGuide, WorldMap, Meter, PixelIcon, Relic, Skills, type Panel } from "./GamePieces";
import { GameDialogs } from "./GameDialogs";

const COMMANDS = new Set([
  ...MOTION_KEYS, "Space", "KeyJ", "KeyF", "KeyL", "KeyK", "KeyQ", "KeyE", "KeyP", "KeyM", "KeyH",
  "ShiftLeft", "ShiftRight", "Escape",
]);
const SKIN_KEY = "eternia-skin-";
type CanvasPointer = PointerEvent<HTMLCanvasElement>;

export default function GameClient({ session, services, sound, prefs, configure, expanded, fullscreen, quit }: PlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const game = useRef<Expedition | null>(null);
  const name = useRef(session.heroName);
  const [hero, setHero] = useState(session.heroName);
  const [skin, setSkin] = useState<Skin>({ atlas: `/eternia/${session.role}.png`, portrait: `/eternia/${session.role}-face.png` });
  const [hud, setHud] = useState(() => initialState(session));
  const [menus, setMenus] = useState<Panel[]>([]);
  const [run, setRun] = useState<Result | null>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(orientation: landscape) and (pointer: coarse) and (max-height: 550px)");
    const sync = () => setCompact(media.matches);
    const initial = requestAnimationFrame(sync);
    media.addEventListener("change", sync);
    return () => { cancelAnimationFrame(initial); media.removeEventListener("change", sync); };
  }, []);
  const { online, board, raid, saveStatus, contribute, submit, updateBoard, updateRaid } = services;
  const panel = menus.at(-1);
  const coop = session.mode === "coop";
  const guardian = hud.area.boss;
  const alive = hud.status !== "dead";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const instance = new Expedition(canvas, session, {
      onHud: setHud,
      onSound: id => sound.play(id),
      onGameOver: result => {
        setRun(result); setMenus(["result"]);
        void submit(result);
      },
      onRaidDamage: amount => contribute(name.current, amount),
    });
    game.current = instance;
    canvas.focus({ preventScroll: true });
    const restore = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(SKIN_KEY + session.role) ?? (session.role === "guerreiro" ? localStorage.getItem("reinos-pixel-sprites-v1") : null);
        const look: Skin | null = JSON.parse(raw ?? "null");
        if (look && ((look.atlas.startsWith("data:image/png;") && look.portrait.startsWith("data:image/png;")) || look.atlas === "/game/hero.png")) {
          instance.setSprites(look.atlas); setSkin(look);
        }
      } catch { /* Use the class skin. */ }
    });
    const onHide = (event: PageTransitionEvent) => {
      if (!event.persisted && session.mode === "coop") instance.destroy(true);
      else instance.save();
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      cancelAnimationFrame(restore);
      window.removeEventListener("pagehide", onHide);
      instance.destroy(); game.current = null;
    };
  }, [session, sound, submit, contribute]);

  useEffect(() => {
    game.current?.setEffects(prefs.effects);
    if (!prefs.mouse) game.current?.leavePointer();
  }, [prefs.effects, prefs.mouse]);

  const open = useCallback((next: Panel) => {
    game.current?.pause();
    setMenus(prev => prev.at(-1) === next ? prev : [...prev, next]);
    if (next === "ranking") void updateBoard();
    if (next === "raid") void updateRaid();
  }, [updateBoard, updateRaid]);

  const close = useCallback(() => {
    if (panel === "result") return;
    if (menus.length <= 1) {
      game.current?.resume();
      setMenus([]);
    } else setMenus(prev => prev.slice(0, -1));
  }, [menus.length, panel]);

  const editHero = (value: string, nextSkin: Skin) => {
    name.current = sanitizeName(value || "Kuro");
    setHero(name.current); setSkin(nextSkin);
    game.current?.setName(name.current); game.current?.setSprites(nextSkin.atlas);
    try {
      localStorage.setItem("reinos-pixel-hero", name.current);
      if (session.role === "guerreiro") localStorage.removeItem("reinos-pixel-sprites-v1");
      if (nextSkin.atlas.startsWith("/eternia/")) localStorage.removeItem(SKIN_KEY + session.role);
      else localStorage.setItem(SKIN_KEY + session.role, JSON.stringify(nextSkin));
    } catch { /* Active look can still be used. */ }
    close();
  };

  useEffect(() => {
    const onBlur = () => {
      const current = game.current;
      current?.clearInput();
      if (current?.state === "playing" && !panel) open("pause");
    };
    const onHide = () => { if (document.hidden) onBlur(); };
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (e.metaKey || e.ctrlKey || e.altKey || target?.matches("input, textarea, select")) return;
      if (panel) {
        if ((panel === "pause" && e.code === "KeyP") || (panel === "map" && e.code === "KeyM") || (panel === "skills" && e.code === "KeyH")) {
          e.preventDefault(); if (!e.repeat) close();
        }
        return;
      }
      if (!COMMANDS.has(e.code)) return;
      if (e.code === "Space" && target?.matches("button:focus-visible")) return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.code === "Escape" && expanded) { fullscreen(); return; }
      const g = game.current;
      switch (e.code) {
        case "KeyP": case "Escape": open("pause"); break;
        case "KeyM": open("map"); break;
        case "KeyH": open("skills"); break;
        case "ShiftLeft": case "ShiftRight": case "KeyK": g?.trigger("dash"); break;
        case "KeyQ": g?.trigger("potion"); break;
        case "KeyE": g?.trigger("interact"); break;
        default: g?.setKey(e.code, true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => game.current?.setKey(e.code, false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [open, close, expanded, fullscreen, panel]);

  const aim = (e: CanvasPointer) => {
    if (!prefs.mouse || e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    game.current?.pointAt((e.clientX - rect.left) * CANVAS_W / rect.width, (e.clientY - rect.top) * CANVAS_H / rect.height);
  };
  const attack = (e: CanvasPointer) => {
    if (e.pointerType === "touch" || ![0, 2].includes(e.button)) return;
    e.preventDefault(); e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    aim(e);
    game.current?.holdAction(e.button === 2 ? "magic" : "attack", true, "mouse");
  };
  const stopAttack = () => {
    game.current?.holdAction("magic", false, "mouse");
    game.current?.holdAction("attack", false, "mouse");
  };
  const leave = () => { game.current?.save(); quit(name.current); };

  return <div className={`app-shell eternia-play${expanded || compact ? " expanded" : ""}`} onMouseDown={event => {
    if (!panel && (event.target as Element).closest("button, a")) {
      event.preventDefault(); canvasRef.current?.focus({ preventScroll: true });
    }
  }}>
    <header className="topbar">
      <div className="top-inner bound">
        <button className="brand" aria-label="Eternia — Menu da aventura" onClick={() => open("pause")}><span className="small-word"/></button>
        <nav aria-label="Menu do jogo">
          <button className="nav-link active" onClick={() => open("pause")}><Gamepad2/>Aventura</button>
          <button className="nav-link" onClick={() => open("ranking")}><Trophy/>Ranking</button>
          <button className="nav-link" onClick={() => open("raid")}><Skull/>Chefe mundial</button>
        </nav>
        <div className="top-actions">
          {coop ? <button className="session-count" title={session.party ? `Código: ${session.party}` : "Mundo público"} onClick={() => open("pause")}><Users size={16}/>{hud.players}/{MAX_PLAYERS}</button> :
            <div role="status" className={`server ${online ? "online" : "offline"}`}><i/>{online ? "Solo" : "Offline"}</div>}
          <button className="icon-button" aria-label={prefs.audio ? "Silenciar" : "Ativar som"} title={prefs.audio ? "Silenciar" : "Ativar som"} onClick={() => configure("audio")}>
            {prefs.audio ? <Volume2/> : <VolumeX/>}
          </button>
          <button className="icon-button" onClick={() => open("settings")} aria-label="Configurações" title="Configurações"><Settings/></button>
        </div>
      </div>
    </header>
    <main className="play-layout bound" id="aventura">
      <section className="play-area" aria-label="Aventura">
        <div className="game-frame">
          <div className="field">
            <canvas width={CANVAS_W} height={CANVAS_H} className={prefs.mouse ? "aiming" : ""} role="application" tabIndex={0} ref={canvasRef}
              aria-label="Eternia. Mova-se com WASD. H abre as habilidades e M abre o mapa."
              onPointerMove={aim} onPointerDown={attack} onPointerUp={stopAttack} onPointerCancel={stopAttack}
              onLostPointerCapture={stopAttack} onPointerLeave={() => game.current?.leavePointer()} onContextMenu={e => e.preventDefault()}/>
            <div className="location game-glass">
              <div className="location-title">
                {hud.area.biome === 0 ? <PixelIcon kind="tree"/> : <Relic id={6}/>}
                <h2>{hud.biome}</h2><span>Região {hud.level}</span>
              </div>
              <div className="mission">
                <Swords size={15}/>{guardian ? <strong>{BIOMES[hud.area.biome].guardian}</strong> : hud.area.cleared ? "Guardião derrotado" : <>Abates para o chefe <strong>{hud.area.progress}/{hud.area.goal}</strong></>}
              </div>
              {guardian && <div className="boss-track"><span style={{width:`${guardian.hp / guardian.maxHp * 100}%`}}/></div>}
            </div>
            <div className="game-tools">
              <button className="game-glass" type="button" title="Pausar (P)" aria-label="Pausar" onClick={() => open("pause")}><Pause fill="currentColor"/></button>
              <button className="game-glass" type="button" title={expanded ? "Sair da tela cheia" : "Tela cheia"} aria-label={expanded ? "Sair da tela cheia" : "Tela cheia"} onClick={fullscreen}>
                {expanded ? <Minimize/> : <Maximize/>}
              </button>
            </div>
            <div className="readouts">
              {(expanded || compact) && <div className="compact-stats game-glass">
                <Meter type="hp" value={hud.hp} max={hud.maxHp}/><Meter type="mp" value={hud.mp} max={hud.maxMp}/>
                <button onClick={() => open("skills")}><Relic id={6}/>Habilidades ({hud.points})</button>
              </div>}
              {hud.shield > 0 && <div className="ward game-glass"><Shield size={14}/>+{hud.shield}</div>}
              {hud.stealth > 0 && <div className="combo game-glass">Furtivo · {hud.stealth.toFixed(1)}s</div>}
              {hud.combo > 1 && <div className="combo game-glass">Combo ×{hud.combo}</div>}
              <div className="timer game-glass" aria-label="Tempo de aventura"><Clock3/> {clock(hud.seconds)}</div>
            </div>
            <button type="button" className="map-button game-glass" onClick={() => open("map")} aria-label="Abrir mapa do mundo" title="Mapa (M)">
              <WorldMap hud={hud}/><kbd>M</kbd>
            </button>
            <div role="status" className="message-area">{hud.connection === "reconnecting" ? <div className="toast game-glass">Reconectando…</div> : hud.message && <div key={hud.message} className="toast game-glass">{hud.message}</div>}</div>
            <div className="frame-corners" aria-hidden="true"><i/><i/><i/><i/></div>
          </div>
          <ActionBar hud={hud} game={game}/>
        </div>
        <ControlGuide mouse={prefs.mouse} open={open}/>
      </section>
      <aside className="player-panel" aria-label="Personagem e habilidades">
        <Character hud={hud} hero={hero} portrait={skin.portrait} open={open}/>
        <Skills hud={hud} open={open} game={game}/>
      </aside>
    </main>
    {hud.connection === "lost" && alive ? <div className="lost-veil"><div className="ui-panel"><h2>Conexão encerrada</h2><p>Volte à seleção de classe para entrar novamente no mundo.</p><button className="primary" onClick={leave}>Voltar às classes</button></div></div>
      : panel && <GameDialogs key={panel} {...{ panel, open, close, game, hero, skin, editHero, hud, board, raid, online, run, configure, saveStatus }} settings={prefs} party={session.party} token={session.admission?.token} start={leave}
      retry={() => { if (run) void submit(run); }} />}
  </div>;
}
