// language: JavaScript (ESM), file: index.js, runtime: Node.js 22+ (Termux/Android)
// Falcon v2 — multi-account WhatsApp control panel + chat commands.
// Commands: profile | info | viewonce | delete | edit | send | stop | block |
//           schedule | away | stats | ping | help
import fs from 'node:fs';
import path from 'node:path';
import { attachConsole, log } from './src/core/logger.js';
import { manager } from './src/accounts.js';
import { startWebServer } from './web/server.js';
import { runtime } from './src/runtime.js';
import { DATA_DIR, VERSION } from './src/config.js';
import { initScheduler, stopScheduler } from './src/scheduler.js';
import { loadAutoReply } from './src/autoreply.js';
import { initCountdowns } from './src/countdown.js';

attachConsole();

const PID_FILE = path.join(DATA_DIR, 'falcon.pid');
let web = null;
let shuttingDown = false;

function acquireLock() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(PID_FILE)) {
      const oldPid = Number(String(fs.readFileSync(PID_FILE, 'utf8')).trim());
      if (oldPid && oldPid !== process.pid) {
        let alive = false;
        try {
          process.kill(oldPid, 0);
          alive = true;
        } catch (err) {
          if (err?.code === 'EPERM') alive = true;
        }
        if (alive) {
          try {
            const cmd = fs.readFileSync(`/proc/${oldPid}/cmdline`, 'utf8');
            if (cmd && !/index\.js/.test(cmd)) alive = false;
          } catch {}
        }
        if (alive) {
          log.error(`Falcon is already running (PID ${oldPid}).`);
          log.error(`Stop the running instance first: kill ${oldPid}`);
          return false;
        }
      }
    }
    fs.writeFileSync(PID_FILE, String(process.pid));
  } catch (err) {
    log.warn(`Could not write PID lock: ${err?.message || err}`);
  }
  return true;
}

function releaseLock() {
  try {
    if (!fs.existsSync(PID_FILE)) return;
    const cur = Number(String(fs.readFileSync(PID_FILE, 'utf8')).trim());
    if (cur === process.pid) fs.unlinkSync(PID_FILE);
  } catch {}
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info(`Received ${signal} — shutting down Falcon...`);
  try { stopScheduler(); } catch {}
  try { web?.server?.close?.(); } catch {}
  try { await manager.shutdown(); } catch {}
  releaseLock();
  process.exit(0);
}

process.on('unhandledRejection', (err) => {
  log.error('unhandledRejection', err?.message || err);
});
process.on('uncaughtException', (err) => {
  log.error('uncaughtException', err?.stack || err?.message || err);
});
process.on('warning', (warn) => {
  if (warn?.name === 'DeprecationWarning' || warn?.name === 'ExperimentalWarning') return;
  log.warn(warn?.message || warn);
});
process.on('SIGINT', () => { void shutdown('SIGINT'); });
process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
process.on('exit', releaseLock);

if (!acquireLock()) {
  process.exit(3);
}

log.info(`Falcon v${VERSION} — WhatsApp command tool + control panel`);
runtime.phone = null;

await manager.init();
loadAutoReply();
initCountdowns();
initScheduler({ send: (job) => manager.sendTo(job.accountId, job.chatJid, { text: job.text }) });

web = await startWebServer({ manager });
log.info('Open the dashboard URL above in your browser. It manages all linked accounts.');
log.info('To open it from another device on the same network: WA_WEB_HOST=0.0.0.0 node index.js');

export { manager, web };
