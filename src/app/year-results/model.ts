/**
 * Контракт данных страницы «Итоги года» 2026.
 * Источник: openspec/changes/year-results-2026/specs/year-end-results/spec.md
 * Номера (#N) — номера метрик из design.md, раздел «Метрики».
 *
 * Данные сгруппированы по смыслу — каждая группа = одна карточка на странице.
 */

/**
 * Кто смотрит страницу.
 * - buyer — закупщик (сотрудник компании-Организатора): личные итоги по запросам,
 *   где он Ответственный.
 * - companyAdmin — администратор компании (роль РОЗ, «полный доступ и аудит»):
 *   итоги по всем запросам компании + процентиль и топ-3 закупщиков.
 *   Это админ компании-клиента, не администратор площадки.
 * - supplier — поставщик (только прямой переход): нули, кроме чатов.
 */
export type Audience = 'buyer' | 'companyAdmin' | 'supplier';

export interface Person {
  fullName: string;
  avatarUrl: string | null;
}

export interface Company {
  brandName: string;
  logoUrl: string | null;
}

/** Запрос-«рекордсмен» (#1, #6). При равенстве — самый ранний по дате публикации. */
export interface TenderHighlight {
  title: string;
  /** #1 — кол-во КП на последнем этапе; #6 — сумма заказа последнего этапа, RUB. */
  value: number;
  /** Страница запроса. */
  href: string;
}

/** Идентичность: закупщику — он сам, админу — компания. */
export type Identity = { kind: 'person'; person: Person } | { kind: 'company'; company: Company };

/** Группа «Торги»: сколько и как долго. */
export interface TendersGroup {
  /** #2 — опубликовано запросов (дата публикации ≥ 01.01.<год>). */
  published: number;
  /** #11 — суммарная длительность приема предложений, минуты (без запросов без дедлайна). */
  tradingMinutes: number;
}

/** Группа «Предложения»: объем обработанной информации. */
export interface OffersGroup {
  /** #13 — всего КП (на последнем этапе). */
  total: number;
  /** #4 — среднее кол-во КП на завершенный запрос. */
  average: number;
  /** #12 — уникальные поставщики, подававшие КП (все этапы). */
  uniqueSuppliers: number;
  /** #1 — самый популярный тендер. */
  mostPopular: TenderHighlight | null;
}

/** Группа «Результат»: чем закончились торги. */
export interface OutcomeGroup {
  /** #3 — выбрано победителей (уникальные поставщики, winner = 1). */
  winnersSelected: number;
  /** #8 — процент успеха, 1 знак; null — нет запросов с подведенными итогами. */
  successRate: number | null;
}

/** Группа «Деньги». */
export interface MoneyGroup {
  /** #5 = #9 — объем торгов / GMV, RUB (валюта сконвертирована по курсу площадки). */
  gmvRub: number;
  /** #6 — самый крупный тендер. */
  largestTender: TenderHighlight | null;
}

/** Группа «Общение». */
export interface CommunicationGroup {
  /** #7 — чаты, где пользователь отправил ≥ 1 сообщение. */
  chats: number;
  /** #10 — сообщения пользователя в чатах по его запросам. */
  messages: number;
  /** #10 — слова в этих сообщениях. */
  words: number;
}

/** Группа «Акции» (#14): подарки в летней + зимней акциях за год. */
export interface PromoGroup {
  /** Личный разрез — подарки пользователя. */
  personalGifts: number;
  /** Корпоративный разрез — подарки всех сотрудников компании. */
  companyGifts: number;
}

/** Размерности процентиля. */
export type PercentileDimension = 'successRate' | 'published' | 'gmv';

export interface PercentileItem {
  dimension: PercentileDimension;
  /** Значение компании по размерности (null — не рассчитано, напр. процент успеха без итогов). */
  companyValue: number | null;
  /**
   * Доля (%) компаний-Организаторов с ≥ 1 запросом в окне, у которых значение не ниже
   * значения компании. 1 знак. ≤ 10 → «Вы в топ-10 % заказчиков Bidzaar».
   */
  share: number | null;
}

export type LeaderboardKind = 'byTenders' | 'bySuccess' | 'mostTalkative';

export interface LeaderboardEntry {
  person: Person;
  value: number;
}

/** Рейтинг: до 3 мест, по убыванию; равенство — по алфавиту ФИО. */
export interface Leaderboard {
  kind: LeaderboardKind;
  entries: LeaderboardEntry[];
}

/** Только для администратора компании (РОЗ). */
export interface AdminGroup {
  /** Размер референтной популяции (компании-Организаторы с ≥ 1 запросом в окне). */
  populationSize: number;
  percentile: PercentileItem[];
  /** Топ-3 закупщиков компании — обязательный блок админской версии (Д. Гуляева). */
  leaderboards: Leaderboard[];
}

export interface YearResults {
  /** Год цикла — параметр, а не системная дата. */
  year: number;
  audience: Audience;
  /** Охват: закупщику — личные итоги, админу — по всей компании. */
  scope: 'personal' | 'company';
  identity: Identity;
  tenders: TendersGroup;
  offers: OffersGroup;
  outcome: OutcomeGroup;
  money: MoneyGroup;
  communication: CommunicationGroup;
  /** null — поставщик: подарки в акциях есть только у закупщиков. */
  promo: PromoGroup | null;
  /** Есть только у companyAdmin. */
  admin: AdminGroup | null;
}

/** Ответ источника данных. */
export type YearResultsResponse =
  | { status: 'ok'; data: YearResults }
  /** Страница снята с публикации — 404. */
  | { status: 'unpublished' }
  /** Гость / пользователь без компании — редирект на /home. */
  | { status: 'redirect'; to: string };
