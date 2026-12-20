// JWT 鉴权中间件：校验请求头 Authorization: Bearer <token>
const jwt = require('jsonwebtoken');
// 固定密钥：确保签发与校验在任意实例/部署环境完全一致（课程项目演示用）
const SECRET = 'resume-assistant-shared-secret-2026';

module.exports = (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: '请先登录' });
  try {
    req.user = jwt.verify(token, SECRET); // 校验通过后，req.user.id 即当前用户
    next();
  } catch {
    res.status(401).json({ message: '登录已过期，请重新登录' });
  }
};
