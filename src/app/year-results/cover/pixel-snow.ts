import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  OnDestroy,
  afterNextRender,
  inject,
  input,
  viewChild,
} from '@angular/core';

/**
 * Параметры слоя снега. Два пресета ниже — задний (за ёлкой) и передний (перед зрителем):
 * задний мельче, медленнее, бледнее и слабее реагирует на курсор, — так получается глубина.
 */
export interface SnowLayer {
  /** Размеры снежинок-квадратов в px (берется случайный, мелкие — чаще). */
  sizes: readonly number[];
  /** Площадь в px² на одну снежинку: меньше — гуще. */
  density: number;
  /** Скорость падения, px/кадр при 60fps: [min, max]. */
  fall: readonly [number, number];
  /** Прозрачность: [min, max]. */
  alpha: readonly [number, number];
  /** Сила реакции на курсор: 1 — как в первом прототипе. */
  reaction: number;
  /** Радиус действия порыва от курсора, px. */
  radius: number;
  /** CSS-переменная цвета снежинки. */
  color: string;
  /** Тень-ступенька справа снизу (пиксельный объем); null — без тени. */
  shade: string | null;
}

export const SNOW_BACK: SnowLayer = {
  sizes: [2, 2, 2, 4],
  density: 2400,
  fall: [0.35, 0.75],
  alpha: [0.45, 0.8],
  reaction: 0.4,
  radius: 120,
  color: '--rt-snow-back',
  shade: null,
};

export const SNOW_FRONT: SnowLayer = {
  sizes: [4, 4, 6, 6, 8, 10],
  density: 16000,
  fall: [0.9, 1.7],
  alpha: [0.85, 1],
  reaction: 1,
  radius: 170,
  color: '--rt-snow-front',
  shade: '--rt-snow-shade',
};

/** Шаг пиксельной сетки: все снежинки рисуются в узлах сетки 2px, как пиксели обложки. */
const GRID = 2;
const MAX_GUSTS = 28;
const GUST_LIFETIME_MS = 700;

interface Flake {
  x: number;
  y: number;
  size: number;
  vx: number;
  vy: number;
  fall: number;
  phase: number;
  sway: number;
  alpha: number;
}

/** След курсора: точка, где ветер толкает и закручивает снег. */
interface Gust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/**
 * Пиксельный снег на canvas, заполняет родителя (position: absolute; inset: 0).
 * Физика порывов — из первого прототипа (толчок по ходу курсора + завихрение
 * по обе стороны следа), сила умножается на `layer.reaction`.
 * Анимация на паузе, пока слой вне экрана или вкладка скрыта.
 */
