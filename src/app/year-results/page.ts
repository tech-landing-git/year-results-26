import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  effect,
  inject,
  signal,
} from '@angular/core';
import { LeaderboardKind, PercentileDimension, YearResults, YearResultsResponse } from './model';
import { MOCK_RESPONSES, SCENARIOS, Scenario } from './mock';
import {
  formatDecimal,
  formatDuration,
  formatInt,
  formatMoneyFull,
  formatMoneyShort,
  formatPercent,
  plural,
} from './format';
import { Avatar, Card, Screen, SpecNotes, Stat } from './ui';
import { Cover } from './cover/cover';
import { cardVars } from './card-vars';
import { DownloadCardService } from './download-card.service';
import { DownloadPreview } from './download-preview';

const LEADERBOARD_META: Record<LeaderboardKind, { title: string; format: (v: number) => string }> = {
  byTenders: {
    title: 'По количеству торгов',
    format: (v) => `${formatInt(v)} ${plural(v, ['запрос', 'запроса', 'запросов'])}`,
  },
  bySuccess: { title: 'По проценту успеха', format: formatPercent },
  mostTalkative: {
    title: 'Самый общительный',
    format: (v) => `${formatInt(v)} ${plural(v, ['сообщение', 'сообщения', 'сообщений'])}`,
  },
};

const DIMENSION_META: Record<PercentileDimension, { title: string; format: (v: number) => string }> = {
  successRate: { title: 'Процент успеха', format: formatPercent },
  published: { title: 'Опубликовано запросов', format: formatInt },
  gmv: { title: 'Объем торгов', format: formatMoneyShort },
};

