// AI 智能体路由：问答 / 生成简历初稿（终稿融合在 resumes.js 的 finalize）
const router = require('express').Router();
const db = require('../db/database');
const auth = require('../middleware/auth');
const llm = require('../services/llm');
const { normalizeProfile, profileToText, tryParseProfile } = require('../services/profile');

router.use(auth);

const SYSTEM_PROMPT = `你是"简历优化建议助手"内置的简历顾问智能体，服务对象是中国的高校学生和社会工作者。
回答规则：中文、简洁实用、直接给可操作建议；涉及写法时给出示例句；不超过 300 字。
重要铁律：绝不替用户编造经历、数字或成果。信息不足时，给出"怎么写"的模板并提示用户补充真实信息。`;

// ---------- 降级知识库（未配置 AI_API_KEY 时使用） ----------
// 每条含 keys（命中词）与 a（回答）。匹配时按命中词数量打分，取最高分，
// 保证"问得具体也能答上"，而不是只有几条固定 FAQ。
const FAQ = [
  { keys: ['自我介绍', '自我评价', '个人总结', '个人优势'], a: '自我评价别堆形容词，用三句式：①我能做什么（技能+熟练度）②做成过什么（一件量化小事）③想做什么（与目标岗位的匹配点）。示例："熟悉 Vue3 全家桶，两周内独立完成 3 个页面的校园项目；希望在前端岗位继续深入工程化方向。"' },
  { keys: ['几页', '篇幅', '页数', '多长', '字数'], a: '学生和 3 年内经验：一页纸最佳；社会工作者 5 年以上：不超过两页。核心原则——HR 平均 15 秒扫一份简历，砍掉与目标岗位无关的内容比写满更重要。' },
  { keys: ['无经验', '没经验', '没实习', '空白', '零经验', '没有经历'], a: '没有实习经历时，用这三类替代：①课程设计/毕业作品（按 STAR 展开一个）②社团与志愿活动（突出你负责的那一块）③自学项目（GitHub 链接是加分项）。关键是"我做了什么、怎么做的、结果如何"，而不是头衔。' },
  { keys: ['star', 'STAR', '怎么描述经历', '经历怎么写', '经历描述'], a: 'STAR = 情境 Situation、任务 Task、行动 Action、结果 Result。万能模板：在__背景下，我负责__，通过__做法，最终__（尽量带数字）。例：社团招新报名不足，我负责线上宣传，通过 3 个社群+海报裂变，报名从 40 人提升到 120 人。' },
  { keys: ['社会工作', '社工', '个案', '社区', '小组工作', '服务对象'], a: '社会工作者简历重点写：个案数量与跟进结果、小组/社区活动的主题与规模、服务对象改变的事实、持证情况。避免只写"有爱心、耐心好"这类不可验证描述。示例："跟进个案 12 例，其中 8 例完成结案评估，服务对象社会功能量表平均提升 1.8 分。"' },
  { keys: ['照片', '格式', '字体', '排版', '字号', '页边距'], a: '中文简历用宋体/微软雅黑 10.5–12 号，标题加粗；留白均匀；导出 PDF 提交避免排版错乱。照片：学生校招可放正装照，社招按行业习惯，社会服务类岗位放亲和感的正装照更稳妥。本系统的模板已按 A4 排好，直接导出即可。' },
  { keys: ['量化', '数字', '数据', '没有数字', '怎么量化'], a: '量化的四个角度：规模（服务多少人/多少数据）、数量（做了多少个/多少次）、周期（几天完成）、变化（提升/降低百分之多少）。没有确切数字时，写你实际负责的范围，例如"负责 3 个页面的开发"比"参与项目"可信得多。切忌编造数字，面试一问就穿帮。' },
  { keys: ['弱动词', '负责', '参与', '协助', '动词'], a: '"负责/参与/协助"容易被读成旁观者。如果确实是你主导，换成"主导/独立完成/设计/推动/搭建"；如果只是配合，就保留原词并写清你具体做了哪一部分。诚实比华丽重要。' },
  { keys: ['关键词', '匹配', 'jd', 'JD', '岗位要求', '针对性'], a: '简历初筛常按岗位关键词检索。做法：把目标岗位 JD 复制到本系统编辑页的「岗位匹配」里，系统会告诉你缺哪些词、该补到哪个板块；缺词但你确实会的，写进技能或对应经历里，不要凭空加。' },
  { keys: ['技能', '技能怎么写', '技术栈', '熟练度'], a: '技能分三层写：熟练（能独立完成项目）、掌握（能配合开发）、了解（看过文档）。示例："熟练：Vue3、JavaScript、Git；掌握：Node.js、MySQL；了解：Docker。"不要写"精通"，面试官会往死里问。' },
  { keys: ['项目', '项目经历', '项目描述', '项目怎么写'], a: '项目经历三段式：①项目是什么（一句话+规模）②我负责什么（技术/角色）③结果如何（数字或可验证的事实）。示例："校园二手交易平台（注册用户 800+），独立负责前端 5 个页面，使用 Vue3 + Pinia，首屏加载从 2.1s 优化到 1.2s。"' },
  { keys: ['教育', '学历', '学校', 'gpa', 'GPA', '成绩', '课程'], a: '教育背景写：学校、专业、学历、时间。GPA 靠前（前 30%）就写，排名靠后就别写；主修课程只列与岗位相关的 3–5 门。在校生把"预计毕业时间"写清楚，HR 要算实习时长。' },
  { keys: ['证书', '获奖', '荣誉', '奖学金', '资格证'], a: '证书/获奖单独成栏，只写与岗位相关或含金量高的：社会工作者职业资格证、计算机二级、英语四六级、奖学金。写清全称和获得时间，缩写容易让 HR 看不懂。' },
  { keys: ['求职意向', '目标岗位', '岗位方向', '投什么'], a: '求职意向写具体岗位名（如"前端开发工程师"），别写"求一份工作"。一份简历只投一个方向；投不同岗位就另存一份版本，本系统支持"另存为"多版本。' },
  { keys: ['面试', '被问', '追问', '面试官'], a: '简历上每一条经历都可能被追问。写之前先自问：这条我能讲出细节吗？讲不出来的删掉。面试准备时，把每条经历按 STAR 复述一遍，并准备"最大的困难""如果重做会怎么改"两个追问。' },
  { keys: ['跨专业', '转行', '专业不对口', '零基础'], a: '跨专业求职的重点是"可迁移能力"：把原专业里与目标岗位相关的部分提炼出来，用项目或自学成果证明你已经在做这件事。简历开头加一句定位："XX 专业背景，自学前端 6 个月，完成 2 个完整项目"，比掩盖专业更有效。' },
  { keys: ['实习', '实习经历', '实习怎么写'], a: '实习经历写清：公司、岗位、时间、你实际做的事和产出。避免抄公司介绍，重点写你个人完成的部分。短期实习（不足一个月）也要写，但如实写时长。' },
  { keys: ['志愿', '志愿者', '志愿服务', '社团', '学生工作'], a: '志愿/社团经历要写"你负责的那一块"而不是活动介绍。示例："社区敬老志愿服务（累计 6 次），负责活动签到与老人需求登记，整理 40 份服务记录表。"有组织规模、有产出物就更好。' },
  { keys: ['投递', '投简历', '渠道', '网申', '内推'], a: '投递建议：①优先内推和官网投递 ②邮件投递时正文写 3 句话说明岗位匹配点 ③文件名用"姓名-岗位-电话.pdf" ④投递后记录进度。本系统的简历列表可以按岗位存多份版本，方便对应不同 JD。' },
  { keys: ['pdf', 'PDF', '导出', '打印', '下载'], a: '导出方法：进入「成品预览」→ 点「打印 / 导出 PDF」→ 目标打印机选"另存为 PDF"。导出后先自己打开检查一遍：是否一页、有没有断行错位、联系方式是否清晰。' },
  { keys: ['模板', '排版样式', '样式', '双栏', '单栏'], a: '本系统提供三套 A4 模板：经典单栏（最通用，适合校招和体制内）、现代双栏（信息密度高，适合技术岗）、紧凑社招（适合经历多的人）。在编辑页直接切换，预览实时变化，导出时按所选模板输出。' },
  { keys: ['一页', '一页纸', '太长', '放不下', '溢出'], a: '控制在一页的办法：①删掉与岗位无关的经历 ②每条经历控制在 2–3 行 ③合并同类项（多个项目合并成一段）④技能用一行写完。本系统预览页会提示是否超出一页。' },
  { keys: ['缺点', '不足', '短板', '没亮点'], a: '简历没亮点通常不是经历不够，而是没写结果。回头看每条经历：能不能补上"然后呢"——做完了带来什么变化？哪怕只是"流程从 3 天缩短到 1 天"也是亮点。' },
  { keys: ['联系', '电话', '邮箱', '联系方式'], a: '联系方式放最顶部：手机号（常用号）、邮箱（避免 QQ 邮箱数字串，可用 Gmail/163）、所在城市。放错或漏写等于放弃面试机会，预览页顶部检查一遍。' },
  { keys: ['年龄', '性别', '婚姻', '政治面貌', '身份证'], a: '简历不需要写年龄、性别、婚姻状况、身份证号。政治面貌只在报考体制内/国企岗位时写。不要放与岗位无关的隐私信息，既无助于筛选也有泄露风险。' },
  { keys: ['英文', '英文简历', '外企', '双语'], a: '外企/留学申请需要英文简历：结构与中文一致，但用动词开头（Built / Led / Improved），避免中式英语。建议先用中文定稿再翻译，不要逐字直译。' },
  { keys: ['自我介绍', '开场', '第一句话', '开头'], a: '简历开头最有效的写法是"岗位定位 + 最强证据"一句话，例如："前端开发方向，Vue3 项目经验 2 个，GitHub 累计 30+ 提交。"不要用"本人性格开朗、吃苦耐劳"开头。' },
];

