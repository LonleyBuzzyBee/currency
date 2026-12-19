import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDown, ArrowDownUp, ArrowLeftRight, ArrowRight, ArrowUp, ChevronDown, Download, ExternalLink, Globe2, RefreshCw, Star, X } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type Currency = { code: string; name: string };
type Rate = { date: string; base: string; quote: string; rate: number };
type Envelope = { data: Rate[]; fetchedAt: string; stale: boolean };
type Saved = { id: string; amount: number; result: number; base: string; quote: string; rate: number; date: string };
type Load<T> = { data: T | null; loading: boolean; error: string };
const initialCurrencies: Currency[] = [
  ['USD', 'US Dollar'], ['EUR', 'Euro'], ['GBP', 'British Pound'], ['JPY', 'Japanese Yen'], ['CHF', 'Swiss Franc'],
  ['CAD', 'Canadian Dollar'], ['AUD', 'Australian Dollar'], ['NZD', 'New Zealand Dollar'], ['CNY', 'Chinese Yuan'],
  ['KRW', 'South Korean Won'], ['INR', 'Indian Rupee'], ['SGD', 'Singapore Dollar'], ['HKD', 'Hong Kong Dollar'],
  ['AED', 'UAE Dirham'], ['MXN', 'Mexican Peso'], ['BRL', 'Brazilian Real'], ['SEK', 'Swedish Krona'],
  ['NOK', 'Norwegian Krone'], ['DKK', 'Danish Krone'], ['PLN', 'Polish Zloty'], ['ZAR', 'South African Rand'],
  ['THB', 'Thai Baht'], ['TRY', 'Turkish Lira'], ['ILS', 'Israeli Shekel']
].map(([code, name]) => ({ code, name }));
const ranges = [{ days: 7, label: '1W' }, { days: 30, label: '1M' }, { days: 90, label: '3M' }, { days: 365, label: '1Y' }];
const defaultWatch = ['EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD'];
const formatter = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 6 });
const rateNumber = (n: number) => formatter.format(n);
const displayDate = (s: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(s + 'T00:00:00Z'));
const dateFromMs = (n: number) => new Date(n).toISOString().slice(0, 10);
const shortDate = (s: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(s + 'T00:00:00Z'));
const money = (n: number, code: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: code, currencyDisplay: 'code', maximumFractionDigits: 4 }).format(n);
const percentage = (n: number) => (n > 0 ? '+' : '') + n.toFixed(2) + '%';
const validCode = (x: unknown): x is string => typeof x === 'string' && initialCurrencies.some(c => c.code === x);
function localRead<T>(key: string, fallback: T, valid: (input: unknown) => input is T): T {
  try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null'); return valid(value) ? value : fallback; } catch { return fallback; }
}
function localWrite(key: string, data: unknown) { try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* App still works without persistence. */ } }
function isWatch(x: unknown): x is string[] { return Array.isArray(x) && x.length <= 24 && x.every(validCode); }
function isSaved(x: unknown): x is Saved[] {
  return Array.isArray(x) && x.length <= 30 && x.every(item => item && typeof item.id === 'string' && validCode(item.base) && validCode(item.quote) && Number.isFinite(item.amount) && Number.isFinite(item.result) && Number.isFinite(item.rate) && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isFinite(Date.parse(item.date)));
}
function useApi<T>(path: string, refresh: number): Load<T> {
  const key = path + '|' + refresh;
  const [state, setState] = useState<Load<T> & { key: string }>({ key, data: null, loading: true, error: '' });
  useEffect(() => {
    const controller = new AbortController();
    setState({ key, data: null, loading: true, error: '' });
    fetch(path, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Could not load rates.');
        return response.json() as Promise<T>;
      })
      .then(data => { if (!controller.signal.aborted) setState({ key, data, loading: false, error: '' }); })
      .catch((e: Error) => { if (!controller.signal.aborted) setState({ key, data: null, loading: false, error: e.message }); });
    return () => controller.abort();
  }, [path, key]);
  return state.key === key ? state : { data: null, loading: true, error: '' };
}
function CurrencySelect({ label, value, onChange, currencies, exclude }: { label: string; value: string; onChange: (value: string) => void; currencies: Currency[]; exclude?: string }) {
  return <label className="currency-select"><span>{label}</span><div><select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>{currencies.filter(c => c.code !== exclude).map(c => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}</select><ChevronDown size={15} aria-hidden /></div></label>;
}
function Status({ loading, error, retry, empty }: { loading: boolean; error: string; retry: () => void; empty?: string }) {
  return <div className="status-state" role={error ? 'alert' : 'status'}>
    {loading ? <><RefreshCw className="spin" size={22} /><p>Loading reference rates…</p></> : error ? <><p>{error}</p><button className="plain-button" onClick={retry}><RefreshCw size={15} /> Try again</button></> : <p>{empty ?? 'No observations for this range.'}</p>}
  </div>;
}
function exportCsv(rows: Rate[]) {
  // Only provider-validated date, ISO currency codes and numeric values are exported.
  const csv = ['date,base,quote,rate', ...rows.map(r => [r.date, r.base, r.quote, r.rate].join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = rows.length ? rows[0].base + '-' + rows[0].quote + '-history.csv' : 'rates.csv';
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function App() {
  const [base, setBase] = useState('USD');
  const [quote, setQuote] = useState('EUR');
  const [days, setDays] = useState(30);
  const [refresh, setRefresh] = useState(0);
  const [amount, setAmount] = useState('1000');
  const [watch, setWatch] = useState(() => localRead('currency-lens-watch', defaultWatch, isWatch));
  const [saved, setSaved] = useState(() => localRead<Saved[]>('currency-lens-history', [], isSaved));
  const [addCurrency, setAddCurrency] = useState('');
  const [message, setMessage] = useState('');
  const retry = () => setRefresh(n => n + 1);
  const currencyResponse = useApi<Currency[]>('/api/currencies', 0);
  const currencies = currencyResponse.data || initialCurrencies;
  const latest = useApi<Envelope>('/api/rates?base=' + base, refresh);
  const history = useApi<Envelope>('/api/history?' + new URLSearchParams({ base, quote, days: String(days) }), refresh);
  // Guard against the previous response appearing for a newly selected currency pair.
  const latestRows = latest.data?.data.filter(r => r.base === base) ?? [];
  const current = latestRows.find(r => r.quote === quote);
  const rows = history.data?.data.filter(r => r.base === base && r.quote === quote) ?? [];
  const stats = useMemo(() => {
    if (!rows.length) return null;
    const first = rows[0].rate, last = rows[rows.length - 1].rate;
    return { first, last, change: (last / first - 1) * 100, high: Math.max(...rows.map(r => r.rate)), low: Math.min(...rows.map(r => r.rate)) };
  }, [rows]);
  const name = (code: string) => currencies.find(c => c.code === code)?.name ?? code;
  const visibleWatch = [...new Set(watch)].filter(c => c !== base);
  const addable = currencies.filter(c => c.code !== base && !watch.includes(c.code));
  const val = Number(amount);
  const amountValid = amount.trim() !== '' && Number.isFinite(val) && val >= 0 && val <= 1e12;
  const result = amountValid && current ? val * current.rate : null;
  const setPairBase = (c: string) => { setMessage(''); setBase(c); if (c === quote) setQuote(base); };
  const setPairQuote = (c: string) => { setMessage(''); setQuote(c); };
  const swap = () => { setBase(quote); setQuote(base); setMessage(''); };
  function toggleWatch(code: string) {
    setWatch(old => {
      const next = old.includes(code) ? old.filter(c => c !== code) : [...old, code];
      localWrite('currency-lens-watch', next); return next;
    });
  }
  function saveConversion() {
    if (result === null || !current) return;
    const next = [{ id: crypto.randomUUID(), amount: val, result, base, quote, rate: current.rate, date: current.date }, ...saved].slice(0, 30);
    setSaved(next); localWrite('currency-lens-history', next); setMessage('Conversion saved on this device.');
  }
  const chartRows = rows.map(row => ({ ...row, timestamp: Date.parse(row.date) }));
  const currentRate = current ? rateNumber(current.rate) : '—';
  return <div className="app min-h-screen">
    <header className="topbar">
      <div className="topbar-content">
        <a className="brand" href="#overview"><span className="brand-symbol"><Activity size={23} strokeWidth={2.4} /></span><span>Currency<span className="brand-accent">Lens</span></span></a>
        <nav aria-label="Main navigation"><a href="#overview">Overview</a><a href="#watchlist">Watchlist</a><a href="#converter">Converter</a></nav>
        <div className="source-label"><span className="source-dot" /><span>Reference rates</span></div>
      </div>
    </header>
    <main id="overview" className="workspace mx-auto">
      <div className="page-heading">
        <div><h1>Market overview</h1><p>Explore exchange-rate movements across the world's currencies.</p></div>
        <button className="plain-button refresh" onClick={retry} disabled={latest.loading || history.loading}><RefreshCw size={16} className={latest.loading || history.loading ? 'spin' : ''} /> Refresh data</button>
      </div>
      <div className="market-layout">
        <section className="panel chart-panel" aria-labelledby="chart-heading">
          <div className="chart-header">
            <div className="pair-heading"><div className="pair-icon"><ArrowLeftRight size={23} /></div><div><h2 id="chart-heading">{base} <span>/</span> {quote}</h2><p>{name(base)} / {name(quote)}</p></div></div>
            <button className={'icon-button star ' + (watch.includes(quote) ? 'selected' : '')} onClick={() => toggleWatch(quote)} aria-label={watch.includes(quote) ? 'Remove ' + quote + ' from watchlist' : 'Add ' + quote + ' to watchlist'} title={watch.includes(quote) ? 'Remove from watchlist' : 'Add to watchlist'}><Star size={20} fill={watch.includes(quote) ? 'currentColor' : 'none'} /></button>
          </div>
          <div className="pair-controls"><CurrencySelect label="Base currency" value={base} currencies={currencies} onChange={setPairBase}/><button className="icon-button swap" onClick={swap} aria-label="Swap currency pair"><ArrowLeftRight size={20} /></button><CurrencySelect label="Quote currency" value={quote} currencies={currencies} exclude={base} onChange={setPairQuote}/></div>
          <div className="chart-summary">
            <div><div className="current-rate">{currentRate} <small>{quote}</small></div><div className="observation">{current ? '1 ' + base + ' · ' + displayDate(current.date) : 'Latest reference rate'}</div></div>
            {stats && <div className={'change ' + (stats.change < 0 ? 'negative' : 'positive')}>{stats.change < 0 ? <ArrowDown size={16}/> : <ArrowUp size={16}/>} {percentage(stats.change)} <span>{days}D period change</span></div>}
          </div>
          <div className="chart-tools"><div className="range-tabs" role="group" aria-label="Historical time range">{ranges.map(r => <button type="button" aria-pressed={days === r.days} key={r.days} className={days === r.days ? 'active' : ''} onClick={() => setDays(r.days)}>{r.label}</button>)}</div><button className="text-button" disabled={!rows.length} onClick={() => exportCsv(rows)}><Download size={15}/> CSV</button></div>
          <div className="chart-container" aria-label={'Historical ' + base + ' to ' + quote + ' rate chart'}>
            {history.loading || history.error || rows.length === 0 ? <Status loading={history.loading} error={history.error} retry={retry}/> : <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartRows} margin={{ top: 12, right: 12, bottom: 6, left: 0 }}>
                <defs><linearGradient id="rateFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0d826c" stopOpacity={0.17}/><stop offset="100%" stopColor="#0d826c" stopOpacity={0.01}/></linearGradient></defs>
                <CartesianGrid stroke="#e7ece9" vertical={false} strokeDasharray="3 4"/>
                <XAxis dataKey="timestamp" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={n => shortDate(dateFromMs(Number(n)))} tickLine={false} axisLine={false} minTickGap={36} tick={{ fill: '#5d6e67', fontSize: 11 }} tickMargin={11}/>
                <YAxis domain={['auto', 'auto']} width={57} tickLine={false} axisLine={false} tickFormatter={rateNumber} tick={{ fill:'#5d6e67', fontSize: 11 }} tickMargin={6}/>
                <Tooltip labelFormatter={label => displayDate(dateFromMs(Number(label)))} formatter={value => [rateNumber(Number(value)), quote + ' per ' + base]} contentStyle={{ background: '#fff', border: '1px solid #dce6df', borderRadius: 8, fontSize: 13 }}/>
                <Area type="linear" dataKey="rate" stroke="#0b826c" strokeWidth={2.3} fill="url(#rateFill)" dot={rows.length < 3} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false}/>
              </AreaChart>
            </ResponsiveContainer>}
          </div>
          <div className="chart-foot"><span>{history.data?.stale ? 'Cached historical observations · provider unavailable' : rows.length ? rows.length + ' observations · rates per 1 ' + base : 'Historical observations'}</span><a href="https://frankfurter.dev/" target="_blank" rel="noreferrer">Frankfurter <ExternalLink size={12}/></a></div>
          <div className="stats-grid">
            <div><span>Period low</span><strong>{stats ? rateNumber(stats.low) : '—'}</strong></div>
            <div><span>Period high</span><strong>{stats ? rateNumber(stats.high) : '—'}</strong></div>
            <div><span>Period start</span><strong>{stats ? rateNumber(stats.first) : '—'}</strong></div>
            <div><span>Period end</span><strong>{stats ? rateNumber(stats.last) : '—'}</strong></div>
          </div>
        </section>
        <section id="watchlist" className="panel watch-panel" aria-labelledby="watch-heading">
          <div className="watch-header"><div><h2 id="watch-heading">Market watchlist</h2><p>Against 1 {base}</p></div><Globe2 size={22} color="#668179"/></div>
          <div className="watch-labels"><span>Currency pair</span><span>Latest rate</span></div>
          <div className="watch-rows">
            {visibleWatch.length === 0 && <div className="status-state small-state"><p>Add a currency to track it here.</p></div>}
            {visibleWatch.map(code => {
              const row = latestRows.find(r => r.quote === code);
              return <div key={code} className={'watch-row ' + (code === quote ? 'current' : '')}>
                <button className="watch-pair" onClick={() => setPairQuote(code)} aria-label={'View ' + base + ' to ' + code}><span className="currency-mark">{code}</span><span><strong>{base}/{code}</strong><small>{name(code)}</small></span></button>
                <div className="watch-value"><strong>{row ? rateNumber(row.rate) : '—'}</strong><small>{row ? shortDate(row.date) : latest.loading ? 'Loading' : 'Unavailable'}</small></div>
                <button className="remove-watch" onClick={() => toggleWatch(code)} aria-label={'Remove ' + code + ' from watchlist'}><X size={15}/></button>
              </div>;
            })}
          </div>
          {latest.error && <p className="inline-error" role="alert">{latest.error}</p>}
          {latest.data?.stale && <div className="cache-warning">Showing cached observations.</div>}
          <form className="watch-add" onSubmit={e => { e.preventDefault(); if (addCurrency && addable.some(c => c.code === addCurrency)) toggleWatch(addCurrency); setAddCurrency(''); }}>
            <label className="sr-only" htmlFor="add-watch">Add currency</label><select id="add-watch" value={addCurrency} onChange={e => setAddCurrency(e.target.value)}><option value="">Add a currency</option>{addable.map(c => <option value={c.code} key={c.code}>{c.code} · {c.name}</option>)}</select><button type="submit" disabled={!addCurrency}>Add</button>
          </form>
        </section>
      </div>
      <div className="secondary-layout">
        <section id="converter" className="panel converter-panel">
          <div className="section-head"><div><h2>Currency converter</h2><p>Convert using the selected market pair.</p></div><button className="icon-button" aria-label="Swap currencies" onClick={swap}><ArrowDownUp size={20}/></button></div>
          <div className="conversion-fields"><label className="amount-field"><span>You convert</span><div><input type="number" min="0" max="1000000000000" step="any" value={amount} onChange={e => { setAmount(e.target.value); setMessage(''); }} aria-invalid={!amountValid}/><strong>{base}</strong></div></label><ArrowRight className="conversion-arrow" size={20}/><div className="amount-field"><span>Equivalent amount</span><div><output aria-live="polite">{result === null ? '—' : money(result, quote)}</output></div></div></div>
          {!amountValid && <p className="inline-error">Enter a number between 0 and 1 trillion.</p>}
          <div className="converter-foot"><span>{current ? '1 ' + base + ' = ' + currentRate + ' ' + quote : 'Rate unavailable'}{latest.data?.stale ? ' · Cached rate' : ''}</span><button className="primary-button" disabled={result === null} onClick={saveConversion}>Save conversion</button></div>
          <div className="save-message" aria-live="polite">{message}</div>
        </section>
        <section className="panel history-panel" aria-labelledby="saved-heading">
          <div className="section-head"><div><h2 id="saved-heading">Recent conversions</h2><p>Saved on this device.</p></div>{saved.length > 0 && <button className="text-button" onClick={() => { setSaved([]); localWrite('currency-lens-history', []); }}>Clear all</button>}</div>
          {saved.length ? <div className="saved-list">{saved.map(item => <div className="saved-row" key={item.id}><div><strong>{money(item.amount, item.base)} <ArrowRight size={13}/> {money(item.result, item.quote)}</strong><span>{displayDate(item.date)} · {rateNumber(item.rate)} {item.quote}/{item.base}</span></div><button className="remove-watch" aria-label="Remove saved conversion" onClick={() => { const next = saved.filter(s => s.id !== item.id); setSaved(next); localWrite('currency-lens-history', next); }}><X size={15}/></button></div>)}</div> : <div className="empty-history"><ArrowLeftRight size={26}/><p>No saved conversions yet.</p><span>Save a conversion to compare it later.</span></div>}
        </section>
      </div>
      <footer><span>Exchange rates from <a href="https://frankfurter.dev/" target="_blank" rel="noreferrer">Frankfurter</a>. Reference rates are not real-time trading quotes or guaranteed transaction prices.</span><a href="https://github.com/LonleyBuzzyBee/currency" target="_blank" rel="noreferrer">Source code <ExternalLink size={12}/></a></footer>
    </main>
  </div>;
}
