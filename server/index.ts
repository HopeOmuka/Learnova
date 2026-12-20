import express from 'express';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb, db, dbPath } from './db.js';
import { api } from './routes.js';
import { securityHeaders } from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const clientDist = path.resolve(projectRoot, 'dist/client');
const port = Number(process.env.PORT || 4000);

initDb();

const app = express();
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());

// Minimal structured request log for the API (static assets are skipped).
app.use('/api', (req, res, next) => {
  const started = performance.now();
  res.on('finish', () => {
    if (req.path === '/health') return;
    const ms = (performance.now() - started).toFixed(1);
    console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`);
  });
  next();
});

app.use('/api', api);

app.get('/api', (_req, res) => {
  res.json({ name: 'Learnova API', ok: true, db: dbPath });
});

if (fs.existsSync(clientDist)) {
  // Hashed assets can be cached; index.html must not be, or the browser keeps
  // loading an old bundle after a rebuild.
  app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.type('html').send(`<!doctype html><html><body style="font-family:system-ui;padding:2rem;line-height:1.5;background:#0b1020;color:#e8eefc"><h1>Learnova API running</h1><p>The frontend build was not found. In development, run <code>npm run dev</code>. For production, run <code>npm run build</code> then <code>npm start</code>.</p><p>DB: ${dbPath}</p></body></html>`);
  });
}

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  // Malformed JSON is a client error, not a server crash.
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large' });
  }
  res.status(500).json({ error: 'Internal server error', detail: String(err?.message || err) });
});

const server = app.listen(port, () => {
  console.log(`Learnova running at http://localhost:${port}`);
  console.log(`Local database: ${dbPath}`);
});

// Close the HTTP server and the database cleanly on Ctrl+C or a service stop,
// so the SQLite WAL is checkpointed instead of being left mid-write.
let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received: shutting down.`);
  server.close(() => {
    try {
      db.close();
    } catch {
      // already closed
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
