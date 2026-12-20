// pm2 进程守护配置（方案 A：阿里云 ECS 裸机部署）
// 用法：在项目根目录执行 pm2 start deploy/ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: 'resume-assistant',
      cwd: __dirname + '/../backend',
      script: 'server.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '300M',
      time: true,
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
    },
  ],
};