function fallbackAnswer(q) {
  const text = String(q || '').toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const f of FAQ) {
    const score = f.keys.reduce((n, k) => n + (text.includes(k.toLowerCase()) ? 1 : 0), 0);
    if (score > bestScore) { bestScore = score; best = f; }
  }
  if (best) return best.a;
  return '当前为本地演示模式（未配置大模型密钥），我用内置知识库回答，覆盖这些主题：自我评价写法、篇幅控制、无经验怎么写、STAR 法则、量化成果、弱动词替换、技能分层、项目/实习/志愿经历写法、证书获奖、跨专业求职、投递渠道、PDF 导出、模板选择、联系方式。\n你可以这样问："没有实习经历怎么写""经历怎么量化""社工简历重点写什么""怎么控制在一页纸"。在 .env 配置 AI_API_KEY 后可回答任意问题。';
}

// ---------- 降级初稿：把用户填的要点整理成结构化简历 ----------
function fallbackProfile(targetJob, education, skills, experiences) {
  const p = {
    basics: { name: '', phone: '', email: '', city: '', website: '', targetJob },
    education: [],
    experience: [],
    projects: [],
    skills: String(skills || '').split(/[、,，\n]+/).map((s) => s.trim()).filter(Boolean),
    certificates: [],
    selfEval: '',
  };
  // 教育背景：按空格拆成 学校 / 专业 / 学历说明
  if (education && education.trim()) {
    const tokens = education.trim().split(/\s+/);
    p.education.push({
      school: tokens[0] || '',
      major: tokens[1] || '',
      degree: tokens.slice(2).join(' '),
      period: '',
      detail: '',
    });
  }
  // 经历要点：每行一条，第一段当标题，其余当描述
  for (const raw of String(experiences || '').split(/\n+/)) {
    const lineText = raw.replace(/^[\s·•\-*]+/, '').trim();
    if (!lineText) continue;
    const m = lineText.match(/^([^，,：:]{2,24})[，,：:]\s*(.+)$/);
    const name = m ? m[1].trim() : lineText;
    const detail = m ? m[2].trim() : '';
    const isWork = /公司|机构|中心|事务所|实习|工作|社区|街道|医院|学校/.test(name);
    const entry = { role: '', period: '', bullets: detail ? [detail] : [] };
    if (isWork) p.experience.push({ org: name, ...entry });
    else p.projects.push({ name, ...entry });
  }
  p.selfEval = `具备${targetJob}岗位所需的基础技能与学习能力，希望在该方向持续深耕。（演示模式生成的占位自评，请替换成你自己的真实事例）`;
  return normalizeProfile(p);
}

