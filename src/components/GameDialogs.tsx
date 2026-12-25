import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Keyboard, Map, Pause, Play, Plus, RotateCcw, Settings, Skull, Trophy, Upload, X } from "lucide-react";
import { DEFAULT_SKIN, importSheet, type Skin } from "@/lib/game/appearance";
import { INITIAL_POINTS, MAX_RANK, SKILLS, usedPoints, type Skill } from "@/lib/game/skills";
import { BIOMES, type Hud, type Result } from "@/lib/game/realm";
import { CLASSES, skillInfo, effectsText } from "@/lib/game/classes";
import { Company } from "./Company";
import { PreferencesPanel, type Preferences } from "./ControlMode";
import type { Board, Raid, SaveStatus } from "./useOnline";
import { clock, WorldMap, type GameRef, num, type Open, type Panel, Power, Points, Relic, SkillIcon } from "./GamePieces";

export type SettingsState = Preferences;
interface Props {
  panel: Panel;
  open: Open;
  close: () => void;
  game: GameRef;
  hud: Hud;
  board: Board | null;
  raid: Raid | null;
  online: boolean | null;
  run: Result | null;
  saveStatus: SaveStatus;
  start: () => void;
  party: string;
  token?: string;
  retry: () => void;
  hero: string;
  skin: Skin;
  editHero: (name: string, skin: Skin) => void;
  settings: SettingsState;
  configure: (key: keyof SettingsState) => void;
}

function Title({ children }: { children: ReactNode }) { return <h2 id="dialog-title">{children}</h2>; }

function SkillDetail({ id, hud, game }: { id: Skill; hud: Hud; game: GameRef }) {
  const skill = skillInfo(hud.role, id);
  const rank = hud.skills[id];
  const max = rank >= MAX_RANK;
  const value = (level: number) => effectsText(hud.role, id, level, hud.heroLevel, hud.maxHp, hud.skills.vitality);
  return <>
    <Title><SkillIcon skill={id} role={hud.role}/>{skill.name}</Title>
    <div className="detail-heading"><span>{skill.key}</span><Points value={hud.points}/></div>
    <p>{skill.description}</p>
    <div className="effect"><strong>Nv. {rank}</strong><span>{value(rank)}</span></div>
    {!max && <div className="effect next"><strong>Nv. {rank + 1}</strong><span>{value(rank + 1)}</span></div>}
    <button className="primary" disabled={!hud.points || max} onClick={() => game.current?.upgradeSkill(id)}>
      {max ? <><Check/>Nível máximo</> : hud.points ? <><Plus/>Melhorar · 1 ponto</> : "Suba de nível para ganhar pontos"}
    </button>
  </>;
}

