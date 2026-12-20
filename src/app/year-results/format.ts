const int = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const upToTwo = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

/** 1 742 */
export const formatInt = (v: number) => int.format(Math.round(v));

/** 6,8 */
export const formatDecimal = (v: number) => oneDecimal.format(v);

/** 78,4 % */
export const formatPercent = (v: number) => `${oneDecimal.format(v)} %`;

/** 1 284 567 900 ₽ */
export const formatMoneyFull = (v: number) => `${int.format(v)} ₽`;

/** 1,28 млрд ₽ / 312,4 млн ₽ / 950 тыс ₽ */
export function formatMoneyShort(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1e9) return `${upToTwo.format(v / 1e9)} млрд ₽`;
  if (abs >= 1e6) return `${oneDecimal.format(v / 1e6).replace(/,0$/, '')} млн ₽`;
  if (abs >= 1e3) return `${int.format(v / 1e3)} тыс ₽`;
  return `${int.format(v)} ₽`;
}

/** Минуты → «N ч M мин» (формат по spec.md, #11). */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} мин`;
  return m === 0 ? `${int.format(h)} ч` : `${int.format(h)} ч ${m} мин`;
}

/** plural(5, ['запрос', 'запроса', 'запросов']) → 'запросов' */
export function plural(n: number, forms: [string, string, string]): string {
  if (!Number.isInteger(n)) return forms[1];
  const mod10 = Math.abs(n) % 10;
  const mod100 = Math.abs(n) % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

/** «Миронова Анна Сергеевна» → «МА»; «ООО «Вектор»» → «В» (орг.-правовая форма и кавычки отбрасываются). */
export function initials(name: string): string {
  const legalForms = new Set(['ООО', 'ОАО', 'ЗАО', 'ПАО', 'АО', 'ИП', 'НКО']);
  return name
    .replace(/[^\p{L}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !legalForms.has(w.toUpperCase()))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}
