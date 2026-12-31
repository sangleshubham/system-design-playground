// sd-deployment.config.cjs
module.exports = {
  apps: [{
    name: 'sd-playground',
    script: 'backend/dist/server.js',
    // Match the Node 22 ABI used by better-sqlite3; never resolve via the default node.
    interpreter: '/home/mrsilent/.nvm/versions/node/v22.21.1/bin/node',
    // Load persistent backend settings when PM2 starts the server directly.
    node_args: ['--env-file-if-exists=backend/.env'],
    env: {
      NODE_ENV: 'production',
      PORT: 3000,
      // Only reachable via nginx-proxy-manager (playground.shubhamsangle.com)
      HOST: '172.17.0.1',
    },
    // Auto-restart on crash
    autorestart: true,
    // Restart if memory exceeds 5GB
    max_memory_restart: '5000M',
    cwd:'/home/mrsilent/sites/system-design-interactive',
    // Log paths
    error_file: './logs/sd-err.log',
    out_file: './logs/sd-out.log',
    merge_logs: true,
  }]
};