function Profile({ hero, skin, editHero, hud }: Pick<Props, "hero" | "skin" | "editHero" | "hud">) {
  const original = { atlas: `/eternia/${hud.role}.png`, portrait: `/eternia/${hud.role}-face.png` };
  const [value, setValue] = useState(hero);
  const [look, setLook] = useState(skin);
  const [pose, setPose] = useState(1);
  const [running, setRunning] = useState(false);
  const [tick, setTick] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setTick(prev => (prev + 1) % 8), 80);
    return () => window.clearInterval(id);
  }, [running]);
  const frames = [0, 1, 2, 3, 2, 1];
  const idle = frames[pose];
  const frame = !running ? idle : idle === 3 || idle === 0 ? (idle === 3 ? 10 : 8) + Number(tick > 3) : [4, 5, 6, 12, 7, 7, 6, 13][tick];
  return <form onSubmit={e => { e.preventDefault(); editHero(value.trim(), look); }}>
    <Title>Seu personagem</Title>
    <div className="preview-stage">
      <button type="button" aria-label="Direção anterior" className="icon-button" onClick={() => setPose(prev => (prev + 5) % 6)}><ChevronLeft/></button>
      <span className="profile-sprite" style={{ backgroundImage: `url('${look.atlas}')`, backgroundPosition: `${frame % 4 / 3 * 100}% ${Math.floor(frame / 4) / 3 * 100}%`, transform: `scaleX(${pose >= 4 ? -1 : 1})` }}/>
      <button type="button" aria-label="Próxima direção" className="icon-button" onClick={() => setPose(prev => (prev + 1) % 6)}><ChevronRight/></button>
    </div>
    <div className="tabs"><button type="button" aria-pressed={!running} onClick={() => setRunning(false)}>Parado</button><button type="button" aria-pressed={running} onClick={() => setRunning(true)}>Correndo</button></div>
    <label className="name-label" htmlFor="hero-name">Nome do herói</label>
    <input id="hero-name" autoComplete="off" value={value} maxLength={24} onChange={e => setValue(e.target.value.replace(/[^a-zA-Z0-9 _À-ÿ-]/g, ""))} required placeholder="Kuro" />
    <input type="file" ref={pick} accept="image/png,image/jpeg,image/webp" hidden onChange={async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      e.currentTarget.value = "";
      setBusy(true);
      setError("");
      try { setLook(await importSheet(file)); }
      catch (err) { setError(err instanceof Error ? err.message : "Não foi possível ler a folha."); }
      finally { setBusy(false); }
    }}/>
    <button disabled={busy} type="button" className="text-action" onClick={() => pick.current?.click()}><Upload size={16}/> Usar folha de sprites</button>
    {look.atlas !== original.atlas ? <button type="button" className="text-action" onClick={() => setLook(original)}>Visual da classe</button> : <button type="button" className="text-action" onClick={() => setLook(DEFAULT_SKIN)}>Kuro clássico</button>}
    <small className="fine-print">Folha completa, com poses em cima e corrida abaixo das expressões. A imagem fica só neste navegador.</small>
    {error && <p role="alert" className="error">{error}</p>}
    <button className="primary" disabled={busy || !value.trim()}>Salvar personagem</button>
  </form>;
}

export function Ranking({ board, online }: Pick<Props, "board" | "online">) {
  const [top, setTop] = useState(true);
  const [detail, setDetail] = useState<number | null>(null);
  const entries = board && (top ? board.top : board.recent);
  return <>
    <Title><Trophy/> Ranking</Title>
    <div className="tabs">
      <button aria-pressed={top} onClick={() => setTop(true)}>Top 10</button>
      <button aria-pressed={!top} onClick={() => setTop(false)}>Recentes</button>
    </div>
    {!board ? <p>{online === false ? "Ranking temporariamente indisponível." : "Buscando aventuras…"}</p> : <>
      {!entries?.length && <div className="empty-view"><Relic id={8}/><strong>O pódio está livre</strong><p>Conclua uma aventura para entrar no ranking. Para salvar sua pontuação antes de cair, pause e escolha “Encerrar e salvar”.</p></div>}
      {entries?.map((entry, i) => <div key={entry.id} className="board-entry">
        <button className="board-row" onClick={() => setDetail(detail === entry.id ? null : entry.id)} aria-expanded={detail === entry.id}>
          <b>#{i + 1}</b><span>{entry.heroName}<small>{CLASSES[entry.role]?.title} · Região {entry.level} · Nv. {entry.heroLevel}</small></span><strong>{num(entry.score)}</strong><ChevronDown size={16}/>
        </button>
        {detail === entry.id && <div className="build-preview">
          <span>{entry.mode === "coop" ? "Co-op" : "Solo"} · {entry.kills} abates · {entry.bosses} chefes · {clock(entry.seconds)}</span>
          {entry.skills && <div>{SKILLS.map(k => <div key={k} title={skillInfo(entry.role, k).name}><Power role={entry.role} skill={k}/> {entry.skills![k]}</div>)}</div>}
        </div>}
      </div>)}
      <div className="world-figures">
        <div><strong>{num(board.stats.bestScore)}</strong>Recorde</div>
        <div><strong>{num(board.stats.totalRuns)}</strong>Aventuras</div>
        <div><strong>{num(board.stats.deepestLevel)}</strong>Maior região</div>
      </div>
    </>}
  </>;
}

