import { logger } from './logger';

type ShutdownHook = () => Promise<void> | void;

const hooks = new Set<ShutdownHook>();
let registered = false;
let shuttingDown = false;

export function onShutdown(hook: ShutdownHook): () => void {
  hooks.add(hook);
  return () => {
    hooks.delete(hook);
  };
}

export function registerGracefulShutdown(): void {
  if (registered || typeof process === 'undefined' || typeof process.on !== 'function') {
    return;
  }
  registered = true;

  const handleSignal = async (signal: NodeJS.Signals) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal }, 'received shutdown signal, draining hooks');

    const tasks = Array.from(hooks).map(async (hook) => {
      try {
        await hook();
      } catch (err) {
        logger.error({ err }, 'shutdown hook failed');
      }
    });

    await Promise.allSettled(tasks);
    logger.flush();
    process.exit(0);
  };

  process.on('SIGTERM', () => {
    void handleSignal('SIGTERM');
  });
  process.on('SIGINT', () => {
    void handleSignal('SIGINT');
  });
}
