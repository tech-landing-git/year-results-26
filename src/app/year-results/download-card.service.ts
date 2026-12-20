import { DOCUMENT, Injectable, inject } from '@angular/core';
import { YearResults } from './model';
import { cardVars } from './card-vars';

const W = 1500;
const COLS = 3;
const MARGIN = 48;
const GAP = 22;
const CARD_W = Math.floor((W - MARGIN * 2 - GAP * (COLS - 1)) / COLS);
const HEADER = 620;
const FOOTER = 150;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

interface Line {
  label: string;
  value: string;
  accent?: boolean;
  /** Название запроса: до 3 строк, без обрезки в одну. */
  wrap?: boolean;
}

interface Block {
  title: string;
  lines: Line[];
  tall?: boolean;
}

interface Palette {
  night950: string;
  night800: string;
  lavender100: string;
  lavender300: string;
  lavender500: string;
  brandPink: string;
  neonRose: string;
  neonPink: string;
  gold: string;
  snow: string;
  lavender200: string;
}

/**
 * «Скачать итоги»: один PNG со всеми карточками страницы, по 3 в ряд.
 * Ширина 1500, по 3 карточки в ряд. Высота считается по числу блоков.
 */
@Injectable({ providedIn: 'root' })
export class DownloadCardService {
  private readonly document = inject(DOCUMENT);

  async createUrl(data: YearResults): Promise<string> {
    return URL.createObjectURL(await this.render(data));
  }

  fileName(data: YearResults): string {
    return `bidzaar-itogi-${data.year}.png`;
  }

