import { createCache } from './cache.mjs';
import { createApp } from './app.mjs';
const cache = createCache(process.env.CACHE_DB_PATH || 'data/rates.sqlite');
const server = createApp(cache).listen(Number(process.env.PORT || 3001), '0.0.0.0', () => console.log('Currency Lens API ready'));
function stop() { server.close(() => { cache.close(); process.exit(0); }); }
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