// 把大模型返回的 JSON 解析成 profile；失败则返回 null
function parseDraftJson(raw) {
  const p = tryParseProfile(raw);
  if (!p) return null;
  // 初稿至少要有经历或技能，否则视为无效
  if (!p.experience.length && !p.projects.length && !p.skills.length) return null;
  return p;
}

const DRAFT_PROMPT = `你是资深简历顾问。根据用户提供的要点，输出一份结构化中文简历初稿。
只输出 JSON，不要任何解释、不要 Markdown 代码块。JSON 结构严格如下：
{
  "basics": {"name":"","phone":"","email":"","city":"","website":"","targetJob":"目标岗位"},
  "education": [{"school":"学校","major":"专业","degree":"学历/在读年级","period":"起止时间","detail":"补充说明"}],
  "experience": [{"org":"单位名称","role":"岗位","period":"起止时间","bullets":["经历要点1","经历要点2"]}],
  "projects": [{"name":"项目名称","role":"担任角色","period":"起止时间","bullets":["项目要点1","项目要点2"]}],
  "skills": ["技能1","技能2"],
  "certificates": ["证书1"],
  "selfEval": "自我评价"
}
铁律：
1. 不得编造用户没提供的数字、成果或经历。用户没给的信息留空字符串或空数组。
2. 需要量化但用户没给数字的地方，在句末用「（待补充：具体数字）」标注。
3. bullets 每条不超过 40 字，用动词开头。`;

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
  let mode = 'local';
  if (llm.available) {
    try {
      const history = db.prepare(
        `SELECT role, content FROM ai_messages WHERE user_id = ? ORDER BY id DESC LIMIT 8`
      ).all(req.user.id).reverse(); // 带上最近几轮上下文，更像真实智能体
      answer = await llm.chat(
        [{ role: 'system', content: SYSTEM_PROMPT }, ...history, { role: 'user', content: question }],
        { temperature: 0.5 }
      );
      if (answer) mode = 'ai';
    } catch (e) {
      answer = null;
    }
  }
  if (!answer) answer = fallbackAnswer(question); // 无 key / 调用失败 -> 本地知识库降级

  db.prepare('INSERT INTO ai_messages (user_id, role, content) VALUES (?,?,?)').run(req.user.id, 'user', question);
  db.prepare('INSERT INTO ai_messages (user_id, role, content) VALUES (?,?,?)').run(req.user.id, 'assistant', answer);
  res.json({ answer, mode });
});

