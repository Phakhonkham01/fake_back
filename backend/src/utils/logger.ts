type Level = 'debug' | 'info' | 'warn' | 'error';

const stamp = () => new Date().toISOString();

function safe(meta: unknown) {
  try {
    return typeof meta === 'string' ? meta : JSON.stringify(meta);
  } catch {
    return '[unserializable]';
  }
}

function emit(level: Level, message: string, meta?: unknown) {
  const line = `${stamp()} [${level.toUpperCase()}] ${message}`;
  const payload = meta === undefined ? '' : ` ${safe(meta)}`;
  if (level === 'error') console.error(line + payload);
  else if (level === 'warn') console.warn(line + payload);
  else console.log(line + payload);
}

export const logger = {
  debug: (m: string, meta?: unknown) => emit('debug', m, meta),
  info: (m: string, meta?: unknown) => emit('info', m, meta),
  warn: (m: string, meta?: unknown) => emit('warn', m, meta),
  error: (m: string, meta?: unknown) => emit('error', m, meta),
};
