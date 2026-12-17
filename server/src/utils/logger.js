// Journalisation minimale. Aucun mot de passe ni jeton ne doit y être écrit.
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[process.env.LOG_LEVEL] || LEVELS.info;

function emit(level, args) {
  if (LEVELS[level] < threshold) return;
  const stamp = new Date().toISOString();
  // eslint-disable-next-line no-console
  console[level === 'debug' ? 'log' : level](`[${stamp}] [${level.toUpperCase()}]`, ...args);
}

export const logger = {
  debug: (...a) => emit('debug', a),
  info: (...a) => emit('info', a),
  warn: (...a) => emit('warn', a),
  error: (...a) => emit('error', a),
};