// ---------- 生成简历初稿（结构化） ----------
// POST /api/ai/draft  { target_job, education, skills, experiences }
router.post('/draft', async (req, res) => {
  const { target_job, education = '', skills = '', experiences } = req.body || {};
  if (!target_job || !experiences) return res.status(400).json({ message: '目标岗位和经历要点必填' });

  let profile = null;
  let mode = 'local';
  if (llm.available) {
    try {
      const raw = await llm.chat(
        [
          { role: 'system', content: DRAFT_PROMPT },
          { role: 'user', content: JSON.stringify({ target_job, education, skills, experiences }) },
        ],
        { temperature: 0.3 }
      );
      profile = parseDraftJson(raw);
      if (profile) mode = 'ai';
    } catch (e) { profile = null; }
  }
  if (!profile) profile = fallbackProfile(target_job, education, skills, experiences);
  if (!profile.basics.targetJob) profile.basics.targetJob = target_job;

  const content = profileToText(profile);
  const info = db.prepare(
    `INSERT INTO resumes (user_id, title, target_job, content, profile, template, source)
     VALUES (?,?,?,?,?,?,?)`
  ).run(req.user.id, target_job + ' · AI 初稿', target_job, content, JSON.stringify(profile), 'classic', 'ai');

  res.json({ id: Number(info.lastInsertRowid), content, profile, mode });
});

module.exports = router;
