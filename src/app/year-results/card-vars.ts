import {
  LeaderboardKind,
  PercentileDimension,
  YearResults,
} from './model';
import {
  formatDuration,
  formatInt,
  formatDecimal,
  formatMoneyShort,
  formatPercent,
  plural,
} from './format';

/**
 * Данные карточек, уже готовые к подстановке.
 * Вёрстка читает только это. При встройке в систему разработчик подменяет
 * `cardVars()` (или поля `YearResults`, из которых она собирается) — не шаблон.
 *
 * Ссылки системы — `LINKS`. Адреса запросов-рекордсменов приходят в данных (`href`).
 */
export const LINKS = {
  /** Кнопка «Создать запрос» на пустом годе. */
  createRequest: '/tenders/create',
};

export interface CardLink {
  title: string;
  href: string;
}

export interface PercentileVar {
  dimension: PercentileDimension;
  title: string;
  /** Отформатированное значение компании или «—». */
  value: string;
  top10: boolean;
  /** Доля для формулы в спеке, уже строкой. */
  share: string;
}

export interface LeaderboardVar {
  kind: LeaderboardKind;
  title: string;
  entries: { name: string; avatarUrl: string | null; score: string }[];
}

/** Числа и ссылки всех карточек одного ответа. */
export interface CardVars {
  year: number;
  createRequestHref: string;

  published: string;
  tradingDuration: string;
  /** Фраза-пояснение по шкале «часы торгов»; null — < 1 000 ч, фразы нет. */
  tradingDurationCaption: string | null;

  offersTotal: string;
  offersAverage: string;
  uniqueSuppliers: string;
  popular: (CardLink & { offers: string }) | null;

  successRate: string | null;
  /** Пояснение только на ноль (нет завершенных запросов); в обычном случае — null. */
  successCaption: string | null;
  winners: string;

  gmvShort: string;
  largest: (CardLink & { amountShort: string }) | null;

  chats: string;
  /** null — не показываем (ноль). */
  messages: string | null;
  words: string | null;

  personalGifts: string | null;
  personalGiftsCaption: string | null;
  companyGifts: string | null;
  companyGiftsCaption: string | null;

  populationSize: string | null;
  percentile: PercentileVar[];
  leaderboards: LeaderboardVar[];
}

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

const giftCaption = (n: number) => plural(n, ['подарок', 'подарка', 'подарков']);

/**
 * Шкала «часы торгов»: фраза-пояснение к «Сколько длились торги».
 * Порог — нижняя граница интервала: 1 000–1 999 ч → фраза «1 000»,
 * 2 000–2 999 ч → фраза «2 000», …, ≥ 15 000 ч → фраза «15 000».
 * Меньше 1 000 ч — фразы нет (null). Тексты — design.md,
 * раздел «Дизайн-входные: текстовки карточек».
 */
const TRADING_HOURS_CAPTIONS: readonly string[] = [
  'За это время можно 10 раз пройти сюжет GTA V. Даже соблюдая правила дорожного движения.',
  'Примерно столько человек проводит на работе за целый год. Кто-то работает, а у вас идут торги.',
  'За это время можно посмотреть все серии «Санта-Барбары» и ещё успеть обсудить сюжет с бабушкой.',
  'За это время можно совершить 20 кругосветных перелётов, если лететь со средней скоростью 200 км/ч. На Bidzaar путешествовать проще.',
  'За это время можно посмотреть «Титаник» более 1 500 раз. Джек точно выживет!',
  'За это время можно проспать два года, если спать по 8 часов в сутки. Мечта любого закупщика.',
  'За это время можно 45 раз проехать на поезде от Москвы до Владивостока и стать экспертом по ориентированию в часовых поясах',
  'За это время можно вырастить гигантский бамбук высотой 300 метров (это выше Эйфелевой башни со шпилем)',
  'Больше календарного года непрерывных торгов. Даже Земля успела сделать полный оборот вокруг Солнца.',
  'Согласно популярной теории 10 000 часов, за это время можно стать мастером своего дела. Хотя в вашем случае это уже очевидно.',
  'За это время можно приготовить 22 000 борщей. Хватит накормить небольшой город.',
  'За это время можно трижды обойти Землю пешком, если каждый день ходить по 8 часов со скоростью 10 км/ч.',
  'За это время можно провести 780 000 минутных планёрок. Но ни одна планёрка в истории человечества не длилась минуту.',
  'За это время можно выучить несколько иностранных языков. Но язык выгодных закупок вы уже освоили.',
  'За это время можно получить степень бакалавра, а потом ещё немного поработать по специальности. Или просто эффективно закупаться на Bidzaar.',
];

