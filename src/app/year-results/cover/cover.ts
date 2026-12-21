import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
} from '@angular/core';
import { PixelSnow, SNOW_BACK, SNOW_FRONT } from './pixel-snow';
import { Avatar } from '../ui';
import { Audience, Identity } from '../model';

/** Насколько слои догоняют курсор за кадр (0..1): меньше — плавнее и «тяжелее». */
const PARALLAX_EASE = 0.08;

/**
 * Обложка страницы. Слои снизу вверх:
 *   фон (город) → задний снег → ёлка → заголовок, снеговик, маскот → передний снег.
 *
 * «Сцена» (.stage) повторяет пропорции картинки и масштабируется как object-fit: cover,
 * поэтому ёлка всегда стоит на темном пятне посреди площади, при любом размере окна.
 * Заголовок — поверх верхней половины ёлки, персонажи стоят в толпе по бокам
 * (точки на картинке; на узком экране прижимаются к краям окна).
 *
 * Параллакс. Каждый слой сдвигается на свою глубину (cover.scss, `$layers`):
 *  - курсор → --mx/--my от −1 до 1 (здесь, с плавным догоном), только мышь;
 *  - прокрутка → --sy от 0 до 1, пока обложка уходит с экрана (CSS scroll-driven animation).
 * При «уменьшить движение» выключено всё.
 */
@Component({
  selector: 'bz-cover',
  imports: [PixelSnow, Avatar],
  template: `
    <h1 class="sr-only">Итоги года {{ year() }}</h1>

    <!-- «Назад на главную» — слева сверху обложки, без фона (в продукте — в хедере). -->
    <button type="button" class="cover-back" (click)="goBack()">
      <svg
        class="back-arrow"
        width="14"
        height="14"
        viewBox="0 0 7 7"
        shape-rendering="crispEdges"
        aria-hidden="true"
      >
        <path d="M1 1h1v1H1zM0 2h3v1H0zM0 3h7v1H0zM0 4h3v1H0zM1 5h1v1H1z" fill="currentColor" />
      </svg>
      Назад на главную
    </button>

    <!-- Имя и видео-тайтл скрыты на обложке поставщика, пустого года и гостя. -->
    @if (!bare() && identity(); as id) {
      <div class="identity-block">
        @switch (id.kind) {
          @case ('person') {
            <bz-avatar
              [name]="id.person.fullName"
              [src]="id.person.avatarUrl"
              [size]="52"
            />
            <div class="identity-copy">
              <h2 class="identity-name">{{ id.person.fullName }}</h2>
            </div>
          }
          @case ('company') {
            <bz-avatar
              [name]="id.company.brandName"
              [src]="id.company.logoUrl"
              [size]="52"
              [square]="true"
            />
            <div class="identity-copy">
              <h2 class="identity-name">{{ id.company.brandName }}</h2>
            </div>
          }
        }
      </div>
    }

    <!-- .stage не создает свой контекст наложения: z-index ее детей сравниваются со снегом -->
    <bz-pixel-snow class="layer snow-back" [layer]="back" />

    <div class="stage">
      <picture class="layer bg">
        <img src="assets/retro/cover.webp" alt="" fetchpriority="high" />
      </picture>
      <video class="layer tree" src="assets/retro/tree.webm" autoplay muted loop playsinline aria-hidden="true"></video>
      @if (!bare()) {
        <video class="layer title" src="assets/retro/title.webm" autoplay muted loop playsinline aria-hidden="true"></video>
      }
    </div>

    <video class="layer snowman" src="assets/retro/snowman.webm" autoplay muted loop playsinline aria-hidden="true"></video>
    <video class="layer mascot" src="assets/retro/mascot.webm" autoplay muted loop playsinline aria-hidden="true"></video>

    <bz-pixel-snow class="layer snow-front" [layer]="front" />
  `,
  styleUrl: './cover.scss',
  host: { class: 'cover' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Cover {
  readonly year = input(2026);
  readonly identity = input<Identity | null>(null);
  readonly audience = input<Audience | null>(null);
  /** Поставщик, пустой год, гость: только сцена, без имени и видео-тайтла. */
  readonly bare = input(false);
  readonly back = SNOW_BACK;
  readonly front = SNOW_FRONT;

  /** «Назад на главную»: прототип без роутера — на предыдущую страницу; в продукте — на главную Bidzaar. */
  goBack(): void {
    this.document.defaultView?.history.back();
  }

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);

  constructor() {
    const win = this.document.defaultView!;
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const reduced = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.setupVideos(reduced);
      if (!reduced && win.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        destroyRef.onDestroy(this.setupPointerParallax(win));
      }
    });
  }

  private setupVideos(reduced: boolean): void {
    this.host.querySelectorAll('video').forEach((v) => {
      v.muted = true;
      v.defaultMuted = true;
      v.loop = true;
      if (reduced) {
        v.autoplay = false;
        v.pause();
        return;
      }
      v.addEventListener('ended', () => {
        v.currentTime = 0;
        void v.play().catch(() => {});
      });
      void v.play().catch(() => {});
    });
  }

  private setupPointerParallax(win: Window): () => void {
    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };
    let frame = 0;

    const tick = () => {
      current.x += (target.x - current.x) * PARALLAX_EASE;
      current.y += (target.y - current.y) * PARALLAX_EASE;
      this.host.style.setProperty('--mx', current.x.toFixed(4));
      this.host.style.setProperty('--my', current.y.toFixed(4));
      const settled = Math.abs(target.x - current.x) < 0.001 && Math.abs(target.y - current.y) < 0.001;
      frame = settled ? 0 : requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = this.host.getBoundingClientRect();
      if (r.bottom <= 0) return;
      target.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      target.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      kick();
    };
    const onLeave = () => {
      target.x = 0;
      target.y = 0;
      kick();
    };

    win.addEventListener('pointermove', onMove);
    this.document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      win.removeEventListener('pointermove', onMove);
      this.document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