  async render(data: YearResults): Promise<Blob> {
    const blocks = collectBlocks(data);
    const cardH = (b: Block) =>
      b.lines.some((line) => line.wrap) ? 292 : b.tall || b.lines.length > 2 ? 330 : 248;
    const rows = Math.max(1, Math.ceil(blocks.length / COLS));
    let gridH = 0;
    for (let r = 0; r < rows; r++) {
      const slice = blocks.slice(r * COLS, r * COLS + COLS);
      gridH += Math.max(...slice.map(cardH)) + GAP;
    }
    const H = HEADER + gridH + FOOTER;

    const canvas = this.document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    const css = getComputedStyle(this.document.documentElement);
    const token = (name: string) => css.getPropertyValue(name).trim();
    const palette: Palette = {
      night950: token('--rt-night-950') || '#12052e',
      night800: token('--rt-night-800') || '#2a1458',
      lavender100: token('--rt-lavender-100') || '#f3e8ff',
      lavender300: token('--rt-lavender-300') || '#c4b5fd',
      lavender500: token('--rt-lavender-500') || '#8b5cf6',
      brandPink: token('--rt-brand-pink') || '#ff2d95',
      neonRose: token('--rt-neon-rose') || '#ff4d9a',
      neonPink: token('--rt-neon-pink') || '#ff5ad5',
      gold: token('--rt-gold') || token('--rt-note') || '#f5c542',
      snow: token('--rt-snow') || '#ffffff',
      lavender200: token('--rt-lavender-200') || '#ddd6fe',
    };

    await this.document.fonts.ready;
    const [city, fireworks, titleArt, logo] = await Promise.all([
      loadImage('assets/retro/cover.webp'),
      loadImage('assets/retro/3-fireworks.webp'),
      loadImage('assets/retro/ny-title.webp'),
      loadImage('assets/retro/bdz-logo.webp'),
    ]);

    {
      const s = H / (city.height * 0.85);
      ctx.drawImage(city, (W - city.width * s) / 2, 0, city.width * s, city.height * s);
    }
    coverFit(ctx, fireworks, 0, 0, W, Math.min(H, 900), 'top');

    const titleW = 820;
    const titleH = (titleW * titleArt.height) / titleArt.width;
    ctx.drawImage(titleArt, (W - titleW) / 2, 48, titleW, titleH);

    const name =
      data.identity.kind === 'person' ? data.identity.person.fullName : data.identity.company.brandName;
    const nameY = 48 + titleH + 56;
    ctx.textAlign = 'center';
    ctx.font = font(700, 40);
    ctx.fillStyle = 'rgba(18, 5, 46, 0.9)';
    ctx.fillText(fit(ctx, name, W - 160), W / 2 + 3, nameY + 3);
    ctx.fillStyle = palette.lavender100;
    ctx.fillText(fit(ctx, name, W - 160), W / 2, nameY);

    const scope = data.scope === 'company' ? 'Год вашей компании с Bidzaar' : 'Ваш год с Bidzaar';
    ctx.font = font(800, 28);
    ctx.fillStyle = 'rgba(18, 5, 46, 0.9)';
    ctx.fillText(scope, W / 2 + 2, nameY + 48);
    ctx.fillStyle = palette.neonRose;
    ctx.fillText(scope, W / 2, nameY + 46);

    const top10 = data.admin?.percentile.some((item) => item.share !== null && item.share <= 10) ?? false;
    if (top10) {
      ctx.font = font(700, 24);
      ctx.fillStyle = 'rgba(18, 5, 46, 0.9)';
      ctx.fillText('Вы в топ-10 % заказчиков Bidzaar', W / 2 + 2, nameY + 92);
      ctx.fillStyle = palette.gold;
      ctx.fillText('Вы в топ-10 % заказчиков Bidzaar', W / 2, nameY + 90);
    }

    let y = HEADER;
    for (let r = 0; r < rows; r++) {
      const slice = blocks.slice(r * COLS, r * COLS + COLS);
      const rowH = Math.max(...slice.map(cardH));
      slice.forEach((block, i) => {
        const x = MARGIN + i * (CARD_W + GAP);
        this.drawCard(ctx, x, y, CARD_W, rowH, block, palette);
      });
      y += rowH + GAP;
    }

    const rand = seeded(data.year);
    for (let i = 0; i < 220; i++) {
      const size = rand() < 0.7 ? 3 + Math.round(rand()) : 5 + Math.round(rand() * 2);
      ctx.fillStyle = rand() < 0.5 ? rgba(palette.snow, 0.45 + rand() * 0.4) : rgba(palette.lavender200, 0.35 + rand() * 0.4);
      ctx.fillRect(Math.round(rand() * W), Math.round(rand() * H), size, size);
    }

    const logoW = 220;
    const logoH = (logoW * logo.height) / logo.width;
    ctx.drawImage(logo, (W - logoW) / 2, H - logoH - 36, logoW, logoH);

    return new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png'),
    );
  }

  private drawCard(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    block: Block,
    c: Palette,
  ): void {
    ctx.fillStyle = rgba(c.night950, 0.55);
    ctx.fillRect(x + 6, y + 6, w, h);
    ctx.fillStyle = rgba(c.night800, 0.88);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = rgba(c.lavender500, 0.1);
    for (let gx = x + 12; gx < x + w; gx += 12) ctx.fillRect(gx, y, 1, h);
    for (let gy = y + 12; gy < y + h; gy += 12) ctx.fillRect(x, gy, w, 1);
    ctx.strokeStyle = rgba(c.lavender500, 0.7);
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.fillStyle = rgba(c.lavender100, 0.16);
    ctx.fillRect(x + 1, y + 1, w - 2, 2);
    ctx.fillRect(x + 1, y + 1, 2, h - 2);

    const padX = 28;
    ctx.textAlign = 'left';
    ctx.font = font(800, 22);
    ctx.fillStyle = c.lavender100;
    ctx.fillText(fit(ctx, block.title, w - padX * 2), x + padX, y + 40);

    const lineH = block.tall ? 88 : 78;
    block.lines.forEach((line, i) => {
      const ly = y + 86 + i * lineH;
      const labelMax = w - padX * 2 - 16;
      ctx.fillStyle = line.accent ? c.brandPink : c.lavender500;
      ctx.fillRect(x + padX, ly - 12, 8, 8);
      ctx.font = font(600, 15);
      ctx.fillStyle = c.lavender300;
      const labelLines = line.wrap
        ? wrapText(ctx, line.label.toUpperCase(), labelMax, 3)
        : [fit(ctx, line.label.toUpperCase(), labelMax)];
      labelLines.forEach((text, li) => ctx.fillText(text, x + padX + 16, ly + li * 18));
      const valueX = x + padX + 16;
      const valueY = ly + Math.max(labelLines.length, 1) * 18 + 32;
      ctx.font = font(800, block.tall ? 22 : 30);
      const value = fit(ctx, line.value, w - padX - (valueX - x) - 20);
      ctx.fillStyle = rgba(c.night950, 0.9);
      ctx.fillText(value, valueX + 2, valueY + 2);
      ctx.fillStyle = line.accent ? c.neonPink : c.neonRose;
      ctx.fillText(value, valueX, valueY);
    });
  }
}

