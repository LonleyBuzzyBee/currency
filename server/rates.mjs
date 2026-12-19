import { currency, currencies, dateRange, validRate } from './currencies.mjs';
const upstream = 'https://api.frankfurter.dev/v2/rates';
export function createRates(cache, fetcher = fetch) {
  async function query(params, base, quote) {
    const url = new URL(upstream);
    for (const [key, val] of Object.entries(params)) url.searchParams.set(key, val);
    const response = await fetcher(url, { signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' }, redirect: 'error' });
    if (!response.ok) throw new Error('Provider unavailable');
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Unexpected provider response');
    const valid = rows.filter(row => validRate(row, base, quote)).map(({ date, base, quote, rate }) => ({ date, base, quote, rate }));
    if (!valid.length) throw new Error('No rates returned');
    return valid;
  }
  return {
    latest(base) {
      if (!currency(base)) throw new Error('Unsupported base');
      return cache.get('latest:' + base, async () => {
        const rows = await query({ base, quotes: Object.keys(currencies).filter(c => c !== base).join(',') }, base);
        const byQuote = new Map();
        for (const row of rows) if (!byQuote.has(row.quote) || byQuote.get(row.quote).date < row.date) byQuote.set(row.quote, row);
        return [...byQuote.values()];
      });
    },
    history(base, quote, days) {
      if (!currency(base) || !currency(quote) || base === quote || ![7, 30, 90, 365].includes(days)) throw new Error('Invalid pair or range');
      const { from, to } = dateRange(days);
      return cache.get(['history', base, quote, days, to].join(':'), async () => {
        const rows = await query({ base, quotes: quote, from, to }, base, quote);
        return [...new Map(rows.filter(row => row.date >= from && row.date <= to).map(row => [row.date, row])).values()].sort((a, b) => a.date.localeCompare(b.date));
      });
    }
  };
}
