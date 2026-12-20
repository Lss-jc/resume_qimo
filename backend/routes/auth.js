// 认证与个人资料路由：注册 / 登录 / 我的信息 / 更新头像
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db/database');
const auth = require('../middleware/auth');
// 固定密钥：与 middleware/auth.js 保持一致，避免多实例部署时签发/校验密钥不一致
const SECRET = 'resume-assistant-shared-secret-2026';

// 注册
router.post('/register', (req, res) => {
  const { username, email, password, role } = req.body || {};
  if (!username || !email || !password)
    return res.status(400).json({ message: '用户名、邮箱、密码不能为空' });
  if (password.length < 6)
    return res.status(400).json({ message: '密码至少 6 位' });
  const hash = bcrypt.hashSync(password, 10);
  try {
    db.prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?,?,?,?)')
      .run(username, email, hash, role === 'worker' ? 'worker' : 'student');
    res.json({ message: '注册成功，请登录' });
  } catch (e) {
    res.status(409).json({ message: '用户名或邮箱已被注册' });
  }
});

// 登录：校验通过后签发 7 天有效的 JWT（返回头像供前端展示）
router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash))
    return res.status(401).json({ message: '用户名或密码错误' });
  const token = jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '7d' });
  res.json({
    token,
    user: { id: user.id, username: user.username, email: user.email, role: user.role, avatar: user.avatar },
  });
});

// 我的信息（需登录）
router.get('/me', auth, (req, res) => {
  const u = db.prepare('SELECT id, username, email, role, avatar, created_at FROM users WHERE id = ?')
    .get(req.user.id);
  res.json(u);
});

// 更新个人资料：自定义头像（base64 data URL，前端已裁剪压缩）
router.put('/profile', auth, (req, res) => {
  const { avatar } = req.body || {};
  if (avatar !== undefined) {
    if (avatar !== null && avatar !== '') {
      if (!String(avatar).startsWith('data:image/'))
        return res.status(400).json({ message: '头像必须是图片格式' });
      if (String(avatar).length > 300000)
        return res.status(400).json({ message: '头像文件过大，请重新选择' });
    }
    db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(avatar || null, req.user.id);
  }
  const u = db.prepare('SELECT id, username, email, role, avatar FROM users WHERE id = ?').get(req.user.id);
  res.json(u);
});

module.exports = router;
