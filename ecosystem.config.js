// ============================================================
// LSC ExamHub - PM2 Cluster Load Balancer Configuration
// ============================================================

module.exports = {
  apps: [
    {
      name: 'lsc-examhub',
      script: 'server.js',
      instances: 'max',
      exec_mode: 'cluster',
      autorestart: true,
      max_memory_restart: '512M',
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
    },
  ],
};
