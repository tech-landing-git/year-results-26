import { Leaderboard, LeaderboardKind, Person, YearResults, YearResultsResponse } from './model';

/** Демо-сценарии прототипа (по сценариям spec.md). */
export type Scenario =
  | 'buyer'
  | 'companyAdmin'
  | 'companyAdminSmall'
  | 'supplier'
  | 'buyerEmpty'
  | 'guest'
  | 'unpublished';

export const SCENARIOS: { id: Scenario; label: string; hint: string }[] = [
  { id: 'buyer', label: 'Закупщик', hint: 'Личные итоги по запросам, где он Ответственный' },
  { id: 'companyAdmin', label: 'Админ компании', hint: 'РОЗ: итоги по всей компании + процентиль и топ-3' },
  {
    id: 'companyAdminSmall',
    label: 'Админ, маленькая команда',
    hint: '2 закупщика (< 3 в рейтинге), не в топ-10 %, равенство в рейтинге',
  },
  { id: 'supplier', label: 'Поставщик', hint: 'Все метрики 0, кроме чатов; подарков нет' },
  { id: 'buyerEmpty', label: 'Пустой год', hint: 'Закупщик без запросов: процент успеха null, рекордсменов нет' },
  { id: 'guest', label: 'Гость', hint: 'Нет компании — редирект на /home' },
  { id: 'unpublished', label: 'Снято (404)', hint: 'Страница снята с публикации' },
];

const YEAR = 2026;

// ---------- Сотрудники компании (для рейтингов) ----------

interface RosterRow {
  person: Person;
  /** #2 по запросам, где сотрудник — Ответственный. */
  published: number;
  /** #8, null — нет подведенных итогов. */
  successRate: number | null;
  /** Сообщения в чатах по запросам компании. */
  messages: number;
}

const p = (fullName: string): Person => ({ fullName, avatarUrl: null });

const vectorRoster: RosterRow[] = [
  { person: p('Миронова Анна Сергеевна'), published: 128, successRate: 78.4, messages: 1964 },
  { person: p('Белов Дмитрий Игоревич'), published: 311, successRate: 64.0, messages: 5120 },
  { person: p('Гуляева Дарья Андреевна'), published: 274, successRate: 81.9, messages: 7342 },
  { person: p('Ковалев Павел Олегович'), published: 274, successRate: 70.5, messages: 2210 },
  { person: p('Абрамова Екатерина Викторовна'), published: 196, successRate: 81.9, messages: 3388 },
  { person: p('Новиков Сергей Петрович'), published: 402, successRate: 59.3, messages: 980 },
  { person: p('Ершова Марина Алексеевна'), published: 157, successRate: null, messages: 6004 },
];

const smallRoster: RosterRow[] = [
  { person: p('Яковлев Илья Романович'), published: 14, successRate: 50.0, messages: 212 },
  { person: p('Андреев Глеб Сергеевич'), published: 9, successRate: 66.7, messages: 212 },
];

/**
 * Топ-3 по правилам spec.md: по убыванию значения, равенство — по алфавиту ФИО,
 * участников < 3 — все. Сотрудники без значения (процент успеха = null) в рейтинг не попадают.
 */
function buildLeaderboards(roster: RosterRow[]): Leaderboard[] {
  const pick: Record<LeaderboardKind, (r: RosterRow) => number | null> = {
    byTenders: (r) => r.published,
    bySuccess: (r) => r.successRate,
    mostTalkative: (r) => r.messages,
  };
  return (Object.keys(pick) as LeaderboardKind[]).map((kind) => ({
    kind,
    entries: roster
      .map((r) => ({ person: r.person, value: pick[kind](r) }))
      .filter((e): e is { person: Person; value: number } => e.value !== null)
      .sort((a, b) => b.value - a.value || a.person.fullName.localeCompare(b.person.fullName, 'ru'))
      .slice(0, 3),
  }));
}

// ---------- Сценарии ----------

const buyer: YearResults = {
  year: YEAR,
  audience: 'buyer',
  scope: 'personal',
  identity: { kind: 'person', person: p('Миронова Анна Сергеевна') },
  tenders: { published: 128, tradingMinutes: 774_144 },
  offers: {
    total: 870,
    average: 6.8,
    uniqueSuppliers: 342,
    mostPopular: {
      title: 'Поставка металлопроката для строительства логистического центра «Восток» в Казани',
      value: 47,
      href: '/tenders/vostok-kazan',
    },
  },
  outcome: { winnersSelected: 64, successRate: 78.4 },
  money: {
    gmvRub: 1_284_567_900,
    largestTender: {
      title: 'Закупка серверного оборудования и СХД для резервного ЦОД',
      value: 312_400_000,
      href: '/tenders/backup-dc',
    },
  },
  communication: { chats: 215, messages: 1_964, words: 23_871 },
  promo: { personalGifts: 3, companyGifts: 41 },
  admin: null,
};

