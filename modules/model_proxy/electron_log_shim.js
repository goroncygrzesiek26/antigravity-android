'use strict';

/**
 * Minimal electron-log shim for headless Node.js on Android.
 */
function fmt(level, args) {
  const ts = new Date().toISOString();
  const msg = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
  return `[${ts}] [${level}] ${msg}\n`;
}

const logger = {
  info: (...a) => process.stdout.write(fmt('INFO', a)),
  warn: (...a) => process.stderr.write(fmt('WARN', a)),
  error: (...a) => process.stderr.write(fmt('ERROR', a)),
  debug: () => {},
  verbose: () => {},
  silly: () => {},
  log: (...a) => process.stdout.write(fmt('INFO', a)),
  transports: {
    file: { level: false, resolvePathFn: null, maxSize: 0 },
    console: { level: 'info' },
  },
  initialize: () => {},
  scope: () => logger,
};
logger.default = logger;
module.exports = logger;
