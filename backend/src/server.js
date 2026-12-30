import app from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/environment.js';
import { ensureDirectory } from './utils/fileSecurity.js';

const startServer = async () => {
  try {
    ensureDirectory(env.evidenceUploadDir);
    ensureDirectory(env.documentUploadDir);
    await connectDatabase();

    const server = app.listen(env.port, () => {
      console.log(
        `[SERVER] Election Check Post Backend running on http://localhost:${env.port} (${env.nodeEnv})`
      );
      console.log(`[SERVER] Health check: http://localhost:${env.port}/health`);
      console.log(`[SERVER] API base URL: http://localhost:${env.port}/api/v1`);
    });

    const shutdown = async (signal) => {
      console.log(`\n[SERVER] Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        await disconnectDatabase();
        console.log('[SERVER] Shutdown complete.');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('[SERVER] Failed to start:', err);
    process.exit(1);
  }
};

startServer();
