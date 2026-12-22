// 简历业务路由：列表(搜索/分页)、详情、增删改查、优化建议、补丁应用、JD 匹配
// 所有接口都经过 JWT 鉴权，且查询一律带 user_id 条件 —— 实现"只能访问自己的数据"（权限控制）
const router = require('express').Router();
const db = require('../db/database');
const auth = require('../middleware/auth');
const { analyze } = require('../services/optimizer');
const { match } = require('../services/jd');
const llm = require('../services/llm');
const {
  emptyProfile, normalizeProfile, profileToText, parseTextToProfile, profileStats, tryParseProfile,
} = require('../services/profile');

router.use(auth);

const TEMPLATES = ['classic', 'modern', 'compact'];

const readProfile = (row) => {
  if (row.profile) {
    try { return normalizeProfile(JSON.parse(row.profile)); } catch (e) { /* 落到文本解析 */ }
  }
  return parseTextToProfile(row.content, row.target_job);
};

const shape = (row) => {
  const profile = readProfile(row);
  return {
    ...row,
    profile,
    stats: profileStats(profile),
    content: profileToText(profile),
  };
};

// 简历列表：?keyword=xxx&page=1&pageSize=6
router.get('/', (req, res) => {
  const { keyword = '', page = 1, pageSize = 6 } = req.query;
  const like = `%${keyword}%`;
  const total = db.prepare(
    `SELECT COUNT(*) AS c FROM resumes
     WHERE user_id = ? AND (title LIKE ? OR target_job LIKE ?)`
  ).get(req.user.id, like, like).c;
  const list = db.prepare(
    `SELECT id, title, target_job, status, template, source, updated_at FROM resumes
     WHERE user_id = ? AND (title LIKE ? OR target_job LIKE ?)
     ORDER BY updated_at DESC LIMIT ? OFFSET ?`
  ).all(req.user.id, like, like, Number(pageSize), (Number(page) - 1) * Number(pageSize));
  res.json({ list, total, page: Number(page), pageSize: Number(pageSize), templates: TEMPLATES });
});

// 简历详情
router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ message: '简历不存在' });
  res.json(shape(row));
});

// 新建（接受结构化 profile；只给纯文本时自动解析）
router.post('/', (req, res) => {
  const { title, target_job = '', content = '', profile, template = 'classic' } = req.body || {};
  if (!title) return res.status(400).json({ message: '标题不能为空' });

  const p = profile ? normalizeProfile(profile) : parseTextToProfile(content, target_job);
  if (!p.basics.targetJob) p.basics.targetJob = target_job;
  const text = profileToText(p);
  if (!text) return res.status(400).json({ message: '简历内容不能为空' });

  const info = db.prepare(
    `INSERT INTO resumes (user_id, title, target_job, content, profile, template)
     VALUES (?,?,?,?,?,?)`
  ).run(req.user.id, title, target_job || p.basics.targetJob, text, JSON.stringify(p),
    TEMPLATES.includes(template) ? template : 'classic');
  res.json({ id: Number(info.lastInsertRowid) });
});

