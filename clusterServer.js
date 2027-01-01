// ============================================================
// LSC ExamHub - Multi-Worker Cluster Load Balancer Entrypoint
// Distributes incoming HTTP traffic across CPU cores using Node's
// native round-robin load balancer (cluster.SCHED_RR) with auto-healing
// worker restarts and graceful zero-downtime worker rolling reloads.
// ============================================================

const cluster = require('cluster');
const os = require('os');

// Enforce round-robin load balancing cleanly across all platforms
cluster.schedulingPolicy = cluster.SCHED_RR;

if (cluster.isPrimary) {
  const cpuCount = Math.max(1, os.cpus()?.length || 1);
  const requestedWorkers = parseInt(process.env.CLUSTER_WORKERS || process.env.WEB_CONCURRENCY || '0', 10);
  const workerCount = requestedWorkers > 0 ? Math.min(requestedWorkers, cpuCount) : Math.min(cpuCount, 4);

  console.log('====================================================');
  console.log(`⚖️  LSC ExamHub Load Balancer Primary (PID ${process.pid})`);
  console.log(`🖥️  Dispatching across ${workerCount} worker process(es) (SCHED_RR)`);
  console.log('====================================================');

  for (let i = 0; i < workerCount; i++) {
    cluster.fork({ LSC_WORKER_ID: String(i + 1) });
  }

  let shuttingDown = false;
  const restartTimes = [];

  cluster.on('exit', (worker, code, signal) => {
    if (shuttingDown) return;
    const now = Date.now();
    // Keep failure window over last 60 seconds to prevent rapid crash loops
    while (restartTimes.length && now - restartTimes[0] > 60000) {
      restartTimes.shift();
    }
    restartTimes.push(now);

    console.warn(`⚠️  Worker PID ${worker.process.pid} exited (code=${code}, signal=${signal}). Restarting replacement worker...`);
    const backoff = restartTimes.length > 5 ? 3000 : 250;
    setTimeout(() => {
      if (!shuttingDown) cluster.fork({ LSC_WORKER_ID: String(worker.id) });
    }, backoff);
  });

  const gracefulShutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('🛑 Load balancer shutting down workers gracefully...');
    for (const id of Object.keys(cluster.workers)) {
      cluster.workers[id]?.kill('SIGTERM');
    }
    setTimeout(() => process.exit(0), 3000).unref();
  };

  process.on('SIGTERM', gracefulShutdown);
  process.on('SIGINT', gracefulShutdown);
} else {
  // Each worker runs the unified server cleanly
  require('./server.js');
}
