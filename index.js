require('dotenv').config();

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const kvittoRouter = require('./src/routes/kvitto');
const rapportRouter = require('./src/routes/rapport');

const app = express();
const PORT = process.env.PORT || 3001;

app.set('trust proxy', 1);

// ---------------------------------------------------------------------------
// CORS — tillåt Pikto-domäner och localhost
// ---------------------------------------------------------------------------
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim())
  : null;

app.use(
  cors({
    origin: allowedOrigins
      ? (origin, callback) => {
          const isLocalhost =
            !origin ||
            origin.startsWith('http://localhost') ||
            origin.startsWith('http://127.0.0.1');
          if (isLocalhost || allowedOrigins.includes(origin)) {
            callback(null, true);
          } else {
            callback(new Error(`CORS: origin ${origin} not allowed`));
          }
        }
      : '*',
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  })
);

app.use(express.json({ limit: '25mb' }));

app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'För många förfrågningar, försök igen om en minut.' },
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
app.use('/api/kvitto', limiter, kvittoRouter);
app.use('/api/rapport', limiter, rapportRouter);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint hittades inte.' });
});

app.use((err, _req, res, _next) => {
  console.error('[FEL]', err.message);
  res.status(err.status || 500).json({ error: err.message || 'Internt serverfel.' });
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`Bokföring API körs på port ${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn('VARNING: ANTHROPIC_API_KEY saknas!');
  }
});

module.exports = app;
