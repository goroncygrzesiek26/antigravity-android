'use strict';

/**
 * Android entrypoint for the Antigravity Add-Model loopback proxy.
 * Runs in pure Node.js (>= 22.12) without Electron.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function parseArgs(argv) {
  const out = {
    port: 50999,
    dataDir: path.join(os.homedir(), '.gemini', 'antigravity'),
    tokenFile: '',
    token: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      out.port = Number(argv[++i]) || 50999;
    } else if (arg === '--data-dir' && argv[i + 1]) {
      out.dataDir = argv[++i];
    } else if (arg === '--token-file' && argv[i + 1]) {
      out.tokenFile = argv[++i];
    } else if (arg === '--token' && argv[i + 1]) {
      out.token = argv[++i];
    }
  }
  return out;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(opts.dataDir, { recursive: true, mode: 0o700 });

  const token = /^[a-f0-9]{64}$/.test(opts.token)
    ? opts.token
    : crypto.randomBytes(32).toString('hex');
  const instance = crypto.randomUUID();

  if (opts.tokenFile) {
    fs.mkdirSync(path.dirname(opts.tokenFile), { recursive: true, mode: 0o700 });
    fs.writeFileSync(opts.tokenFile, token + '\n', { mode: 0o600 });
  }

  const { startStandaloneService } = require('./standaloneService.js');
  const service = await startStandaloneService({
    port: opts.port,
    dataDirectory: opts.dataDir,
    token,
    instance,
  });

  const actualPort = service && typeof service.port === 'number' ? service.port : opts.port;
  process.stdout.write(`MODEL_PROXY_READY port=${actualPort}\n`);

  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    try {
      if (service && typeof service.stop === 'function') {
        await service.stop();
      }
    } catch {
      // ignore shutdown errors
    }
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  process.stderr.write(`[model-proxy] Fatal: ${err && err.stack ? err.stack : String(err)}\n`);
  process.exit(1);
});
