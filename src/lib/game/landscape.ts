import { BIOMES, CANVAS_H, CANVAS_W, CENTER, REGION_H, REGION_W, hash, randomFor, regionAt, regionInfo, type Vec } from "./realm";

const TILE = 128;
const TILE_BITS = 9; // 512-pixel, toroidally blended source textures
const MASK = (1 << TILE_BITS) - 1;
const col = (n: number) => Math.floor((n + REGION_W / 2) / REGION_W);
const row = (n: number) => Math.floor((n + REGION_H / 2) / REGION_H);
const mod = (n: number, d: number) => n - Math.round(n / d) * d;
const bend = (n: number) => 26 * Math.sin(n * .0081) + 9 * Math.sin(n * .0203);

type Ctx = CanvasRenderingContext2D;
interface Piece extends Vec { sprite: number; scale: number; flip: boolean }

function source(path: string) {
  const img = new Image();
  img.src = `/eternia/${path}`;
  return img;
}

function texture(img: HTMLImageElement) {
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = 512;
  const ctx = sheet.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  return new Uint32Array(ctx.getImageData(0, 0, 512, 512).data.buffer);
}

export function glow(ctx: Ctx, x: number, y: number, radius: number, color: string) {
  const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
  fill.addColorStop(0, color); fill.addColorStop(1, "transparent");
  ctx.fillStyle = fill;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

const sets = [
  [0, 1, 2, 2, 3, 5, 10, 14], [13, 3, 7, 13, 5, 6], [11, 3, 7, 7, 11, 6], [15, 3, 15, 5, 12, 6],
];
const landmark = [
  [0,-244,-115,1.16],[1,-126,-196,.9],[0,104,-180,.92],[3,168,-116,1.04],[7,196,-112,1],
  [1,294,-146,1.2],[0,-264,163,1.21],[14,242,151,1.1],[2,71,185,1],[5,-196,125,.86],
  [3,-223,-75,.86],[7,-187,-103,.91],[5,258,94,.84],[1,310,92,.9],[8,-95,125,1.2],
];

/** A rolling cache of generated chunks. Everything is sampled in world coordinates,
 * including edge noise, so visiting the same spot from either side yields the same image. */
export class Landscape {
  private seed: number;
  private sources = Array.from({ length: 5 }, (_, i) => source(`floor${i}.webp`));
  private sheets: Uint32Array[] = [];
  private decor = source("decor.png");
  private tiles = new Map<string, { image: HTMLCanvasElement; props: Piece[] }>();

  constructor(seed: number) { this.seed = seed; }

  private bake(tx: number, ty: number) {
    const image = document.createElement("canvas");
    image.width = image.height = TILE;
    const ctx = image.getContext("2d")!;
    const base = ctx.createImageData(TILE, TILE);
    const pixels = new Uint32Array(base.data.buffer);
    const x0 = tx * TILE, y0 = ty * TILE;
    const random = randomFor(tx, ty, this.seed + 421);
    const regionX = col(x0), regionY = row(y0);
    const keys: number[] = [];
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) keys.push(regionInfo(regionX + i, regionY + j, this.seed).biome);
    const side = Array.from({ length: TILE }, (_, i) => bend(x0 + i));
    const widths = Array.from({ length: TILE }, (_, i) => 24 + 6 * Math.sin((x0 + i) / 24));
    const offset = this.seed & MASK;
    for (let j = 0; j < TILE; j++) {
      const y = y0 + j;
      const drift = bend(y);
      const texY = ((y + offset) & MASK) << TILE_BITS;
      const roadY = Math.abs(mod(y, 539));
      for (let i = 0; i < TILE; i++) {
        const x = x0 + i;
        const fringe = (hash(x >> 3, y >> 3, this.seed) - .5) * 14 + (hash(x >> 1, y >> 1, this.seed + 6) - .5) * 7;
        const gx = col(x - drift * .65 + fringe) - regionX;
        const gy = row(y - side[i] * .58 + fringe) - regionY;
        const biome = keys[(gy + 1) * 3 + gx + 1];
        const road = Math.abs(mod(x - drift, 650)) < 24 + fringe || (roadY < 78 && Math.abs(mod(y + side[i], 539)) < widths[i] + fringe);
        const pos = texY + ((x + offset) & MASK);
        let color = this.sheets[biome][pos];
        if (road) {
          const stone = this.sheets[4][pos];
          color = biome === 0 ? stone : 0xff000000 | ((color & 0xfefefe) >>> 1) + ((stone & 0xfefefe) >>> 1);
        }
        pixels[j * TILE + i] = color;
      }
    }
    ctx.putImageData(base, 0, 0);
    const props: Piece[] = [];
    for (let i = 0; i < 4; i++) {
      const x = Math.floor(x0 + random() * TILE), y = Math.floor(y0 + random() * TILE);
      const biome = regionInfo(col(x), row(y), this.seed).biome;
      let sprite: number;
      let scale = .66 + random() * .43;
      if (!i && (Math.abs(x) > 340 || Math.abs(y) > 210)) {
        if (Math.abs(mod(x - bend(y), 650)) < 64 || Math.abs(mod(y + bend(x), 539)) < 61) continue;
        sprite = sets[biome][Math.floor(random() * sets[biome].length)];
        if (sprite < 2) scale += .12;
      } else {
        if (biome && i > 1 && random() < .65) continue;
        const small = [[4, 8, 9, 6, 9], [8, 6, 5, 6, 8], [7, 11, 11, 6, 6], [8, 12, 5, 8, 15]];
        sprite = small[biome][Math.floor(random() * 5)];
        if (biome) scale *= sprite === 11 || sprite === 12 ? .53 : .75;
        if (sprite === 6) scale *= .76;
      }
      props.push({ x, y, sprite, scale, flip: random() > .5 });
    }
    for (const [sprite, x, y, scale] of landmark) {
      if (Math.floor(x / TILE) === tx && Math.floor(y / TILE) === ty) props.push({ sprite, x, y, scale, flip: false });
    }
    if (this.tiles.size > 112) this.tiles.delete(this.tiles.keys().next().value!);
    const chunk = { image, props };
    this.tiles.set(`${tx},${ty}`, chunk);
    return chunk;
  }

  private drawPiece(ctx: Ctx, piece: Piece, p: Vec, time: number, effects: boolean) {
    const { x, y, sprite, flip } = piece;
    const size = Math.round(64 * piece.scale);
    if (Math.abs(x - p.x) > CENTER.x + size || Math.abs(y - p.y) > CENTER.y + size) return;
    const sx = (sprite % 4) * 128, sy = Math.floor(sprite / 4) * 128;
    const overlap = (sprite < 4 || sprite >= 13) && Math.abs(x - p.x) < size * .68 && Math.abs(y - p.y) < size * .93;
    if (flip || overlap) ctx.save();
    if (overlap) ctx.globalAlpha = .58;
    if (flip) { ctx.translate(x, y); ctx.scale(-1, 1); }
    ctx.drawImage(this.decor, sx, sy, 128, 128, (flip ? 0 : x) - size, (flip ? 0 : y) - size, size * 2, size * 2);
    if (flip || overlap) ctx.restore();
    if (!effects) return;
    if (sprite === 7) {
      const f = Math.sin(11 * time + x) * Math.sin(time * 6 + y);
      ctx.globalCompositeOperation = "lighter";
      glow(ctx, x, y, 42 + f * 6, "#ff762080");
      ctx.fillStyle = "#ffb858";
      for (let i = 0; i < 3; i++) {
        const h = (time * 18 + Math.abs(x) + i * 7) % 22;
        ctx.fillRect(Math.round(x + Math.sin(h * .68 + i) * 4), Math.round(y - h), 1, 2);
      }
      ctx.globalCompositeOperation = "source-over";
    } else if (sprite === 5 || sprite === 8 || sprite === 15) {
      glow(ctx, x, y, sprite === 8 ? 21 : 35, sprite === 8 ? "#2795f555" : "#8955ff61");
    }
  }

  draw(ctx: Ctx, player: Vec, time: number, effects: boolean) {
    const x0 = Math.round(player.x) - CENTER.x, y0 = Math.round(player.y) - CENTER.y;
    if (!this.sheets.length && this.sources.every(img => img.complete && img.naturalWidth === 512)) this.sheets = this.sources.map(texture);
    if (this.sheets.length !== 5) {
      const { x, y } = regionAt(player);
      ctx.fillStyle = BIOMES[regionInfo(x, y, this.seed).biome].ground;
      ctx.fillRect(x0, y0, CANVAS_W, CANVAS_H);
      return;
    }
    const props: Piece[] = [];
    for (let ty = Math.floor((y0 - 80) / TILE); ty <= Math.floor((y0 + CANVAS_H + 80) / TILE); ty++) {
      for (let tx = Math.floor((x0 - 80) / TILE); tx <= Math.floor((x0 + CANVAS_W + 80) / TILE); tx++) {
        const chunk = this.tiles.get(`${tx},${ty}`) ?? this.bake(tx, ty);
        ctx.drawImage(chunk.image, tx * TILE, ty * TILE);
        props.push(...chunk.props);
      }
    }
    if (this.decor.naturalWidth) {
      props.sort((a, b) => a.y - b.y);
      for (const prop of props) this.drawPiece(ctx, prop, player, time, effects);
    }
    if (effects) {
      const x = Math.floor(x0 / 84), y = Math.floor(y0 / 84);
      for (let i = x; i <= x + 8; i++) for (let j = y; j <= y + 5; j++) {
        const n = hash(i, j, this.seed), a = n * 11 + time * .93;
        if (Math.cos(a) < -.1) continue;
        const px = Math.round(i * 84 + n * 83 + Math.cos(time + i) * 5), py = Math.round(j * 84 + ((n * 97) % 1) * 83 - Math.sin(a) * 8);
        ctx.globalAlpha = .4 + .55 * Math.cos(a);
        glow(ctx, px, py, 7, n > .5 ? "#fff089c4" : "#7edfffe8");
        ctx.fillStyle = n > .5 ? "#fff7bc" : "#afefff";
        ctx.fillRect(px, py, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }
}
