// Point d'entrée du serveur : Express (HTTP) + Socket.IO (temps réel).
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import { config } from './config.js';
import { logger } from './utils/logger.js';
import { initStore } from './store.js';
import authRoutes from './routes/auth.routes.js';
import { createSocketServer } from './sockets/index.js';

async function main() {
  // Initialise le stockage (Prisma si DATABASE_URL, sinon mémoire).
  await initStore();

  const app = express();
  app.disable('x-powered-by');
  app.use(
    cors({
      origin: config.clientOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());

  // Route de santé (utile pour un hébergeur comme Render).
  app.get('/api/health', (_req, res) => res.json({ ok: true, storage: config.databaseUrl ? 'postgres' : 'memory' }));

  app.use('/api/auth', authRoutes);

  // Gestion centralisée des erreurs : ne divulgue jamais les détails internes.
  app.use((err, _req, res, _next) => {
    logger.error('Erreur serveur :', err.message);
    res.status(500).json({ error: 'Erreur interne du serveur.', code: 'SERVER_ERROR' });
  });

  const server = http.createServer(app);
  createSocketServer(server);

  server.listen(config.port, () => {
    logger.info(`Serveur prêt sur http://localhost:${config.port} (${config.nodeEnv}).`);
    logger.info(`Origine client autorisée : ${config.clientOrigin}`);
  });
}

main().catch((err) => {
  logger.error('Échec du démarrage :', err);
  process.exit(1);
});
