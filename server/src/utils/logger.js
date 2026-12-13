// Tiny logger: timestamps every line and stays quiet during tests.
const silent = process.env.NODE_ENV === 'test';

function write(level, args) {
  if (silent) return;
  const line = `[${new Date().toISOString()}] ${level.toUpperCase()}`;
  const out = level === 'error' ? console.error : console.log;
  out(line, ...args);
}

export const logger = {
  info: (...args) => write('info', args),
  warn: (...args) => write('warn', args),
  error: (...args) => write('error', args),
};
