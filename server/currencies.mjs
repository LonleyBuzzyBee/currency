// Curated active currencies for a predictable portfolio demo; expand deliberately.
export const currencies = Object.freeze({
  USD: 'US Dollar', EUR: 'Euro', GBP: 'British Pound', JPY: 'Japanese Yen',
  CHF: 'Swiss Franc', CAD: 'Canadian Dollar', AUD: 'Australian Dollar', NZD: 'New Zealand Dollar',
  CNY: 'Chinese Yuan', KRW: 'South Korean Won', INR: 'Indian Rupee', SGD: 'Singapore Dollar',
  HKD: 'Hong Kong Dollar', AED: 'UAE Dirham', MXN: 'Mexican Peso', BRL: 'Brazilian Real',
  SEK: 'Swedish Krona', NOK: 'Norwegian Krone', DKK: 'Danish Krone', PLN: 'Polish Zloty',
  ZAR: 'South African Rand', THB: 'Thai Baht', TRY: 'Turkish Lira', ILS: 'Israeli Shekel'
});
export function currency(value) {
  return typeof value === 'string' && Object.hasOwn(currencies, value) ? value : null;
}
export function historyDays(value) {
  return typeof value === 'string' && ['7', '30', '90', '365'].includes(value) ? Number(value) : null;
}
export function validRate(row, base, quote) {
  if (!row || typeof row !== 'object' || row.base !== base || !currency(row.quote)) return false;
  return (!quote || row.quote === quote) && typeof row.rate === 'number' && Number.isFinite(row.rate) &&
    row.rate > 0 && typeof row.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
    !Number.isNaN(Date.parse(row.date)) && new Date(row.date).toISOString().slice(0,10) === row.date;
}
export function dateRange(days, now = new Date()) {
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return { from: start.toISOString().slice(0, 10), to: now.toISOString().slice(0, 10) };
}
