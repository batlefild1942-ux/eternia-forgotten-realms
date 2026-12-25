import { Keyboard, MousePointer2, Check } from "lucide-react";

export interface Preferences { audio: boolean; effects: boolean; mouse: boolean }
export function ControlMode({ mouse, change }: { mouse: boolean; change: () => void }) {
  return <fieldset className="control-options">
    <legend>Movimento</legend>
    {[true, false].map((aim) => <button type="button" className="control-mode" key={String(aim)} aria-pressed={aim === mouse}
      onClick={() => { if (mouse !== aim) change(); }}>
      {aim ? <MousePointer2 size={20}/> : <Keyboard size={20}/>}
      <span><b>{aim ? "WASD + mouse" : "WASD livre"}</b>
        <small>{aim ? "O mouse guia a direção. W avança, S recua e A/D movem para os lados." : "WASD define a direção. O mouse só ataca, com mira automática."}</small>
      </span>
      <i>{aim === mouse && <Check size={13}/>}</i>
    </button>)}
    <small>No celular, use o direcional e os botões de ação.</small>
  </fieldset>;
}
export function PreferencesPanel({ settings, configure }: { settings: Preferences; configure: (key: keyof Preferences) => void }) {
  return <>
    <ControlMode mouse={settings.mouse} change={() => configure("mouse")}/>
    {([ ["audio", "Som do jogo"], ["effects", "Partículas e animações"] ] as const).map(([key, label]) =>
      <button className="setting" type="button" key={key} role="switch" aria-checked={settings[key]} onClick={() => configure(key)}><span>{label}</span><i/></button>)}
  </>;
}
