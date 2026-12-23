export async function register() {
  // Edge runtime does not expose POSIX process signals; only hook Node runtime.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { registerGracefulShutdown } = await import('./lib/lifecycle');
    registerGracefulShutdown();
  }
}
