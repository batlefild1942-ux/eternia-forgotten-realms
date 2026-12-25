import type { Skill } from "./skills";

export const ROLES = ["guerreiro", "arqueira", "mago", "sacerdotisa", "assassino", "berserker"] as const;
export type Role = (typeof ROLES)[number];
export type Mode = "solo" | "coop";
export const MAX_PLAYERS = 100;
export const isRole = (item: unknown): item is Role => typeof item === "string" && ROLES.some(role => role === item);

export const CLASSES = {
  guerreiro: {
    title: "Guerreiro", color: "#ff756a", hp: 140, mp: 50, speed: 133, base: 22, interval: .38, range: 64,
    description: "Espada, defesa e resistência.",
    slash: ["Corte real", "Golpeie todos os inimigos à frente com a espada. Cada melhoria aumenta o dano e o alcance."],
    fire: ["Égide de aço", "Erga uma barreira que absorve dano por 6 s e atinja os inimigos à sua volta com uma onda de impacto."],
    dash: ["Investida", "Avance com o escudo, atingindo os inimigos no caminho."],
    vitality: ["Fortaleza", "O treino de combate aumenta a vida máxima e fortalece suas poções."],
  },
  arqueira: {
    title: "Arqueira", color: "#a0e982", hp: 96, mp: 65, speed: 163, base: 18, interval: .3, range: 415,
    description: "Precisão à distância e agilidade.",
    slash: ["Flecha veloz", "Dispare flechas de longo alcance. A partir do nível 3, elas atravessam o primeiro inimigo."],
    fire: ["Rajada de flechas", "Dispare um leque de flechas que perfuram os alvos. Cada nível acrescenta uma flecha à rajada."],
    dash: ["Passo do vento", "Esquive-se rapidamente e ganhe velocidade por 2 segundos."],
    vitality: ["Vigor da mata", "Aumente a vida máxima e a recuperação de cada poção."],
  },
  mago: {
    title: "Mago", color: "#69bcff", hp: 88, mp: 100, speed: 129, base: 25, interval: .48, range: 360,
    description: "Magia elemental e dano em área.",
    slash: ["Chama arcana", "Lance fogo que explode ao atingir um alvo. Monstros próximos também sofrem dano."],
    fire: ["Nova glacial", "Detone uma tempestade de gelo ao redor do alvo, causando dano e reduzindo a velocidade dos inimigos por 3 segundos."],
    dash: ["Salto astral", "Atravesse o campo e deixe uma explosão arcana no ponto de partida."],
    vitality: ["Coração arcano", "Aumente a vida máxima e a eficiência das poções."],
  },
  sacerdotisa: {
    title: "Sacerdotisa", color: "#ffcf74", hp: 110, mp: 96, speed: 137, base: 20, interval: .39, range: 330,
    description: "Cura, proteção e suporte.",
    slash: ["Luz sagrada", "Lance um raio de luz. Cada acerto também devolve um pouco de vida à conjuradora."],
    fire: ["Santuário", "Cure e proteja você e os aliados a até 210 de distância. O escudo absorve dano por 6 s e a luz fere os monstros próximos."],
    dash: ["Asas celestes", "Deslize rapidamente e conceda um pequeno escudo aos aliados próximos, incluindo você."],
    vitality: ["Bênção vital", "Aumente sua vida máxima e a recuperação das poções."],
  },
  assassino: {
    title: "Assassino", color: "#df8aff", hp: 94, mp: 60, speed: 180, base: 15, interval: .235, range: 55,
    description: "Furtividade e golpes críticos.",
    slash: ["Lâmina oculta", "Use a adaga com 25% de chance de acerto crítico. Ataques furtivos sempre causam dano triplo."],
    fire: ["Véu de sombras", "Desapareça por alguns segundos e saia da mira dos monstros. Seu próximo golpe desfaz o véu e causa dano triplo."],
    dash: ["Passo sombrio", "Atravesse inimigos e cause dano de adaga a todos no caminho."],
    vitality: ["Sangue frio", "Aumente a vida máxima e fortaleça suas poções."],
  },
  berserker: {
    title: "Berserker", color: "#ff9d59", hp: 160, mp: 44, speed: 121, base: 38, interval: .56, range: 75,
    description: "Força brutal e golpes devastadores.",
    slash: ["Machado brutal", "Desfira um golpe de grande alcance. Abaixo da metade da vida, sua fúria dá 50% de dano extra."],
    fire: ["Fúria sísmica", "Golpeie o solo, causando dano devastador ao redor e atordoando os inimigos por 1 segundo."],
    dash: ["Ruptura", "Avance em fúria, abrindo caminho através dos inimigos com o machado."],
    vitality: ["Colosso", "Aumente a vida máxima e o poder de cura das poções."],
  },
} as const;

