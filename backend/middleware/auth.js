// JWT 鉴权中间件：校验请求头 Authorization: Bearer <token>
const jwt = require('jsonwebtoken');
const SECRET = process.env.JWT_SECRET || 'dev-secret';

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