// 修改
router.put('/:id', (req, res) => {
  const row = db.prepare('SELECT id FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ message: '简历不存在' });

  const { title, target_job = '', content, profile, template } = req.body || {};
  if (!title) return res.status(400).json({ message: '标题不能为空' });

  const p = profile ? normalizeProfile(profile) : parseTextToProfile(content || '', target_job);
  if (!p.basics.targetJob) p.basics.targetJob = target_job;
  const text = profileToText(p);

  db.prepare(
    `UPDATE resumes SET title=?, target_job=?, content=?, profile=?, template=?,
     updated_at=datetime('now','localtime') WHERE id=?`
  ).run(title, target_job || p.basics.targetJob, text, JSON.stringify(p),
    TEMPLATES.includes(template) ? template : 'classic', req.params.id);
  res.json({ message: '已保存', stats: profileStats(p) });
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
  const profile = readProfile(resume);
  const items = analyze(profile, { targetJob: resume.target_job });
  const insert = db.prepare(
    `INSERT INTO suggestions (resume_id, type, original, suggestion, reason, patch, question)
     VALUES (?,?,?,?,?,?,?)`
  );
  for (const s of items) {
    insert.run(resume.id, s.type, s.original || '', s.suggestion, s.reason,
      s.patch ? JSON.stringify(s.patch) : null,
      s.question ? JSON.stringify(s.question) : null);
  }
  db.prepare(`UPDATE resumes SET status='optimized',
              updated_at=datetime('now','localtime') WHERE id=?`).run(resume.id);
  res.json({ count: items.length });
});

// 查看某份简历的全部建议
router.get('/:id/suggestions', (req, res) => {
  const resume = db.prepare('SELECT id FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!resume) return res.status(404).json({ message: '简历不存在' });
  const rows = db.prepare('SELECT * FROM suggestions WHERE resume_id = ? ORDER BY id').all(resume.id);
  res.json(rows.map((s) => ({
    ...s,
    patch: s.patch ? JSON.parse(s.patch) : null,
    question: s.question ? JSON.parse(s.question) : null,
  })));
});

// 采纳 / 取消采纳某条建议（仅记录意向，不改动简历）
router.post('/suggestions/:sid/adopt', (req, res) => {
  const row = db.prepare(
    `SELECT s.id FROM suggestions s JOIN resumes r ON s.resume_id = r.id
     WHERE s.id = ? AND r.user_id = ?`
  ).get(req.params.sid, req.user.id);
  if (!row) return res.status(404).json({ message: '建议不存在' });
  db.prepare('UPDATE suggestions SET is_adopted = 1 - is_adopted WHERE id = ?').run(req.params.sid);
  res.json({ message: '已更新' });
});

// 把定位到的要点写回 profile
function writeBullet(profile, loc, text) {
  const list = profile[loc.section];
  if (!Array.isArray(list) || !list[loc.index]) return false;
  const entry = list[loc.index];
  if (!Array.isArray(entry.bullets)) return false;
  if (loc.bulletIndex == null || loc.bulletIndex >= entry.bullets.length) {
    entry.bullets.push(text);
    return true;
  }
  entry.bullets[loc.bulletIndex] = text;
  return true;
}

// 应用建议：patch 直接改写；question 由用户填入事实后再写入（绝不替用户编造）
router.post('/suggestions/:sid/apply', (req, res) => {
  const row = db.prepare(
    `SELECT s.*, r.id AS rid FROM suggestions s JOIN resumes r ON s.resume_id = r.id
     WHERE s.id = ? AND r.user_id = ?`
  ).get(req.params.sid, req.user.id);
  if (!row) return res.status(404).json({ message: '建议不存在' });

  const resume = db.prepare('SELECT * FROM resumes WHERE id = ?').get(row.rid);
  const profile = readProfile(resume);
  const { answer } = req.body || {};
  let applied = false;
  let message = '';

  if (row.patch) {
    const patch = JSON.parse(row.patch);
    if (patch.section === 'selfEval') {
      profile.selfEval = patch.after;
      applied = true;
    } else {
      const list = profile[patch.section];
      const current = list?.[patch.index]?.bullets?.[patch.bulletIndex];
      if (current !== undefined && current !== patch.before) {
        return res.status(409).json({ message: '这条经历已被改动，请重新优化后再应用' });
      }
      applied = writeBullet(profile, patch, patch.after);
    }
    message = applied ? '已应用到简历' : '定位失败，请重新优化';
  } else if (row.question) {
    const q = JSON.parse(row.question);
    const value = String(answer || '').trim();
    if (!value) return res.status(400).json({ message: '请先填写内容' });
    // 以当前正文为基准拼接，避免覆盖用户刚应用的其他修改
    let base = q.base || '';
    if (q.section !== 'selfEval') {
      const cur = profile[q.section]?.[q.index]?.bullets?.[q.bulletIndex];
      if (typeof cur === 'string') base = cur;
    }
    const text = (q.template || '{value}')
      .replace(q.base || '\u0000', base)
      .replace('{你的数字}', value)
      .replace('{你的事例}', value)
      .replace('{value}', value);
    if (q.section === 'selfEval') {
      profile.selfEval = profile.selfEval ? profile.selfEval.replace(/[，,。\s]*$/, '') + '；' + text : text;
      applied = true;
    } else {
      applied = writeBullet(profile, q, text);
    }
    message = applied ? '已写入简历' : '定位失败，请重新优化';
  } else {
    return res.status(400).json({ message: '这条建议需要手动修改，没有可自动应用的内容' });
  }

  if (applied) {
    const text = profileToText(profile);
    db.prepare(
      `UPDATE resumes SET content=?, profile=?, updated_at=datetime('now','localtime') WHERE id=?`
    ).run(text, JSON.stringify(profile), resume.id);
    db.prepare('UPDATE suggestions SET applied=1, is_adopted=1 WHERE id=?').run(row.id);
  }
  res.json({ message, applied, content: profileToText(profile), profile, stats: profileStats(profile) });
});

// 岗位 JD 匹配：{ jd }
router.post('/:id/match', async (req, res) => {
  const resume = db.prepare('SELECT * FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!resume) return res.status(404).json({ message: '简历不存在' });
  const { jd } = req.body || {};
  if (!jd || !String(jd).trim()) return res.status(400).json({ message: '请粘贴岗位 JD 内容' });

  try {
    const result = await match(readProfile(resume), jd, { targetJob: resume.target_job });
    res.json(result);
  } catch (e) {
    res.status(500).json({ message: '匹配分析失败：' + e.message });
  }
});

// 生成终稿：在已应用修改的基础上润色措辞（结构化，模板可直接渲染）
// 铁律：不得新增简历里没有的事实；无大模型时直接使用已应用修改后的内容，不做任何"升级措辞"的编造
const FINAL_PROMPT = `你是资深简历顾问。用户已应用若干条修改，请在不新增任何事实的前提下润色简历。
只输出 JSON，结构与输入完全一致（basics/education/experience/projects/skills/certificates/selfEval）。
铁律：
1. 禁止编造数字、职责、成果、经历；原文没有的信息一律不补。
2. 原文中的「（待补充：…）」标注必须原样保留。
3. 只允许：调整语序与措辞、把同类要点合并、删掉重复表达、统一动词开头。
4. bullets 每条不超过 40 字。`;

router.post('/:id/finalize', async (req, res) => {
  const resume = db.prepare('SELECT * FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!resume) return res.status(404).json({ message: '简历不存在' });

  const applied = db.prepare(
    'SELECT type, original, suggestion FROM suggestions WHERE resume_id = ? AND applied = 1'
  ).all(resume.id);
  if (!applied.length) {
    return res.status(400).json({ message: '请先应用至少一条建议，再生成终稿' });
  }

  const profile = readProfile(resume);
  let finalProfile = profile;
  let mode = 'local';

  if (llm.available) {
    try {
      const raw = await llm.chat(
        [
          { role: 'system', content: FINAL_PROMPT },
          {
            role: 'user',
            content: JSON.stringify({
              profile,
              applied: applied.map((s) => s.suggestion),
            }),
          },
        ],
        { temperature: 0.2 }
      );
      const parsed = tryParseProfile(raw);
      if (parsed) { finalProfile = parsed; mode = 'ai'; }
    } catch (e) { /* 润色失败则保留当前内容，不编造 */ }
  }

  const text = profileToText(finalProfile);
  db.prepare(
    `UPDATE resumes SET content=?, profile=?, final_content=?, status='final',
     updated_at=datetime('now','localtime') WHERE id=?`
  ).run(text, JSON.stringify(finalProfile), text, resume.id);

  res.json({
    mode, applied: applied.length, content: text,
    profile: finalProfile, stats: profileStats(finalProfile),
  });
});

// 另存为新版本：一份底稿投多个岗位时用，改新版本不会动到底稿
router.post('/:id/duplicate', (req, res) => {
  const row = db.prepare('SELECT * FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ message: '简历不存在' });

  const { title, target_job } = req.body || {};
  const profile = readProfile(row);
  const job = (target_job || row.target_job || '').trim();
  if (job) profile.basics.targetJob = job;

  const info = db.prepare(
    `INSERT INTO resumes (user_id, title, target_job, content, profile, template, source, status)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run(
    req.user.id,
    (title || row.title + ' · 副本').trim(),
    job,
    profileToText(profile),
    JSON.stringify(profile),
    row.template || 'classic',
    'manual',
    'draft'
  );
  res.json({ id: Number(info.lastInsertRowid) });
});

// 导出用：返回纯文本简历（方便复制到邮件正文）
router.get('/:id/export', (req, res) => {
  const resume = db.prepare('SELECT * FROM resumes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!resume) return res.status(404).json({ message: '简历不存在' });
  const profile = readProfile(resume);
  res.json({
    title: resume.title,
    template: resume.template,
    profile,
    text: profileToText(profile),
    final: resume.final_content || '',
  });
});

module.exports = router;
module.exports.emptyProfile = emptyProfile;
