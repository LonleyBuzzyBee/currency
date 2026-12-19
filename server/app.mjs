import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { resolve } from 'node:path';
import { currencies, currency, historyDays } from './currencies.mjs';
import { createRates } from './rates.mjs';

export function createApp(cache, fetcher = fetch) {
  const app = express();
  app.disable('x-powered-by');
  // Render terminates HTTPS at a single trusted proxy hop in production.
  if (process.env.RENDER === 'true') app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", "data:"], connectSrc: ["'self'"], objectSrc: ["'none'"], upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null } } }));
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 100, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Request limit reached. Try again in a minute.' } }));
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const rates = createRates(cache, fetcher);
  const unavailable = res => res.status(503).json({ error: 'Exchange-rate data is temporarily unavailable. Try again shortly.' });
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/api/currencies', (_req, res) => res.json(Object.entries(currencies).map(([code, name]) => ({ code, name }))));
  app.get('/api/rates', async (req, res) => {
    const base = currency(req.query.base ?? 'USD');
    if (!base) return res.status(400).json({ error: 'Choose a supported base currency.' });
    try { res.json(await rates.latest(base)); } catch { unavailable(res); }
  });
  app.get('/api/history', async (req, res) => {
    const base = currency(req.query.base);
    const quote = currency(req.query.quote);
    const days = historyDays(req.query.days);
    if (!base || !quote || base === quote || !days) return res.status(400).json({ error: 'Choose different supported currencies and a range of 7, 30, 90 or 365 days.' });
    try { res.json(await rates.history(base, quote, days)); } catch { unavailable(res); }
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }));
  app.use(express.static(resolve('dist'), { index: 'index.html' }));
  app.use((_req, res) => res.status(404).type('text/plain').send('Not found'));
  return app;
}