@Component({
  selector: 'bz-year-results-page',
  imports: [Card, Stat, Avatar, Cover, Screen, DownloadPreview],
  templateUrl: './page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearResultsPage {
  readonly notes = inject(SpecNotes);
  readonly scenarios = SCENARIOS;
  readonly scenario = signal<Scenario>(readScenarioFromUrl());
  readonly response = signal<YearResultsResponse | null>(null);

  /** Плавающая «Скачать итоги» — на средних экранах, не на обложке и не на финале. */
  readonly showDownloadFab = signal(false);
  /** «Скачать итоги»: пока PNG рисуется на canvas. */
  readonly downloading = signal(false);
  readonly preview = signal<{ url: string; fileName: string } | null>(null);
  private readonly downloader = inject(DownloadCardService);

  readonly fmt = {
    int: formatInt,
    decimal: formatDecimal,
    percent: formatPercent,
    moneyShort: formatMoneyShort,
    moneyFull: formatMoneyFull,
    duration: formatDuration,
    plural,
  };
  readonly leaderboardMeta = LEADERBOARD_META;
  readonly dimensionMeta = DIMENSION_META;
  /** Готовые числа и ссылки карточек. Шаблон читает только их. */
  readonly cardVars = cardVars;

  constructor() {
    const destroyRef = inject(DestroyRef);
    // Обложка занимает первый экран за вычетом панели сценариев.
    afterNextRender(() => {
      destroyRef.onDestroy(installSmoothScreenScroll());
      const syncFab = () => this.showDownloadFab.set(middleScreenInView());
      syncFab();
      window.addEventListener('scroll', syncFab, { passive: true });
      window.addEventListener('resize', syncFab);
      destroyRef.onDestroy(() => {
        window.removeEventListener('scroll', syncFab);
        window.removeEventListener('resize', syncFab);
      });
      const demo = document.querySelector<HTMLElement>('.demo');
      if (!demo) return;
      new ResizeObserver(() =>
        document.documentElement.style.setProperty('--demo-h', `${demo.offsetHeight}px`),
      ).observe(demo);
    });

    // Ссылка на сценарий: …/#companyAdmin
    addEventListener('hashchange', () => this.scenario.set(readScenarioFromUrl()));

    // Имитация загрузки: в продукте — HTTP GET, 404 → unpublished.
    effect((onCleanup) => {
      const id = this.scenario();
      this.response.set(null);
      const t = setTimeout(() => {
        this.response.set(structuredClone(MOCK_RESPONSES[id]));
        this.showDownloadFab.set(false);
        requestAnimationFrame(() => this.showDownloadFab.set(middleScreenInView()));
      }, 350);
      onCleanup(() => clearTimeout(t));
      history.replaceState(null, '', `#${id}`);
    });
  }

  /**
   * full — есть закупочная активность; supplier — поставщик; empty — запросов за год нет.
   * Без активности нулевые карточки не показываем, вместо них — баннер.
   */
  pageMode(d: YearResults): 'full' | 'supplier' | 'empty' {
    if (d.audience === 'supplier') return 'supplier';
    return d.tenders.published > 0 || d.offers.total > 0 ? 'full' : 'empty';
  }

  /**
   * Карточки по 3 на экран. У админа «Среди заказчиков» и «Топ-3» — один экран
   * перед «Общением». Хвост (1 или 2) — последний экран перед поздравлением.
   */
  cardScreens(d: YearResults): string[][] {
    const mode = this.pageMode(d);
    const ids: string[] = [];
    if (mode === 'full') {
      // Порядок: «Самый крупный тендер» перед «А что по деньгам?» — по просьбе.
      ids.push('tenders', 'offers', 'popular', 'outcome', 'largest', 'money');
    }
    const screens = chunk(ids, 3);
    if (mode === 'full' && d.admin) screens.push(['rank', 'team']);
    // Поставщик и пустой год — только обложка, карточек нет.
    if (mode !== 'full') return [];
    const tail: string[] = [];
    if (mode === 'full' || d.communication.chats > 0) tail.push('communication');
    if (d.promo && (mode === 'full' || d.promo.personalGifts + d.promo.companyGifts > 0)) {
      tail.push('promo');
    }
    screens.push(...chunk(tail, 3));
    return screens;
  }

  /**
   * Слоёные сцены по содержанию группы:
   * долина → площадь → админский снег (rank/team) → комната (общение / подарки).
   * У пустого года первый экран — баннер на площади.
   * Поставщик: баннер + чаты — комната.
   */
  screenScene(
    mode: 'full' | 'supplier' | 'empty',
    index: number,
    group: string[] = [],
  ): '' | 'village' | 'fireworks' | 'room' | 'snow' {
    if (group.some((id) => id === 'communication' || id === 'promo')) return 'room';
    if (group.some((id) => id === 'rank' || id === 'team')) return 'snow';
    if (mode === 'empty') return index === 0 ? 'fireworks' : '';
    if (index === 0) return 'village';
    if (index === 1) return 'fireworks';
    return '';
  }

  isTop10(share: number | null): boolean {
    return share !== null && share <= 10;
  }

  /**
   * «Скачать итоги»: рисует PNG (1080×1350) на canvas — живой снимок страницы
   * не используется, он не держит снег, анимации и прокрутку.
   */
  async download(): Promise<void> {
    const r = this.response();
    const d = r?.status === 'ok' ? r.data : null;
    if (!d || this.downloading()) return;
    this.downloading.set(true);
    try {
      const url = await this.downloader.createUrl(d);
      this.preview.set({ url, fileName: this.downloader.fileName(d) });
    } catch (e) {
      console.error('Не удалось отрисовать итоги', e);
    } finally {
      this.downloading.set(false);
    }
  }

  closePreview(): void {
    const p = this.preview();
    if (p) URL.revokeObjectURL(p.url);
    this.preview.set(null);
  }
}

/**
 * Колесо и стрелки ведут к соседнему экрану плавным заездом, а не прыжком snap.
 * Пока экран выше окна и край ещё не достигнут — прокрутка обычная.
 * При «уменьшить движение» остаётся нативный snap.
 *
 * Защита от «двойного скролла»: моток колесика — это взрыв событий (мышь:
 * 2–5 делений, тачпад: десятки за ~300 ms). Хвост того же взрыва во время
 * 780 ms заезда раньше ставился в очередь и давал «2 экрана за один моток».
 * Теперь во время заезда учитывается только новый намеренный ввод — событие
 * после паузы >= GESTURE_GAP; события ближе (хвост мотка) игнорируются.
 */
function installSmoothScreenScroll(): () => void {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return () => {};

  const html = document.documentElement;
  // Тише этого (ms) события считаются «тем же мотком» и во время заезда
  // не ставят следующий экран в очередь.
  const GESTURE_GAP = 160;
  let locked = false;
  let pending = 0;
  let lastWheelAt = 0;
  let acc = 0;
  let accTimer = 0;
  let frame = 0;

  const demoH = () => parseFloat(getComputedStyle(html).getPropertyValue('--demo-h')) || 0;
  const sections = () => [...document.querySelectorAll('bz-cover, .screen')];
  const snapTop = (el: Element) => el.getBoundingClientRect().top + window.scrollY - demoH();

  const indexAt = () => {
    const y = window.scrollY + 24;
    const tops = sections().map(snapTop);
    let i = 0;
    for (let k = 0; k < tops.length; k++) if (tops[k] <= y) i = k;
    return i;
  };

  const overflows = (el: Element, dy: number) => {
    const r = el.getBoundingClientRect();
    const top = demoH();
    if (dy > 0 && r.bottom > window.innerHeight + 12) return true;
    if (dy < 0 && r.top < top - 12) return true;
    return false;
  };

  const finish = () => {
    locked = false;
    html.style.scrollSnapType = '';
    html.style.scrollBehavior = '';
    if (!pending) return;
    const dir = pending > 0 ? 1 : -1;
    pending = 0;
    go(dir);
  };

  const go = (dir: 1 | -1) => {
    const list = sections();
    const next = list[indexAt() + dir];
    if (!next) return;
    const from = window.scrollY;
    const to = snapTop(next);
    if (Math.abs(to - from) < 2) return;
    locked = true;
    html.style.scrollSnapType = 'none';
    html.style.scrollBehavior = 'auto';
    const t0 = performance.now();
    const ms = 780;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const e = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
      window.scrollTo(0, from + (to - from) * e);
      if (p < 1) frame = requestAnimationFrame(step);
      else finish();
    };
    frame = requestAnimationFrame(step);
  };

  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey) return;
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
    if (!dy) return;
    const now = performance.now();
    // Новый ввод — после паузы; хвост того же мотка приходит чаще.
    // Обновляем ВСЕГДА (включая нативную прокрутку ниже), чтобы пауза
    // считалась от последнего события.
    const fresh = now - lastWheelAt >= GESTURE_GAP;
    lastWheelAt = now;
    const here = sections()[indexAt()];
    if (here && overflows(here, dy)) return;
    e.preventDefault();
    if (locked) {
      // Только новый намеренный ввод ставит следующий экран в очередь;
      // хвост мотка (события ближе, чем GESTURE_GAP) — нет.
      if (fresh) pending = Math.sign(dy);
      return;
    }
    acc += dy;
    window.clearTimeout(accTimer);
    accTimer = window.setTimeout(() => {
      acc = 0;
    }, 180);
    if (Math.abs(acc) < 36) return;
    const dir = acc > 0 ? 1 : -1;
    acc = 0;
    go(dir);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target as HTMLElement | null;
    if (target && target !== document.body && target !== html) return;
    const dir = e.key === 'ArrowDown' || e.key === 'PageDown' ? 1 : e.key === 'ArrowUp' || e.key === 'PageUp' ? -1 : 0;
    if (!dir || locked) return;
    const here = sections()[indexAt()];
    if (here && overflows(here, dir)) return;
    e.preventDefault();
    go(dir);
  };

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);
  return () => {
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('keydown', onKey);
    cancelAnimationFrame(frame);
    window.clearTimeout(accTimer);
    html.style.scrollSnapType = '';
    html.style.scrollBehavior = '';
  };
}

/** Середина окна на карточном экране, а не на обложке и не на финале. */
function middleScreenInView(): boolean {
  const mid = window.innerHeight * 0.45;
  const sections = document.querySelectorAll('bz-cover, bz-screen');
  for (const el of sections) {
    const r = el.getBoundingClientRect();
    if (r.top > mid || r.bottom <= mid) continue;
    if (el.tagName === 'BZ-COVER') return false;
    const name = el.getAttribute('data-screen');
    if (name === 'finale' || el.classList.contains('scene-finale')) return false;
    return true;
  }
  return false;
}

function chunk(ids: string[], size: number): string[][] {
  const screens: string[][] = [];
  for (let i = 0; i < ids.length; i += size) screens.push(ids.slice(i, i + size));
  return screens;
}

function readScenarioFromUrl(): Scenario {
  const id = location.hash.slice(1);
  return SCENARIOS.some((s) => s.id === id) ? (id as Scenario) : 'buyer';
}
