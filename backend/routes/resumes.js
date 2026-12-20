// 简历业务路由：列表(搜索/分页)、详情、增删改查、优化建议
// 所有接口都经过 JWT 鉴权，且查询一律带 user_id 条件 —— 实现“只能访问自己的数据”（权限控制）
const router = require('express').Router();
const db = require('../db/database');
const auth = require('../middleware/auth');
const { analyze } = require('../services/optimizer');
const llm = require('../services/llm');

router.use(auth);

// 简历列表：?keyword=xxx&page=1&pageSize=6
router.get('/', (req, res) => {
  const { keyword = '', page = 1, pageSize = 6 } = req.query;
  const like = `%${keyword}%`;
  const total = db.prepare(
    `SELECT COUNT(*) AS c FROM resumes
     WHERE user_id = ? AND (title LIKE ? OR target_job LIKE ?)`
  ).get(req.user.id, like, like).c;
  const list = db.prepare(
    `SELECT id, title, target_job, status, updated_at FROM resumes
     WHERE user_id = ? AND (title LIKE ? OR target_job LIKE ?)
     ORDER BY updated_at DESC LIMIT ? OFFSET ?`
  ).all(req.user.id, like, like, Number(pageSize), (Number(page) - 1) * Number(pageSize));
  res.json({ list, total, page: Number(page), pageSize: Number(pageSize) });
});

// 简历详情
router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ message: '简历不存在' });
  res.json(row);
});

// 新建
router.post('/', (req, res) => {
  const { title, target_job = '', content } = req.body || {};
  if (!title || !content) return res.status(400).json({ message: '标题和内容不能为空' });
  const info = db.prepare('INSERT INTO resumes (user_id, title, target_job, content) VALUES (?,?,?,?)')
    .run(req.user.id, title, target_job, content);
  res.json({ id: Number(info.lastInsertRowid) });
});

// 修改
router.put('/:id', (req, res) => {
  const row = db.prepare('SELECT id FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ message: '简历不存在' });
  const { title, target_job = '', content } = req.body || {};
  if (!title || !content) return res.status(400).json({ message: '标题和内容不能为空' });
  db.prepare(`UPDATE resumes SET title=?, target_job=?, content=?,
              updated_at=datetime('now','localtime') WHERE id=?`)
    .run(title, target_job, content, req.params.id);
  res.json({ message: '已保存' });
});

// 删除（外键级联会一并删掉这份简历的建议）
router.delete('/:id', (req, res) => {
  const row = db.prepare('SELECT id FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ message: '简历不存在' });
  db.prepare('DELETE FROM resumes WHERE id = ?').run(req.params.id);
  res.json({ message: '已删除' });
});

// 提交优化：清空旧建议 -> 规则引擎生成新建议 -> 存入数据库
router.post('/:id/optimize', (req, res) => {
  const resume = db.prepare('SELECT * FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!resume) return res.status(404).json({ message: '简历不存在' });
  db.prepare('DELETE FROM suggestions WHERE resume_id = ?').run(resume.id);
  const items = analyze(resume.content, resume.target_job);
  const insert = db.prepare(
    'INSERT INTO suggestions (resume_id, type, original, suggestion, reason) VALUES (?,?,?,?,?)');
  for (const s of items) insert.run(resume.id, s.type, s.original, s.suggestion, s.reason);
  db.prepare(`UPDATE resumes SET status='optimized',
              updated_at=datetime('now','localtime') WHERE id=?`).run(resume.id);
  res.json({ count: items.length });
});

// 查看某份简历的全部建议
router.get('/:id/suggestions', (req, res) => {
  const resume = db.prepare('SELECT id FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!resume) return res.status(404).json({ message: '简历不存在' });
  res.json(db.prepare('SELECT * FROM suggestions WHERE resume_id = ? ORDER BY id').all(req.params.id));
});

// 采纳 / 取消采纳某条建议
router.post('/suggestions/:sid/adopt', (req, res) => {
  const row = db.prepare(
    `SELECT s.id FROM suggestions s JOIN resumes r ON s.resume_id = r.id
     WHERE s.id = ? AND r.user_id = ?`
  ).get(req.params.sid, req.user.id);
  if (!row) return res.status(404).json({ message: '建议不存在' });
  db.prepare('UPDATE suggestions SET is_adopted = 1 - is_adopted WHERE id = ?').run(req.params.sid);
  res.json({ message: '已更新' });
});

// 融合生成终稿：初稿 + 已采纳的建议 -> AI 生成最终版简历
router.post('/:id/finalize', async (req, res) => {
  const resume = db.prepare('SELECT * FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!resume) return res.status(404).json({ message: '简历不存在' });
  const adopted = db.prepare(
    'SELECT type, original, suggestion, reason FROM suggestions WHERE resume_id = ? AND is_adopted = 1'
  ).all(resume.id);
  if (!adopted.length) return res.status(400).json({ message: '请先采纳至少一条优化建议，再生成终稿' });

  let final = null;
  if (llm.available) {
    try {
      final = await llm.chat(
        [
          { role: 'system', content: '你是资深简历顾问。把用户给出的"简历初稿"与"已采纳的修改建议"融合成一份最终版中文简历：所有建议必须落实到正文里；保持板块结构清晰；经历描述尽量量化；只输出最终简历正文，不要解释。' },
          { role: 'user', content: '【简历初稿】\n' + resume.content + '\n\n【已采纳的修改建议】\n' + adopted.map((s, i) => (i + 1) + '. ' + s.suggestion).join('\n') },
        ],
        { temperature: 0.3 }
      );
    } catch (e) { final = null; }
  }
  if (!final) {
    // 降级融合：机械应用弱动词替换 + 追加改进说明
    final = resume.content;
    for (const [weak, strong] of [['负责', '主导'], ['参与', '承担'], ['协助', '独立完成'], ['了解', '掌握']]) {
      final = final.split(weak).join(strong);
    }
    final += '\n\n（演示模式终稿：已按采纳建议完成措辞升级，配置 AI_API_KEY 后由大模型智能融合改写）';
  }

  db.prepare(`UPDATE resumes SET final_content=?, status='final',
              updated_at=datetime('now','localtime') WHERE id=?`).run(final, resume.id);
  res.json({ final_content: final });
});

module.exports = router;
