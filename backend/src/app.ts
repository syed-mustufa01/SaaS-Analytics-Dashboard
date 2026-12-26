import path from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { allowedOrigins, env, isHttps } from './config/env.js';
import { pingDatabase } from './config/db.js';
import { openApiDocument } from './docs/openapi.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, unknownRoute } from './middleware/errors.js';
import { endpoints } from './routes/index.js';
import { mount } from './routes/mount.js';
import { mountStripeWebhook } from './routes/webhook.route.js';
import { recordRequest } from './utils/health.js';
import { logger } from './utils/logger.js';

const contentSecurity = {
  useDefaults: false,
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:', 'blob:'],
    fontSrc: ["'self'", 'data:'],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
  },
};

export function createApp() {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: contentSecurity, strictTransportSecurity: isHttps }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));
  app.use((_req, res, next) => {
    const started = performance.now();
    res.on('finish', () => recordRequest(performance.now() - started, res.statusCode));
    next();
  });
  app.use(compression());

  app.get('/api/health', async (_req, res) => {
    try {
      res.json({ status: 'ok', databaseMs: await pingDatabase() });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  const document = openApiDocument();
  app.get('/api/openapi.json', (_req, res) => void res.json(document));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(document, { customSiteTitle: 'Tessaly API' }));

  const api = Router();
  mountStripeWebhook(api);
  api.use(cors({ origin: allowedOrigins, credentials: true, maxAge: 600, exposedHeaders: ['Content-Disposition'] }));
  // Only the endpoints that take files as text accept large bodies.
  api.use('/sales/import', express.json({ limit: '3mb' }));
  api.use(['/account/profile', '/organization'], express.json({ limit: '600kb' }));
  api.use(express.json({ limit: '100kb' }));
  api.use(cookieParser());
  api.use(csrfProtection);
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  mount(api, endpoints);
  app.use('/api/v1', api);
  app.use('/api', unknownRoute);

  // One server for everything: the demo, the browser tests and small deployments.
  if (env.SERVE_FRONTEND_DIR) {
    const root = path.resolve(env.SERVE_FRONTEND_DIR);
    app.use('/assets', express.static(path.join(root, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(root, { index: false }));
    app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(root, 'index.html')) : next()));
  }
  app.use(unknownRoute);
  app.use(errorHandler);
  return app;
}
