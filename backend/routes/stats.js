// 数据看板统计路由：工作台首页的全部数字
const router = require('express').Router();
const db = require('../db/database');
const auth = require('../middleware/auth');

router.use(auth);

router.get('/', (req, res) => {
  const uid = req.user.id;
  const one = (sql) => db.prepare(sql).get(uid);

  const resumeTotal = one('SELECT COUNT(*) c FROM resumes WHERE user_id=?').c;
  const finalCount = one(`SELECT COUNT(*) c FROM resumes WHERE user_id=? AND status='final'`).c;
  const optimizedCount = one(`SELECT COUNT(*) c FROM resumes WHERE user_id=? AND status='optimized'`).c;
  const suggestionTotal = one(
    `SELECT COUNT(*) c FROM suggestions s JOIN resumes r ON s.resume_id=r.id WHERE r.user_id=?`
  ).c;
  const adoptedCount = one(
    `SELECT COUNT(*) c FROM suggestions s JOIN resumes r ON s.resume_id=r.id WHERE r.user_id=? AND s.is_adopted=1`
  ).c;
  const consultCount = one(
    `SELECT COUNT(*) c FROM ai_messages WHERE user_id=? AND role='user'`
  ).c;

  const recent = db.prepare(
    `SELECT id, title, target_job, status, updated_at FROM resumes
     WHERE user_id=? ORDER BY updated_at DESC LIMIT 4`
  ).all(uid);

  res.json({
    resumeTotal, finalCount, optimizedCount,
    suggestionTotal, adoptedCount, consultCount, recent,
  });
});

module.exports = router;
