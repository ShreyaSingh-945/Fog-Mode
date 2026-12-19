module.exports = {
  apps: [
    {
      name: 'fogmode-server',
      cwd: '/opt/fogmode/server',
      script: 'src/server.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
      max_memory_restart: '400M',
      autorestart: true,
    },
  ],
};