function WorldRaid({ raid, online }: Pick<Props, "raid" | "online">) {
  return <>
    <Title><Skull/>Chefe mundial</Title>
    {!raid ? <p>{online === false ? "O selo mundial está offline." : "Buscando o Colosso…"}</p> : <>
      <div className="raid-portrait"><span className="boss-art"/><strong>Colosso do Rifto</strong><small>Era {raid.state.epoch}</small></div>
      <div className="boss-track"><span style={{ width: `${100 * raid.state.hp / raid.state.maxHp}%` }}/></div>
      <div className="boss-hp">{num(raid.state.hp)} / {num(raid.state.maxHp)} HP</div>
      <p>Cada inimigo que você derrota também causa dano ao Colosso. Todos os heróis compartilham esse desafio. A cada vitória, começa uma era mais difícil.</p>
      <h3>Maiores contribuições</h3>
      {raid.contributors.length ? raid.contributors.map((h, i) => <div className="board-row" key={h.heroName}><b>#{i + 1}</b><span>{h.heroName}</span><strong>{num(h.damage)}</strong></div>) : <p>Derrote um monstro para dar o primeiro golpe.</p>}
      <div className="world-figures"><div><strong>{num(raid.contributorCount)}</strong>Heróis</div><div><strong>{num(raid.state.totalDamage)}</strong>Dano total</div><div><strong>{num(raid.state.defeats)}</strong>Vitórias</div></div>
    </>}
  </>;
}

function Commands({ settings, hud }: Pick<Props, "settings" | "hud">) {
  const bindings = [
    ...(settings.mouse ? [["Mouse", "Mirar e virar"], ["W / S", "Avançar e recuar sem virar"], ["A / D", "Passos laterais"]] : [["WASD", "Mover e virar"]]),
    ["Setas", "Mover em relação à tela"], ["Clique esq. / Espaço / J", CLASSES[hud.role].slash[0]],
    ["Clique dir. / F / L", CLASSES[hud.role].fire[0]], ["Shift / K", CLASSES[hud.role].dash[0]], ["Q", "Beber poção"],
    ["E", "Coletar ou abrir um baú"], ["H", "Habilidades"], ["M", "Mapa"], ["Esc / P", "Pausar"],
  ];
  return <>
    <Title><Keyboard/>Controles</Title>
    <div className="command-list">{bindings.map(([key, label]) => <div key={key}><kbd>{key}</kbd><span>{label}</span></div>)}</div>
    <p>No toque, use o direcional e os quatro botões. Segure o ataque para repetir. Sem a mira do mouse, os golpes miram no inimigo mais próximo.</p>
    <p>Explore em qualquer direção. Cada região tem sua própria meta de abates. A barra vermelha indica um golpe de área do guardião: saia do círculo para esquivar!</p>
  </>;
}

function Content(props: Props) {
  const { panel, open, close, hud, game, run, configure, settings, saveStatus } = props;
  switch (panel) {
    case "pause": return <>
      <Title><Pause/> {hud.mode === "coop" ? "Menu do grupo" : "Jogo pausado"}</Title>
      <p>{hud.biome} · Região {hud.level} · {clock(hud.seconds)}</p>
      {props.token && <Company hud={hud} token={props.token} party={props.party}/>}
      <button type="button" className="primary" onClick={close}><Play size={17} fill="currentColor"/> Continuar</button>
      <div className="sub-actions">
        <button onClick={() => open("skills")}>Habilidades</button>
        <button onClick={() => open("controls")}>Controles</button>
        <button onClick={() => open("map")}>Mapa</button>
        <button onClick={() => open("settings")}>Configurações</button>
      </div>
      {hud.mode === "solo" && <button className="secondary" onClick={props.start}>Salvar e voltar às classes</button>}
      <p className="fine-print">{hud.mode === "solo" ? "Cada classe tem um salvamento solo neste navegador." : "Seu herói está em pausa, mas o mundo continua."} Encerrar envia a pontuação ao ranking e finaliza a aventura.</p>
      <button className="secondary" onClick={() => game.current?.retire()}>Encerrar e salvar</button>
    </>;
    case "settings": return <>
      <Title><Settings/>Configurações</Title>
      <PreferencesPanel settings={settings} configure={configure}/>
      <div className="sub-actions"><button onClick={() => open("profile")}>Editar herói</button><button onClick={() => open("controls")}>Ver controles</button></div>
    </>;
    case "controls": return <Commands {...props}/>;
    case "profile": return <Profile {...props}/>;
    case "map": return <>
      <Title><Map/>Mapa de Eternia</Title>
      <WorldMap hud={hud} big/>
      <p>{hud.biome} · {hud.area.x}, {hud.area.y} · {CLASSES[hud.role].title}</p>
      <p>O losango marca sua posição. Caminhe em qualquer direção para conhecer novos territórios. No radar, procure inimigos em vermelho, baús em amarelo e aliados em azul.</p>
      <div className="objective-info">{hud.area.cleared ? "Guardião derrotado! Continue explorando." : hud.area.boss ? `${BIOMES[hud.area.biome].guardian} está na área. Procure a marca laranja.` : `${hud.area.goal - hud.area.progress} abates restantes para invocar ${BIOMES[hud.area.biome].guardian}.`}</div>
    </>;
    case "ranking": return <Ranking {...props}/>;
    case "raid": return <WorldRaid {...props}/>;
    case "reset": return <>
      <Title><RotateCcw/>Redistribuir pontos?</Title>
      <p>As quatro habilidades voltam ao nível 1. Você recebe de volta {usedPoints(hud.skills)} {usedPoints(hud.skills) === 1 ? "ponto" : "pontos"} para escolher outras melhorias. Seu nível, XP e pontuação não mudam.</p>
      <button className="primary" onClick={() => { game.current?.resetSkills(); close(); }}>Redistribuir</button>
      <button className="secondary" onClick={close}>Cancelar</button>
    </>;
    case "skills": return <>
      <Title><Relic id={7}/>Habilidades</Title>
      <p>Comece cada aventura com {INITIAL_POINTS} pontos. Derrote inimigos, abra baús e colete cristais para ganhar XP. Cada novo nível dá um ponto até completar as quatro habilidades.</p>
      <Points value={hud.points}/>
      {SKILLS.map(id => <button key={id} className="skill-link" onClick={() => open(id)}>
        <SkillIcon skill={id} role={hud.role}/><strong>{skillInfo(hud.role, id).name}</strong><span>Nv. {hud.skills[id]}</span><ChevronRight size={17}/>
      </button>)}
      {usedPoints(hud.skills) > 0 && <button className="secondary" onClick={() => open("reset")}>Redistribuir pontos</button>}
    </>;
    case "result": return run && <>
      <Title>{run.outcome === "fallen" ? "O herói caiu" : "Aventura encerrada"}</Title>
      <p>{CLASSES[run.role].title} · {run.mode === "solo" ? "Solo" : "Cooperativo"} · Guardiões derrotados: {run.bosses}</p>
      <div className="final-score"><Relic id={8}/>{num(run.score)} <span>pontos</span></div>
      <div className="result-grid">
        <div>Região<strong>{run.level}</strong></div><div>Nível<strong>{run.heroLevel}</strong></div><div>Abates<strong>{run.kills}</strong></div>
        <div>Ouro<strong>{num(run.gold)}</strong></div><div>Tempo<strong>{clock(run.seconds)}</strong></div><div>Dano ao selo<strong>{num(run.raidDamage)}</strong></div>
      </div>
      <div className="final-skills">{SKILLS.map(id => <div key={id} title={skillInfo(run.role,id).name}><Power role={run.role} skill={id}/> Nv. {run.skills[id]}</div>)}</div>
      <p className={`saved ${saveStatus}`} role="status">{saveStatus === "saved" ? "Pontuação salva no ranking" : saveStatus === "saving" ? "Enviando ao ranking…" : <>Falha ao salvar. <button onClick={props.retry}>Tentar de novo</button></>}</p>
      <button className="primary" onClick={props.start}><Play size={18}/> Escolher classe</button>
      <button className="secondary" onClick={() => open("ranking")}>Ver ranking</button>
    </>;
    default: return <SkillDetail id={panel} game={game} hud={hud}/>;
  }
}

export function GameDialogs(props: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} className={`game-dialog dialog-${props.panel}`} aria-labelledby="dialog-title"
    onCancel={e => { e.preventDefault(); props.close(); }} onClick={e => { if (e.target === ref.current) props.close(); }}>
    <div className="dialog-inner">
      {props.panel !== "result" && <button className="icon-button dialog-close" aria-label="Fechar" onClick={props.close}><X/></button>}
      <Content {...props}/>
    </div>
  </dialog>;
}