@Component({
  selector: 'bz-pixel-snow',
  template: `<canvas #canvas aria-hidden="true"></canvas>`,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
    }
    canvas {
      display: block;
      image-rendering: pixelated;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PixelSnow implements OnDestroy {
  readonly layer = input.required<SnowLayer>();

  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);

  private ctx!: CanvasRenderingContext2D;
  private flakes: Flake[] = [];
  private gusts: Gust[] = [];
  private width = 0;
  private height = 0;
  private dpr = 1;
  private frame = 0;
  private last = 0;
  private running = false;
  private visible = true;
  private pointer: { x: number; y: number; t: number } | null = null;
  private reduced = false;
  private color = '#fff';
  private shade: string | null = null;
  private readonly cleanup: (() => void)[] = [];

  constructor() {
    afterNextRender(() => this.start());
  }

  private start(): void {
    const ctx = this.canvasRef().nativeElement.getContext('2d');
    if (!ctx) return;
    this.ctx = ctx;
    const win = this.document.defaultView!;
    this.reduced = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.readColors();
    this.resize();

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.host);
    this.cleanup.push(() => ro.disconnect());

    const io = new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      this.sync();
    });
    io.observe(this.host);
    this.cleanup.push(() => io.disconnect());

    this.listen(win, 'pointermove', (e) => {
      const p = e as PointerEvent;
      this.addGust(p.clientX, p.clientY);
    });
    this.listen(win, 'touchmove', (e) => {
      const t = (e as TouchEvent).touches[0];
      if (t) this.addGust(t.clientX, t.clientY);
    }, { passive: true });
    this.listen(this.document, 'pointerleave', () => (this.pointer = null));
    this.listen(this.document, 'visibilitychange', () => this.sync());

    this.sync();
  }

  /** Запускает или ставит на паузу цикл в зависимости от видимости. */
  private sync(): void {
    const should = this.visible && !this.document.hidden;
    if (should === this.running) return;
    this.running = should;
    if (should) {
      this.last = performance.now();
      this.frame = requestAnimationFrame((t) => this.loop(t));
    } else {
      cancelAnimationFrame(this.frame);
    }
  }

  private listen(target: EventTarget, type: string, fn: EventListener, opts?: AddEventListenerOptions): void {
    target.addEventListener(type, fn, opts);
    this.cleanup.push(() => target.removeEventListener(type, fn, opts));
  }

  private readColors(): void {
    const css = getComputedStyle(this.host);
    const { color, shade } = this.layer();
    this.color = css.getPropertyValue(color).trim() || '#fff';
    this.shade = shade ? css.getPropertyValue(shade).trim() || null : null;
  }

  private resize(): void {
    const canvas = this.canvasRef().nativeElement;
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    const grewDown = h > this.height;
    this.dpr = Math.min(this.document.defaultView!.devicePixelRatio || 1, 2);
    this.width = w;
    this.height = h;
    canvas.width = Math.round(w * this.dpr);
    canvas.height = Math.round(h * this.dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;

    const mobile = w < 768;
    let target = Math.round((w * h) / (this.layer().density * (mobile ? 1.35 : 1)));
    if (this.reduced) target = Math.round(target * 0.3);
    while (this.flakes.length < target) this.flakes.push(this.makeFlake(true));
    this.flakes.length = target;
    if (grewDown) for (const f of this.flakes) if (f.y > h) f.y = Math.random() * h;
  }

  private makeFlake(anywhere: boolean): Flake {
    const { sizes, fall: [fMin, fMax], alpha: [aMin, aMax] } = this.layer();
    const size = sizes[Math.floor(Math.random() * sizes.length)];
    // крупнее — быстрее, плюс немного случайности
    const k = sizes.length > 1 ? (size - Math.min(...sizes)) / (Math.max(...sizes) - Math.min(...sizes) || 1) : 0.5;
    const fall = (fMin + (fMax - fMin) * (0.7 * k + 0.3 * Math.random())) * (this.reduced ? 0.6 : 1);
    return {
      x: Math.random() * this.width,
      y: anywhere ? Math.random() * this.height : -size - Math.random() * 40,
      size,
      vx: 0,
      vy: fall,
      fall,
      phase: Math.random() * Math.PI * 2,
      sway: 0.15 + Math.random() * 0.45,
      alpha: aMin + Math.random() * (aMax - aMin),
    };
  }

  private addGust(clientX: number, clientY: number): void {
    if (this.reduced || !this.running) return;
    const rect = this.host.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const now = performance.now();
    const prev = this.pointer;
    this.pointer = { x, y, t: now };
    if (!prev) return;
    const dt = Math.max(8, now - prev.t);
    const vx = ((x - prev.x) / dt) * 16.7;
    const vy = ((y - prev.y) / dt) * 16.7;
    if (Math.hypot(vx, vy) < 0.6) return;
    this.gusts.push({ x, y, vx: clamp(vx, -60, 60), vy: clamp(vy, -60, 60), life: 1 });
    if (this.gusts.length > MAX_GUSTS) this.gusts.shift();
  }

  private loop(now: number): void {
    const dt = Math.min(3, (now - this.last) / 16.7);
    this.last = now;
    this.step(dt, now);
    this.draw();
    if (this.running) this.frame = requestAnimationFrame((t) => this.loop(t));
  }

  private step(dt: number, now: number): void {
    const decay = (dt * 16.7) / GUST_LIFETIME_MS;
    for (const g of this.gusts) g.life -= decay;
    this.gusts = this.gusts.filter((g) => g.life > 0);

    const { reaction, radius } = this.layer();
    const r2 = radius * radius;
    const time = now / 1000;

    for (const f of this.flakes) {
      for (const g of this.gusts) {
        const dx = f.x - g.x;
        const dy = f.y - g.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const d = Math.sqrt(d2) || 1;
        const falloff = Math.pow(1 - d / radius, 2) * g.life * reaction;
        const speed = Math.hypot(g.vx, g.vy);

        // 1) толчок по направлению движения курсора
        const push = 0.05 * falloff * dt;
        f.vx += g.vx * push;
        f.vy += g.vy * push;

        // 2) завихрение: по разные стороны следа — в разные стороны
        const side = Math.sign(g.vx * dy - g.vy * dx) || 1;
        const swirl = 0.022 * speed * falloff * dt * side;
        f.vx += (-dy / d) * swirl;
        f.vy += (dx / d) * swirl;
      }

      // сопротивление воздуха и возврат к спокойному падению
      f.vx *= Math.pow(0.955, dt);
      f.vy += (f.fall - f.vy) * (1 - Math.pow(0.97, dt));

      const sway = Math.sin(time * f.sway * 2 + f.phase) * f.sway * 0.6;
      f.x += (f.vx + sway) * dt;
      f.y += f.vy * dt;

      if (f.y > this.height + f.size || f.y < -80) {
        Object.assign(f, this.makeFlake(false));
      }
      if (f.x < -f.size) f.x += this.width + f.size * 2;
      else if (f.x > this.width + f.size) f.x -= this.width + f.size * 2;
    }
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    for (const f of this.flakes) {
      // привязка к пиксельной сетке — снежинка «шагает», как спрайт
      const x = Math.round(f.x / GRID) * GRID;
      const y = Math.round(f.y / GRID) * GRID;
      ctx.globalAlpha = f.alpha;
      if (this.shade && f.size >= 6) {
        const s = f.size / 2;
        ctx.fillStyle = this.shade;
        ctx.fillRect(x + s, y + s, f.size, f.size);
      }
      ctx.fillStyle = this.color;
      ctx.fillRect(x, y, f.size, f.size);
    }
    ctx.globalAlpha = 1;
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    this.running = false;
    this.cleanup.forEach((fn) => fn());
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