const companyAdmin: YearResults = {
  year: YEAR,
  audience: 'companyAdmin',
  scope: 'company',
  identity: { kind: 'company', company: { brandName: 'ООО «Вектор»', logoUrl: null } },
  tenders: { published: 1_742, tradingMinutes: 10_512_330 },
  offers: {
    total: 9_233,
    average: 5.3,
    uniqueSuppliers: 2_918,
    mostPopular: {
      title: 'Оказание услуг по комплексной уборке офисных и складских помещений на 2027 год',
      value: 93,
      href: '/tenders/cleaning-2027',
    },
  },
  outcome: { winnersSelected: 486, successRate: 71.2 },
  money: {
    gmvRub: 18_906_250_000,
    largestTender: {
      title: 'Строительство производственного корпуса №3 под ключ',
      value: 2_150_000_000,
      href: '/tenders/corp-3',
    },
  },
  communication: { chats: 3_918, messages: 41_207, words: 498_330 },
  promo: { personalGifts: 2, companyGifts: 41 },
  admin: {
    populationSize: 4_316,
    percentile: [
      { dimension: 'successRate', companyValue: 71.2, share: 8.4 },
      { dimension: 'published', companyValue: 1_742, share: 3.1 },
      { dimension: 'gmv', companyValue: 18_906_250_000, share: 12.7 },
    ],
    leaderboards: buildLeaderboards(vectorRoster),
  },
};

const companyAdminSmall: YearResults = {
  year: YEAR,
  audience: 'companyAdmin',
  scope: 'company',
  identity: { kind: 'company', company: { brandName: 'ИП Яковлев «СтройСнаб»', logoUrl: null } },
  tenders: { published: 23, tradingMinutes: 98_460 },
  offers: {
    total: 61,
    average: 2.9,
    uniqueSuppliers: 37,
    mostPopular: { title: 'Цемент М500, 40 т', value: 9, href: '/tenders/cement-m500' },
  },
  outcome: { winnersSelected: 11, successRate: 56.5 },
  money: {
    gmvRub: 7_640_000,
    largestTender: {
      title: 'Арматура А500С, партия на II квартал',
      value: 2_480_000,
      href: '/tenders/rebar-q2',
    },
  },
  communication: { chats: 31, messages: 424, words: 3_109 },
  promo: { personalGifts: 0, companyGifts: 1 },
  admin: {
    populationSize: 4_316,
    percentile: [
      { dimension: 'successRate', companyValue: 56.5, share: 47.9 },
      { dimension: 'published', companyValue: 23, share: 61.2 },
      { dimension: 'gmv', companyValue: 7_640_000, share: 72.4 },
    ],
    leaderboards: buildLeaderboards(smallRoster),
  },
};

const supplier: YearResults = {
  year: YEAR,
  audience: 'supplier',
  scope: 'personal',
  identity: { kind: 'person', person: p('Соколов Артем Валерьевич') },
  tenders: { published: 0, tradingMinutes: 0 },
  offers: { total: 0, average: 0, uniqueSuppliers: 0, mostPopular: null },
  outcome: { winnersSelected: 0, successRate: null },
  money: { gmvRub: 0, largestTender: null },
  communication: { chats: 58, messages: 0, words: 0 },
  promo: null,
  admin: null,
};

const buyerEmpty: YearResults = {
  ...supplier,
  audience: 'buyer',
  identity: { kind: 'person', person: p('Ершова Марина Алексеевна') },
  communication: { chats: 0, messages: 0, words: 0 },
  promo: { personalGifts: 1, companyGifts: 41 },
};

export const MOCK_RESPONSES: Record<Scenario, YearResultsResponse> = {
  buyer: { status: 'ok', data: buyer },
  companyAdmin: { status: 'ok', data: companyAdmin },
  companyAdminSmall: { status: 'ok', data: companyAdminSmall },
  supplier: { status: 'ok', data: supplier },
  buyerEmpty: { status: 'ok', data: buyerEmpty },
  guest: { status: 'redirect', to: '/home' },
  unpublished: { status: 'unpublished' },
};
