// AI 智能体路由：问答 / 生成简历初稿（终稿融合在 resumes.js 的 finalize）
const router = require('express').Router();
const db = require('../db/database');
const auth = require('../middleware/auth');
const llm = require('../services/llm');

router.use(auth);

const SYSTEM_PROMPT = `你是"简历优化建议助手"内置的简历顾问智能体，服务对象是中国的高校学生和社会工作者。
回答规则：中文、简洁实用、直接给可操作建议；涉及写法时给出示例句；不超过 300 字。`;

// ---------- 降级知识库（未配置 AI_API_KEY 时使用） ----------
const FAQ = [
  { keys: ['自我介绍', '自我评价'], a: '自我评价别写形容词堆砌。三句式：①我能做什么（技能+熟练度）②做成过什么（一件量化小事）③想做什么（与目标岗位的匹配点）。示例："熟悉 Vue3 全家桶，曾两周内独立完成 3 个页面的校园项目；希望在前端岗位上继续深入工程化方向。"' },
  { keys: ['几页', '篇幅', '页数'], a: '学生和 3 年内经验：一页纸最佳；社会工作者 5 年以上：不超过两页。核心原则——HR 平均 15 秒扫一份简历，砍掉与目标岗位无关的内容比写满更重要。' },
  { keys: ['无经验', '没经验', '没实习', '空白'], a: '没有实习经历时，用这三类替代：①课程设计/毕业作品（按 STAR 展开一个）②社团与志愿活动（突出你负责的那一块）③自学项目（GitHub 链接是加分项）。关键是"我做了什么、怎么做的、结果如何"，而不是头衔。' },
  { keys: ['star', 'STAR'], a: 'STAR = 情境 Situation、任务 Task、行动 Action、结果 Result。写经历的万能模板：在__背景下，我负责__，通过__做法，最终__（尽量带数字）。例：社团招新报名人数不足，我负责线上宣传，通过 3 个社群+海报裂变，报名从 40 人提升到 120 人。' },
  { keys: ['社会工作', '社工', '个案', '社区'], a: '社会工作者简历重点写：个案数量与跟进结果、小组/社区活动的主题与规模、服务对象改变的事实、持证情况。避免只写"有爱心、耐心好"这类不可验证描述。' },
  { keys: ['照片', '格式', '字体'], a: '中文简历用宋体/微软雅黑 10.5-12 号，标题加粗；留白均匀；PDF 提交避免排版错乱。照片：学生校招可放正装照，社招按行业习惯，社会服务类岗位放亲和感的正装照更稳妥。' },
];
function fallbackAnswer(q) {
  for (const f of FAQ) if (f.keys.some((k) => q.includes(k))) return f.a;
  return '当前为本地演示模式（未配置大模型密钥），我能回答自我评价写法、篇幅控制、无经验怎么写、STAR 法则、社工简历要点等常见问题。配置 .env 中的 AI_API_KEY 后，我将变成完整智能体，任意简历问题都可问。';
}
function fallbackDraft(target_job, education, skills, experiences) {
  return [
    '求职意向：' + target_job,
    '教育背景：' + education,
    '专业技能：' + skills,
    '实践/项目经历：',
    ...experiences.split(/\n+/).filter(Boolean).map((e) => '· ' + e),
    '自我评价：具备岗位所需的基本技能与学习能力，希望在' + target_job + '岗位上持续深耕（演示模式生成，配置 AI_API_KEY 后由大模型撰写）。',
  ].join('\n');
}

// ---------- 智能体问答 ----------
// GET /api/ai/history 取最近 20 条对话（存于 ai_messages 表）
router.get('/history', (req, res) => {
  res.json(
    db.prepare(
      `SELECT id, role, content, created_at FROM ai_messages
       WHERE user_id = ? ORDER BY id DESC LIMIT 20`
    ).all(req.user.id).reverse()
  );
});

// POST /api/ai/chat  { question }
router.post('/chat', async (req, res) => {
  const { question } = req.body || {};
  if (!question || !question.trim()) return res.status(400).json({ message: '问题不能为空' });

  let answer;
  if (llm.available) {
    try {
      const history = db.prepare(
        `SELECT role, content FROM ai_messages WHERE user_id = ? ORDER BY id DESC LIMIT 8`
      ).all(req.user.id).reverse(); // 带上最近几轮上下文，更像真实智能体
      answer = await llm.chat(
        [{ role: 'system', content: SYSTEM_PROMPT }, ...history, { role: 'user', content: question }],
        { temperature: 0.5 }
      );
    } catch (e) {
      answer = null;
    }
  }
  if (!answer) answer = fallbackAnswer(question); // 无 key / 调用失败 -> 本地知识库降级

  db.prepare('INSERT INTO ai_messages (user_id, role, content) VALUES (?,?,?)').run(req.user.id, 'user', question);
  db.prepare('INSERT INTO ai_messages (user_id, role, content) VALUES (?,?,?)').run(req.user.id, 'assistant', answer);
  res.json({ answer });
});

// ---------- 生成简历初稿 ----------
// POST /api/ai/draft  { target_job, education, skills, experiences }
router.post('/draft', async (req, res) => {
  const { target_job, education, skills, experiences } = req.body || {};
  if (!target_job || !experiences) return res.status(400).json({ message: '目标岗位和经历要点必填' });

  let content = null;
  if (llm.available) {
    try {
      content = await llm.chat(
        [
          { role: 'system', content: '你是资深简历顾问。根据用户提供的要点生成一份规范中文简历初稿：分"求职意向/教育背景/专业技能/实践或项目经历/自我评价"板块；经历用 STAR 结构并尽量给出可量化的表达建议；只输出简历正文，不要任何解释。' },
          { role: 'user', content: JSON.stringify({ target_job, education, skills, experiences }) },
        ],
        { temperature: 0.4 }
      );
    } catch (e) { content = null; }
  }
  if (!content) content = fallbackDraft(target_job, education, skills, experiences);

  const info = db.prepare(
    'INSERT INTO resumes (user_id, title, target_job, content, source) VALUES (?,?,?,?,?)'
  ).run(req.user.id, target_job + ' · AI 初稿', target_job, content, 'ai');
  res.json({ id: Number(info.lastInsertRowid), content });
});

module.exports = router;
