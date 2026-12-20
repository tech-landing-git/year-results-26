import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  Injectable,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { initials } from './format';
import { PixelSnow, SNOW_BACK, SNOW_FRONT } from './cover/pixel-snow';

/** Глобальный флаг прототипа: показывать ли под значениями ссылку на метрику и формулу. */
@Injectable({ providedIn: 'root' })
export class SpecNotes {
  readonly visible = signal(false);
}

/** Карточка = одна смысловая группа данных. */
@Component({
  selector: 'bz-card',
  template: `
    <div class="card-glass" aria-hidden="true"><div class="card-glass-bg"></div></div>
    <header class="card-head">
      <h2>{{ title() }}</h2>
      @if (badge() && notes.visible()) {
        <span class="badge">{{ badge() }}</span>
      }
    </header>
    @if (lead()) {
      <p class="lead">{{ lead() }}</p>
    }
    <div class="card-rule" aria-hidden="true"></div>
    <div class="card-body"><ng-content /></div>
    <div class="card-shine" aria-hidden="true"></div>
  `,
  host: { class: 'card', '[class.wide]': 'wide()', '[class.accent]': 'accent()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Card {
  readonly notes = inject(SpecNotes);
  readonly title = input.required<string>();
  readonly lead = input<string>();
  readonly badge = input<string>();
  readonly wide = input(false);
  readonly accent = input(false);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    const document = inject(DOCUMENT);
    afterNextRender(() => {
      const win = document.defaultView;
      if (!win) return;
      const reduced = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced || !win.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

      // Skip 3D tilt for .accent cards (rank/team admin results on snow scene).
      // The larger wide cards + internal .grid-3 + clip-path + scene overflow: hidden
      // cause clipping on hover (rotate/scale pushes outside bounds). Other cards OK.
      if (host.classList.contains('accent')) return;

      destroyRef.onDestroy(setupCardTilt(host));
    });
  }
}

/** Одно значение внутри карточки: подпись, значение, необязательная ремарка и ссылка на спеку. */
@Component({
  selector: 'bz-stat',
  template: `
    <div class="stat-label">{{ label() }}</div>
    <div class="stat-value" [class.muted]="value() === null">{{ value() ?? '—' }}</div>
    @if (caption()) {
      <div class="stat-caption">{{ caption() }}</div>
    }
    @if (notes.visible() && (ref() || formula())) {
      <div class="spec-note">
        @if (ref()) {
          <b>{{ ref() }}</b>
        }
        {{ formula() }}
      </div>
    }
  `,
  host: { class: 'stat', '[class.big]': 'big()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Stat {
  readonly notes = inject(SpecNotes);
  readonly label = input.required<string>();
  readonly value = input.required<string | null>();
  readonly caption = input<string | null>();
  readonly ref = input<string>();
  readonly formula = input<string>();
  readonly big = input(false);
}

/** Аватар или логотип; без картинки — инициалы. */
@Component({
  selector: 'bz-avatar',
  template: `
    @if (src()) {
      <img [src]="src()" [alt]="name()" />
    } @else {
      {{ letters() }}
    }
  `,
  host: { class: 'avatar', '[class.square]': 'square()', '[style.--size.px]': 'size()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly src = input<string | null>(null);
  readonly square = input(false);
  readonly size = input(40);
  readonly letters = computed(() => initials(this.name()));
}

/**
 * Экран: секция на высоту окна, прокрутка «прилипает» к экранам по одному.
 * `name` уходит в data-screen — по нему экрану задается свой фон и анимации.
 * Класс `active` — экран пересекает середину окна (т. е. он сейчас главный): хук для анимаций появления.
 *
 * `scene="village"` — долина → задний снег → карточки → рамка → передний снег.
 * Параллакс только у рамки.
 * `scene="fireworks"` — площадь → задний снег → фейерверки → карточки → персонажи → передний снег.
 * Параллакс от курсора у фейерверков и персонажей, фон стоит.
 * `scene="room"` — комната → задний снег → ёлка → карточки → персонажи → передний снег.
 * Параллакс от курсора у ёлки и персонажей, фон стоит.
 * `scene="snow"` — зимний пейзаж (админ: среди заказчиков / топ-3) → снег → карточки.
 * Параллакс от курсора и прокрутки у фона.
 * `scene="finale"` — фон первого экрана (город) → анимированная ёлка;
 * поздравление — стеклянная плашка по центру. Параллакс у ёлки.
 * Снег — на каждом экране, те же пресеты, что на обложке.
 */
@Component({
  selector: 'bz-screen',
  imports: [PixelSnow],
  template: `
    @if (scene() === 'village') {
      <img class="layer far" src="assets/retro/village-L2.webp" alt="" draggable="false" />
    }
    @if (scene() === 'fireworks') {
      <img class="layer far" src="assets/retro/3-bg.webp" alt="" draggable="false" />
      <img class="layer fireworks" src="assets/retro/3-fireworks.webp" alt="" draggable="false" />
    }
    @if (scene() === 'room') {
      <img class="layer far" src="assets/retro/room-bg.webp" alt="" draggable="false" />
      <img class="tree" src="assets/retro/room-tree.webp" alt="" draggable="false" />
    }
    @if (scene() === 'snow') {
      <img class="layer far" src="assets/retro/snow-bg.webp" alt="" draggable="false" />
    }
    @if (scene() === 'finale') {
      <img class="layer far" src="assets/retro/cover.webp" alt="" draggable="false" />
      <video class="tree" src="assets/retro/tree.webm" autoplay muted loop playsinline aria-hidden="true"></video>
    }
    <bz-pixel-snow class="snow-back" [layer]="back" />
    <div class="screen-inner">
      <ng-content />
    </div>
    @if (scene() === 'village') {
      <img class="layer near" src="assets/retro/village-L1.webp" alt="" draggable="false" />
    }
    @if (scene() === 'fireworks') {
      <img class="layer chars" src="assets/retro/3-char.webp" alt="" draggable="false" />
    }
    @if (scene() === 'room') {
      <img class="chars" src="assets/retro/room-chars.webp" alt="" draggable="false" />
    }
    <bz-pixel-snow class="snow-front" [layer]="front" />
  `,
  // Порядок закреплён (RESPONSIVE.md): сцены → единый layout → finale.
  // layout стоит ПОСЛЕ сцен (чтобы общие правила режима перебили слои),
  // finale — ПОСЛЕ layout (своя стад-геометрия поверх общей).
  styleUrls: [
    './village/village.scss',
    './fireworks/fireworks.scss',
    './room/room.scss',
    './scenes/snow.scss',
    './scenes/layout.scss',
    './finale/finale.scss',
  ],
  host: {
    class: 'screen',
    '[attr.data-screen]': 'name()',
    '[class.active]': 'active()',
    '[class.scene-village]': 'scene() === "village"',
    '[class.scene-fireworks]': 'scene() === "fireworks"',
    '[class.scene-room]': 'scene() === "room"',
    '[class.scene-snow]': 'scene() === "snow"',
    '[class.scene-finale]': 'scene() === "finale"',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Screen {
  readonly name = input.required<string>();
  /** '' | 'village' | 'fireworks' | 'room' | 'snow' | 'finale' — слоёная сцена; пусто — только снег. */
  readonly scene = input('');
  readonly active = signal(false);
  /** Те же пресеты, что у обложки: снегопад на каждом экране. */
  readonly back = SNOW_BACK;
  readonly front = SNOW_FRONT;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    const document = inject(DOCUMENT);
    afterNextRender(() => {
      const io = new IntersectionObserver(([e]) => this.active.set(e.isIntersecting), {
        rootMargin: '-50% 0px -50% 0px',
      });
      io.observe(host);
      destroyRef.onDestroy(() => io.disconnect());

      const win = document.defaultView;
      if (!win) return;
      const reduced = win.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // Ёлка финала — видео: зацикливаем и при «уменьшить движение» держим на первом кадре.
      const video = host.querySelector('video');
      if (video) {
        video.muted = true;
        video.defaultMuted = true;
        video.loop = true;
        if (reduced) {
          video.autoplay = false;
          video.pause();
        } else {
          video.addEventListener('ended', () => {
            video.currentTime = 0;
            void video.play().catch(() => {});
          });
          void video.play().catch(() => {});
        }
      }

      const scene = this.scene();
      if (scene !== 'village' && scene !== 'fireworks' && scene !== 'room' && scene !== 'snow' && scene !== 'finale') return;
      if (!reduced && win.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        destroyRef.onDestroy(setupPointerParallax(host, win, document));
      }
      // Низкое окно: карточный блок влезает не всегда — подгоняем его.
      destroyRef.onDestroy(fitCardWindow(host));
    });
  }
}

/**
 * 3D-tilt при наведении: карточка «продавливается» в точке курсора —
 * угол под курсором отклоняется назад, а --mx/--my ведут блик (.card-shine).
 * Работает только для мыши (подключает Card, там же проверены reduced motion
 * и hover:hover). Transform пишется inline ТОЛЬКО во время hover: в покое у
 * карточки не должно быть ни transform, ни will-change — постоянный transform
 * делает её backdrop-root, и стекло вставки (backdrop-filter) перестаёт
 * видеть сцену за карточкой (пропадает прозрачность с размытием).
 */
function setupCardTilt(host: HTMLElement): () => void {
  const MAX_TILT = 4; // reduced from 5 to minimize diagonal extension/clipping on tight snow scene bounds (rank/team cards)
  const SCALE = 1.02; // reduced from 1.03; combined with zoom in fitCardWindow prevents overflow + horiz scrollbar
  let frame = 0;
  let active = false;
  let px = 0.5;
  let py = 0.5;

  const apply = () => {
    frame = 0;
    if (!active) {
      // transform полностью снимаем: computed становится none, стекло снова
      // видит сцену; возврат анимируется transition'ом на .card.
      host.style.removeProperty('transform');
      return;
    }
    const rx = ((0.5 - py) * 2 * MAX_TILT).toFixed(2);
    const ry = ((px - 0.5) * 2 * MAX_TILT).toFixed(2);
    host.style.transform = `perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${SCALE})`;
    host.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    host.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  };
  const onEnter = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    active = true;
    if (!frame) frame = requestAnimationFrame(apply);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const r = host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    px = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
    py = Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1);
    if (!frame) frame = requestAnimationFrame(apply);
  };
  const onLeave = () => {
    active = false;
    px = 0.5;
    py = 0.5;
    if (!frame) frame = requestAnimationFrame(apply);
  };

  host.addEventListener('pointerenter', onEnter);
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerleave', onLeave);
  return () => {
    cancelAnimationFrame(frame);
    host.removeEventListener('pointerenter', onEnter);
    host.removeEventListener('pointermove', onMove);
    host.removeEventListener('pointerleave', onLeave);
    host.style.removeProperty('transform');
  };
}

/** Насколько слои догоняют курсор за кадр — то же, что у обложки. */
const PARALLAX_EASE = 0.08;

function setupPointerParallax(host: HTMLElement, win: Window, document: Document): () => void {
  const target = { x: 0, y: 0 };
  const current = { x: 0, y: 0 };
  let frame = 0;

  const tick = () => {
    current.x += (target.x - current.x) * PARALLAX_EASE;
    current.y += (target.y - current.y) * PARALLAX_EASE;
    host.style.setProperty('--mx', current.x.toFixed(4));
    host.style.setProperty('--my', current.y.toFixed(4));
    const settled =
      Math.abs(target.x - current.x) < 0.001 && Math.abs(target.y - current.y) < 0.001;
    frame = settled ? 0 : requestAnimationFrame(tick);
  };
  const kick = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const r = host.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= win.innerHeight) return;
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
  document.documentElement.addEventListener('mouseleave', onLeave);
  return () => {
    cancelAnimationFrame(frame);
    win.removeEventListener('pointermove', onMove);
    document.documentElement.removeEventListener('mouseleave', onLeave);
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Подгонка карточного блока под окно сцены. Геометрия окна и режимы —
 * scenes/layout.scss (RESPONSIVE.md); здесь только zoom-подгонка переполнения.
 * На низких/узких окнах контент
 * (у админа rank+team ~550px) выше окна, и overflow:auto обрезает карточки,
 * показывая внутренний скролл. Вместо обрезки весь блок (.card-row)
 * масштабируется zoom'ом до доступной высоты: без обрезки, без скролла,
 * пропорции и левый край (выравнивание логотипа по раме) сохраняются.
 * Ширина — 100%: у zoom-элемента проценты считаются от контейнера в его
 * ЛОКАЛЬНЫХ (zoom-ированных) координатах, поэтому 100% — это ровно вся
 * ширина окна на экране. Старая «компенсация» 100/zoom % делала блок в
 * 1/zoom раза шире окна, и align-items: center уносил левый край за
 * границу (обрезка карточек, например у rank/team на 801–859px).
 *
 * Учтён hover-scale(1.03) + rotate карточек (tilt): z рассчитывается с запасом,
 * чтобы даже при hover'е ничего не обрезалось overflow:hidden на .screen
 * и overflow:auto на .screen-inner. На других экранах (3 карточки) обычно
 * влезает без zoom'а — там всё ок.
 *
 * На мобильных окно не абсолютное (position: relative, overflow: visible) —
 * там блок и так не обрезается, подгонку не применяем.
 */
function fitCardWindow(host: HTMLElement): () => void {
  const win = host.querySelector<HTMLElement>('.screen-inner');
  const row = win?.querySelector<HTMLElement>('.card-row');
  if (!win || !row) return () => {};
  const view = host.ownerDocument.defaultView;

  const fit = () => {
    const cs = getComputedStyle(win);
    if (cs.position !== 'absolute' || cs.overflowY === 'visible') {
      row.style.zoom = '';
      row.style.width = '';
      return;
    }
    // Снимаем zoom, меряем естественную высоту, возвращаем, если нужно.
    row.style.zoom = '';
    row.style.width = '';
    const need = row.scrollHeight;
    const have = win.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const HOVER_SCALE = 1.05; // slightly larger than 1.03 to account for rotateX/Y bounding-box growth + rotation (prevents right/bottom clipping + horiz scrollbar on zoomed snow screen)
    if (need * HOVER_SCALE <= have + 4) return;
    // 0.5 — нижний порог: ниже текст становится нелепым, остаётся скролл.
    const z = Math.max(0.5, (have - 6) / (need * HOVER_SCALE));
    row.style.zoom = z.toFixed(3);
    // 100% — вся ширина окна (см. про локальные координаты zoom'а в doc'е).
    row.style.width = '100%';
  };

  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(win);
  ro.observe(row);
  view?.addEventListener('resize', fit);
  return () => {
    ro.disconnect();
    view?.removeEventListener('resize', fit);
    row.style.zoom = '';
    row.style.width = '';
  };
}