/** Фраза к длительности торгов по шкале «часы торгов»; < 1 000 ч — null. */
function tradingDurationCaption(minutes: number): string | null {
  const hours = minutes / 60;
  if (hours < 1000) return null;
  const idx = Math.min(Math.floor(hours / 1000) - 1, TRADING_HOURS_CAPTIONS.length - 1);
  return TRADING_HOURS_CAPTIONS[idx];
}

export function cardVars(d: YearResults): CardVars {
  const promo = d.promo;
  const admin = d.admin;
  return {
    year: d.year,
    createRequestHref: LINKS.createRequest,

    published: formatInt(d.tenders.published),
    tradingDuration: formatDuration(d.tenders.tradingMinutes),
    tradingDurationCaption: tradingDurationCaption(d.tenders.tradingMinutes),

    offersTotal: formatInt(d.offers.total),
    offersAverage: formatDecimal(d.offers.average),
    uniqueSuppliers: formatInt(d.offers.uniqueSuppliers),
    popular: d.offers.mostPopular
      ? {
          title: d.offers.mostPopular.title,
          href: d.offers.mostPopular.href,
          offers: formatInt(d.offers.mostPopular.value),
        }
      : null,

    successRate: d.outcome.successRate === null ? null : formatPercent(d.outcome.successRate),
    successCaption: d.outcome.successRate === null ? 'Пока нет завершенных запросов' : null,
    winners: formatInt(d.outcome.winnersSelected),

    gmvShort: formatMoneyShort(d.money.gmvRub),
    largest: d.money.largestTender
      ? {
          title: d.money.largestTender.title,
          href: d.money.largestTender.href,
          amountShort: formatMoneyShort(d.money.largestTender.value),
        }
      : null,

    chats: formatInt(d.communication.chats),
    messages: d.communication.messages > 0 ? formatInt(d.communication.messages) : null,
    words: d.communication.messages > 0 ? formatInt(d.communication.words) : null,

    personalGifts: promo ? formatInt(promo.personalGifts) : null,
    personalGiftsCaption: promo ? giftCaption(promo.personalGifts) : null,
    companyGifts: promo ? formatInt(promo.companyGifts) : null,
    companyGiftsCaption: promo ? giftCaption(promo.companyGifts) : null,

    populationSize: admin ? formatInt(admin.populationSize) : null,
    percentile:
      admin?.percentile.map((item) => ({
        dimension: item.dimension,
        title: DIMENSION_META[item.dimension].title,
        value: item.companyValue === null ? '—' : DIMENSION_META[item.dimension].format(item.companyValue),
        top10: item.share !== null && item.share <= 10,
        share: item.share === null ? '—' : formatPercent(item.share),
      })) ?? [],
    leaderboards:
      admin?.leaderboards.map((board) => ({
        kind: board.kind,
        title: LEADERBOARD_META[board.kind].title,
        entries: board.entries.map((e) => ({
          name: e.person.fullName,
          avatarUrl: e.person.avatarUrl,
          score: LEADERBOARD_META[board.kind].format(e.value),
        })),
      })) ?? [],
  };
}
