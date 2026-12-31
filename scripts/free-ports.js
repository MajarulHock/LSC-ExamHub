// ============================================================
// LSC ExamHub - Port Freeing Helper Script
// Automatically frees ports 3000 and 5000 before dev/start
// ============================================================

const { execSync } = require('child_process');

function freePort(port) {
  try {
    if (process.platform === 'win32') {
      const output = execSync(`netstat -ano -p tcp | findstr :${port}`, { stdio: ['pipe', 'pipe', 'ignore'] }).toString();
      const lines = output.split('\n');
      const pids = new Set();
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        // Look for: TCP 0.0.0.0:5000 0.0.0.0:0 LISTENING 1234
        if (parts.length >= 5 && parts[1].endsWith(`:${port}`) && parts[3] === 'LISTENING') {
          pids.add(parts[4]);
        }
      }
      for (const pid of pids) {
        if (pid && pid !== '0' && pid !== String(process.pid)) {
          console.log(`[PORT CLEANER] Freeing port ${port} (killing PID ${pid})...`);
          try {
            execSync(`taskkill /F /PID ${pid} /T`, { stdio: 'ignore' });
          } catch {
            // Process may have already exited
          }
        }
      }
    } else {
      execSync(`lsof -ti:${port} | xargs kill -9 2>/dev/null || true`, { stdio: 'ignore' });
    }
  } catch {
    // Port not in use, nothing to kill
  }
}

freePort(3000);
freePort(5000);
console.log('✅ Ports 3000 and 5000 are ready.');
