export interface Skin { atlas: string; portrait: string }

export const DEFAULT_SKIN: Skin = { atlas: "/game/hero.png", portrait: "/game/portrait.png" };

// Adapt the supplied non-uniform layout, not a grid: the large idle pose at left,
// the top turnarounds, and the little run poses below the expression sheet.
type Rect = [number, number, number, number];
const FRONT: Rect = [381, 52, 184, 449];
const QUARTER: Rect = [58, 10, 261, 688];
const SIDE: Rect = [570, 52, 155, 448];
const BACK: Rect = [766, 52, 181, 448];
const POSES: Rect[] = [FRONT, QUARTER, SIDE, BACK,
  [15, 795, 145, 230], [161, 795, 143, 224], [275, 794, 178, 230], [419, 794, 164, 227],
  FRONT, FRONT, BACK, BACK, [15, 795, 145, 230], [161, 795, 143, 224], QUARTER, FRONT,
];

function surface(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Não foi possível processar a imagem.");
  return ctx;
}

// For flattened exports, clear only the connected outside; leave white clothes intact.
function removeMatte(ctx: CanvasRenderingContext2D) {
  const { width: w, height: h } = ctx.canvas;
  const pixels = ctx.getImageData(0, 0, w, h);
  const data = pixels.data;
  if (data[3] < 128) return;
  const [r, g, b] = data;
  const tolerance = Math.max(r, g, b) < 32 ? 5 : 28;
  const todo = [0];
  while (todo.length) {
    const index = todo.pop()!;
    const i = index * 4;
    if (!data[i + 3] || Math.max(Math.abs(data[i] - r), Math.abs(data[i + 1] - g), Math.abs(data[i + 2] - b)) > tolerance) continue;
    data[i + 3] = 0;
    if (index % w) todo.push(index - 1);
    if (index % w < w - 1) todo.push(index + 1);
    if (index >= w) todo.push(index - w);
    if (index < w * (h - 1)) todo.push(index + w);
  }
  ctx.putImageData(pixels, 0, 0);
}

export async function importSheet(file: File): Promise<Skin> {
  if (file.size > 12_000_000 || !["image/png", "image/webp", "image/jpeg"].includes(file.type)) {
    throw new Error("Use uma imagem PNG, JPG ou WebP de até 12 MB.");
  }
  const bitmap = await createImageBitmap(file);
  const original = surface(1228, 1254);
  try {
    if (Math.abs(bitmap.width / bitmap.height - 1228 / 1254) > .06 || bitmap.width < 550) {
      throw new Error("Use a folha completa, quase quadrada, com poses em cima e corrida embaixo.");
    }
    original.drawImage(bitmap, 0, 0, 1228, 1254);
  } finally { bitmap.close(); }
  removeMatte(original);
  const sprites = surface(320, 320);
  sprites.imageSmoothingQuality = "high";
  POSES.forEach(([sx, sy, sw, sh], frame) => {
    const pose = surface(sw, sh);
    pose.drawImage(original.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    // Run poses interlock where the rear shoe passes under the previous head.
    if (frame === 5 || frame === 13) pose.clearRect(106, 151, 38, 74);
    if (frame === 6 || frame === 7) {
      pose.clearRect(0, 0, 35, 130);
      pose.clearRect(sw - 49, 145, 49, 85);
    }
    const height = frame >= 4 && frame < 14 ? 63 : 66;
    const width = Math.round(height * sw / sh);
    const x = 80 * (frame % 4) + Math.round((80 - width) / 2);
    const y = 80 * Math.floor(frame / 4) + 74 - height;
    if (frame >= 8 && frame <= 11) {
      const foot = Math.floor(width / 2);
      const leg = Math.floor(sh * .64);
      sprites.drawImage(pose.canvas, 0, 0, sw, leg, x, y, width, 40);
      for (let i = 0; i < 2; i++) {
        sprites.drawImage(pose.canvas, sw * i / 2, leg, sw / 2, sh - leg, x + foot * i, y + 40, foot + 1, i === frame % 2 ? 23 : 17);
      }
    } else sprites.drawImage(pose.canvas, x, y, width, height);
  });
  const portrait = surface(80, 80);
  portrait.imageSmoothingQuality = "high";
  portrait.drawImage(original.canvas, 66, 12, 240, 240, 0, 0, 80, 80);
  return { atlas: sprites.canvas.toDataURL(), portrait: portrait.canvas.toDataURL() };
}
