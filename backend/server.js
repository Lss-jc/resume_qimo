// 入口：Express 服务器
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const authRoutes = require('./routes/auth');
const resumeRoutes = require('./routes/resumes');
const aiRoutes = require('./routes/ai');
const statsRoutes = require('./routes/stats');
require('./db/database'); // 引入即触发建表脚本与初始化数据

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' })); // 放宽上限：头像 base64 上传需要

// 业务接口
app.use('/api/auth', authRoutes);
app.use('/api/resumes', resumeRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/stats', statsRoutes);

// 生产环境（阿里云单机部署）：直接托管前端构建产物 frontend/dist
// 部署流程：先在 frontend 目录 npm run build，再启动本服务即可
const dist = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// 全局错误兜底：防止崩溃信息直接暴露
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: '服务器内部错误' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`后端已启动: http://localhost:${PORT}`);
});
