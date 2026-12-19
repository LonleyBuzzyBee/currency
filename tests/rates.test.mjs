import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currency, historyDays, dateRange, validRate } from '../server/currencies.mjs';
import { createCache } from '../server/cache.mjs';
import { createRates } from '../server/rates.mjs';
import { createApp } from '../server/app.mjs';
const sample = { base:'USD', quote:'CNY', date:'2026-01-01', rate:7.2 };
const ok = body => new Response(JSON.stringify(body), { status:200, headers: { 'Content-Type': 'application/json' } });
test('currencies and range use strict allowlists', () => {
  assert.equal(currency('CNY'), 'CNY');
  for (const value of ['__proto__', 'usd', 'ZZZ', ['USD'], null, 'USD&quotes=KRW']) assert.equal(currency(value), null);
  assert.equal(historyDays('365'), 365);
  assert.equal(historyDays('999999'), null);
  assert.equal(historyDays(['30']), null);
  assert.deepEqual(dateRange(7, new Date('2026-01-04T08:00:00Z')), {from:'2025-12-29',to:'2026-01-04'});
});
test('provider data validation rejects wrong pair, invalid date and nonpositive rate', () => {
  assert.equal(validRate(sample, 'USD', 'CNY'), true);
  assert.equal(validRate({...sample, quote:'KRW'}, 'USD','CNY'), false);
  assert.equal(validRate({...sample, date:'2026-02-31'}, 'USD'), false);
  assert.equal(validRate({...sample, rate:Infinity}, 'USD'), false);
  assert.equal(validRate({...sample, rate:-1}, 'USD'), false);
});
test('SQLite cache reuses fresh response and marks fallback stale', async () => {
  let now = 1_000_000_000;
  const cache = createCache(':memory:', () => now);
  let loads = 0;
  const load = async () => { loads++; return [sample]; };
  const first = await cache.get('USD',load);
  const second = await cache.get('USD',load);
  assert.equal(loads,1); assert.deepEqual(first,second);
  now += 16 * 60 * 1000;
  const stale = await cache.get('USD', async () => { throw new Error('offline'); });
  assert.equal(stale.stale,true);
  now += 8 * 86400000;
  await assert.rejects(cache.get('USD', async () => { throw new Error('offline'); }));
  cache.close();
});
test('concurrent requests are deduplicated', async () => {
  const cache = createCache(':memory:');
  let calls = 0;
  const load = async () => { calls++; await new Promise(r => setTimeout(r, 15)); return [sample]; };
  await Promise.all([cache.get('x',load),cache.get('x',load),cache.get('x',load)]);
  assert.equal(calls,1);
  cache.close();
});
test('provider requests use fixed host and preserve distinct CNY and KRW rates', async () => {
  const cache = createCache(':memory:');
  const rates = createRates(cache, async url => {
    assert.equal(url.origin, 'https://api.frankfurter.dev');
    assert.equal(url.searchParams.get('base'),'USD');
    return ok([sample, {...sample,quote:'KRW',rate:1300}, {...sample,base:'EUR',rate:0.2}]);
  });
  const result = await rates.latest('USD');
  assert.equal(result.data.find(x=>x.quote==='CNY').rate,7.2);
  assert.equal(result.data.find(x=>x.quote==='KRW').rate,1300);
  assert.equal(result.data.length,2);
  cache.close();
});
test('HTTP routes reject invalid input, return validated rates, and set secure headers', async t => {
  const cache = createCache(':memory:');
  const app = createApp(cache, async () => ok([sample]));
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve => server.once('listening',resolve));
  t.after(() => { server.close(); cache.close(); });
  const url = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(url+'/api/rates?base=ZZZ')).status,400);
  assert.equal((await fetch(url+'/api/rates?base=USD&base=JPY')).status,400);
  assert.equal((await fetch(url+'/api/history?base=USD&quote=USD&days=30')).status,400);
  const response = await fetch(url+'/api/rates?base=USD');
  assert.equal(response.status,200);
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  assert.equal(response.headers.get('x-powered-by'),null);
  assert.equal((await response.json()).data[0].rate,7.2);
  assert.equal((await fetch(url+'/api/nope')).status,404);
});