export function skillInfo(role: Role, id: Skill) {
  const c = CLASSES[role];
  const [name, description] = c[id];
  const color = { slash: c.color, fire: role === "mago" ? "#6ddcfc" : role === "sacerdotisa" ? "#f8cc52" : role === "arqueira" ? "#a5ed77" : role === "assassino" ? "#e281ff" : "#ff9051", dash: "#69e0ff", vitality: "#75e99c" }[id];
  const key = { slash: "Clique esquerdo / Espaço", fire: "Clique direito / F", dash: "Shift / K", vitality: "Passiva" }[id];
  return { name, description, key, color };
}

export function primary(role: Role, rank: number, level: number) {
  const c = CLASSES[role];
  return {
    damage: Math.round(c.base * (1 + (level - 1) * .19) * (1 + (rank - 1) * .24)),
    range: c.range + (rank - 1) * (c.range > 100 ? 18 : 4),
    cooldown: Math.max(c.interval * .72, c.interval - (level - 1) * .004),
  };
}

export function special(role: Role, rank: number, level: number) {
  const power = Math.round((32 + 6 * (level - 1)) * (1 + (rank - 1) * .25));
  return {
    damage: Math.round(power * ({ guerreiro: 1.55, arqueira: .75, mago: 2, sacerdotisa: .82, assassino: 0, berserker: 2.5 })[role]),
    cost: ({ guerreiro: 14, arqueira: 14, mago: 18, sacerdotisa: 22, assassino: 14, berserker: 16 })[role] - rank,
    cooldown: ({ guerreiro: 3, arqueira: 1.8, mago: 2, sacerdotisa: 4, assassino: 4.5, berserker: 2.8 })[role] - (rank - 1) * .15,
    shield: 16 + rank * 7 + level * 2,
    heal: 24 + rank * 8 + level * 2,
    stealth: 1.65 + rank * .4,
    count: 4 + rank,
    radius: (role === "mago" ? 91 : role === "sacerdotisa" ? 210 : 113) + (role === "sacerdotisa" ? 0 : rank * 4),
  };
}

export function dashPower(role: Role, rank: number) {
  const quick = role === "arqueira" || role === "assassino";
  return { cooldown: (quick ? 2 : 2.4) - (rank - 1) * .25, distance: (quick ? 106 : 90) + (rank - 1) * 8 };
}

export function effectsText(role: Role, id: Skill, rank: number, level: number, maxHp: number, vitality: number) {
  if (id === "slash") {
    const stats = primary(role, rank, level);
    return `${stats.damage} de dano · ${stats.range} de alcance`;
  }
  if (id === "fire") {
    const s = special(role, rank, level);
    const label = {
      guerreiro: `${s.damage} dano · ${s.shield} escudo`, arqueira: `${s.count} × ${s.damage} dano`,
      mago: `${s.damage} dano · ${s.radius} raio`, sacerdotisa: `+${s.heal} HP · ${s.shield} escudo`,
      assassino: `${s.stealth.toLocaleString("pt-BR")} s furtivo`, berserker: `${s.damage} dano · ${s.radius} raio`,
    }[role];
    return `${label} · ${s.cost} MP`;
  }
  if (id === "dash") {
    const d = dashPower(role, rank);
    return `${d.cooldown.toLocaleString("pt-BR")} s de recarga · ${d.distance} de alcance`;
  }
  return `${maxHp + (rank - vitality) * 20} de vida · +${45 + (rank - 1) * 8} por poção`;
}