function collectBlocks(data: YearResults): Block[] {
  const v = cardVars(data);
  const blocks: Block[] = [];
  const active = data.audience !== 'supplier' && (data.tenders.published > 0 || data.offers.total > 0);

  if (!active && data.audience === 'supplier') {
    blocks.push({
      title: 'Итоги по закупкам',
      lines: [{ label: 'Для организаторов', value: 'Проводите закупки на Bidzaar', accent: true }],
    });
  }
  if (!active && data.audience !== 'supplier') {
    blocks.push({
      title: 'Пока нет запросов',
      lines: [{ label: 'Завершённых запросов нет', value: String(data.year), accent: true }],
    });
  }

  if (active) {
    blocks.push({
      title: 'События этого года',
      lines: [
        { label: 'Опубликовано запросов', value: v.published, accent: true },
        { label: 'Сколько длились торги', value: v.tradingDuration },
      ],
    });
    blocks.push({
      title: 'Вам есть из кого выбирать',
      lines: [
        { label: 'Вот столько было КП', value: v.offersTotal, accent: true },
        { label: 'В среднем на запрос', value: v.offersAverage },
        { label: 'Уникальных компаний', value: v.uniqueSuppliers },
      ],
    });
    blocks.push({
      title: 'В центре внимания',
      lines: v.popular
        ? [
            { label: v.popular.title, value: `${v.popular.offers} КП`, accent: true, wrap: true },
          ]
        : [{ label: 'Нет запросов за год', value: '—', accent: true }],
    });
    blocks.push({
      title: 'Успешные успехи',
      lines: [
        { label: 'Процент успеха', value: v.successRate ?? '—', accent: true },
        { label: 'Счастливых поставщиков', value: v.winners },
      ],
    });
    blocks.push({
      title: 'Самый крупный тендер',
      lines: v.largest
        ? [{ label: v.largest.title, value: v.largest.amountShort, accent: true, wrap: true }]
        : [{ label: 'Нет запросов за год', value: '—', accent: true }],
    });
    blocks.push({
      title: 'А что по деньгам?',
      lines: [{ label: 'Оборот торгов', value: v.gmvShort, accent: true }],
    });
  }

  for (const item of v.percentile) {
    blocks.push({
      title: item.title,
      lines: [
        { label: item.top10 ? 'Вы в топ-10 %' : 'Значение компании', value: item.value, accent: true },
        { label: 'Доля компаний ≥ вашего', value: item.share },
      ],
    });
  }

  if (blocks.length === 0) {
    blocks.push({
      title: 'Итоги года',
      lines: [{ label: 'Данных за год нет', value: String(data.year), accent: true }],
    });
  }
  return blocks;
}

const font = (weight: number, size: number) => `${weight} ${size}px ${FONT}`;

function rgba(hexOrRgba: string, alpha: number): string {
  if (hexOrRgba.startsWith('rgba') || hexOrRgba.startsWith('rgb')) return hexOrRgba;
  let h = hexOrRgba.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return `rgba(255,255,255,${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function coverFit(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  align: 'center' | 'top' = 'center',
): void {
  const s = Math.max(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, x + (w - dw) / 2, align === 'top' ? y : y + (h - dh) / 2, dw, dh);
}

/** Перенос по словам, не больше maxLines. Хвост последней строки — с многоточием. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, max: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let index = 0;
  while (index < words.length && lines.length < maxLines) {
    let line = words[index] ?? '';
    index += 1;
    while (index < words.length && ctx.measureText(`${line} ${words[index]}`).width <= max) {
      line += ` ${words[index]}`;
      index += 1;
    }
    if (lines.length === maxLines - 1 && index < words.length) {
      line = fit(ctx, `${line} ${words.slice(index).join(' ')}`, max);
      index = words.length;
    } else if (ctx.measureText(line).width > max) {
      line = fit(ctx, line, max);
    }
    lines.push(line);
  }
  return lines;
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

function seeded(seed: number): () => number {
  let s = seed || 2026;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(src));
    img.src = src;
  });
}
