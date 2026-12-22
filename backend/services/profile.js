// 结构化简历模型：profile(JSON) <-> 纯文本 互转
// profile 是模板渲染与精准修改的唯一数据源；纯文本仅供规则引擎/大模型阅读，
// 由 profileToText() 自动生成，不再由用户手写维护（避免两份数据不一致）。

const emptyProfile = () => ({
  basics: { name: '', phone: '', email: '', city: '', website: '', targetJob: '' },
  education: [],
  experience: [],
  projects: [],
  skills: [],
  certificates: [],
  selfEval: '',
});

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));

function normalizeList(list, fields) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      const out = {};
      for (const f of fields) out[f] = str(item?.[f]);
      if (fields.includes('bullets')) {
        out.bullets = Array.isArray(item?.bullets)
          ? item.bullets.map(str).filter((b) => b.trim())
          : str(item?.bullets).split(/\n+/).map((s) => s.trim()).filter(Boolean);
      }
      return out;
    })
    .filter((item) => Object.values(item).some((v) => (Array.isArray(v) ? v.length : v.trim())));
}

// 规范化：补全缺失字段、剔除空行，保证模板渲染不会因脏数据报错
function normalizeProfile(input) {
  const p = input && typeof input === 'object' ? input : {};
  const base = emptyProfile();
  const b = p.basics && typeof p.basics === 'object' ? p.basics : {};
  base.basics = {
    name: str(b.name),
    phone: str(b.phone),
    email: str(b.email),
    city: str(b.city),
    website: str(b.website),
    targetJob: str(b.targetJob),
  };
  base.education = normalizeList(p.education, ['school', 'degree', 'major', 'period', 'detail']);
  base.experience = normalizeList(p.experience, ['org', 'role', 'period', 'bullets']);
  base.projects = normalizeList(p.projects, ['name', 'role', 'period', 'bullets']);
  base.skills = (Array.isArray(p.skills) ? p.skills : str(p.skills).split(/[、,，\n]+/))
    .map(str).map((s) => s.trim()).filter(Boolean);
  base.certificates = (Array.isArray(p.certificates) ? p.certificates : str(p.certificates).split(/\n+/))
    .map(str).map((s) => s.trim()).filter(Boolean);
  base.selfEval = str(p.selfEval);
  return base;
}

const line = (s) => s.trim();

function section(title, body) {
  const text = body.filter(Boolean).join('\n');
  return text ? `\n${title}\n${text}` : '';
}

function entriesText(list, head, bullets) {
  const out = [];
  for (const e of list) {
    const h = head(e);
    if (h) out.push(h);
    if (bullets) for (const b of e.bullets) out.push('· ' + b);
  }
  return out;
}

// 结构化 -> 纯文本（规则引擎、大模型、关键词匹配都读这份文本）
function profileToText(profile) {
  const p = normalizeProfile(profile);
  const b = p.basics;
  const head = [];
  if (b.name) head.push('姓名：' + b.name);
  const contact = [b.phone, b.email, b.city, b.website].filter(Boolean);
  if (contact.length) head.push('联系方式：' + contact.join(' | '));
  if (b.targetJob) head.push('求职意向：' + b.targetJob);

  const parts = [head.join('\n')];
  parts.push(section('教育背景', entriesText(p.education, (e) =>
    [e.school, e.major, e.degree, e.period].filter(Boolean).join(' ')
  ).concat(p.education.map((e) => e.detail).filter(Boolean))));
  parts.push(section('工作/实习经历', entriesText(p.experience, (e) =>
    [e.org, e.role, e.period].filter(Boolean).join('  '), true)));
  parts.push(section('项目经历', entriesText(p.projects, (e) =>
    [e.name, e.role, e.period].filter(Boolean).join('  '), true)));
  parts.push(section('专业技能', p.skills.length ? [p.skills.join('、')] : []));
  parts.push(section('证书/获奖', p.certificates.map((c) => '· ' + c)));
  parts.push(section('自我评价', p.selfEval ? [p.selfEval] : []));

  return parts.filter(Boolean).join('\n').trim();
}

// 板块标题识别：把历史纯文本简历解析回结构化数据
const SECTION_RULES = [
  { key: 'education', re: /^(教育背景|教育经历|学历|education)/i },
  { key: 'experience', re: /^(工作经历|实习经历|实践经历|工作\/实习经历|experience|internship)/i },
  { key: 'projects', re: /^(项目经历|项目经验|项目|projects?)/i },
  { key: 'skills', re: /^(个人技能|专业技能|技能特长|技能|技术栈|skills?)/i },
  { key: 'certificates', re: /^(证书|获奖|证书\/获奖|荣誉|奖项|certificates?)/i },
  { key: 'selfEval', re: /^(自我评价|个人总结|自我介绍|个人优势|summary)/i },
];

function detectSection(text) {
  const t = text.replace(/^[\s·•\-*]+/, '').trim();
  for (const r of SECTION_RULES) {
    const m = t.match(r.re);
    if (m) return { key: r.key, rest: t.slice(m[0].length).replace(/^[\s:：]+/, '').trim() };
  }
  return null;
}

const splitEntry = (text) => {
  // "XX公司 前端实习生 2025.06-2025.09" -> org/role/period
  const period = text.match(/(\d{4}[./年-]\d{1,2}\s*[-—~至到]\s*(\d{4}[./年-]\d{1,2}|至今|现在))|(\d{4}[./年-]\d{1,2})/);
  const periodText = period ? period[0] : '';
  const rest = periodText ? text.replace(periodText, ' ').trim() : text.trim();
  const tokens = rest.split(/\s+/).filter(Boolean);
  return { head: tokens[0] || '', role: tokens.slice(1).join(' '), period: periodText };
};

// 纯文本 -> 结构化（迁移旧简历 & AI 返回纯文本时的兜底）
function parseTextToProfile(text, targetJob = '') {
  const p = emptyProfile();
  p.basics.targetJob = targetJob || '';
  const lines = String(text || '').split(/\r?\n/).map(line).filter(Boolean);

  let current = null;
  let bucket = [];

  const cleanBullet = (s) => s.replace(/^[\s·•\-*]+/, '').trim();
  const cleanSkill = (s) => s
    .replace(/^(熟悉|掌握|了解|精通|熟练|会用|使用)/, '')
    .replace(/[。；;]+$/, '')
    .trim();

  const flush = () => {
    if (!current || !bucket.length) { bucket = []; return; }
    const body = bucket.join('\n');
    if (current === 'selfEval') {
      p.selfEval = (p.selfEval ? p.selfEval + ' ' : '') + body;
    } else if (current === 'skills') {
      p.skills = body.split(/[、,，\n]+/).map(cleanSkill).filter(Boolean);
    } else if (current === 'certificates') {
      p.certificates = body.split(/\n+/).map(cleanBullet).filter(Boolean);
    } else if (current === 'education') {
      p.education.push({ school: bucket[0], degree: '', major: '', period: '', detail: bucket.slice(1).join(' ') });
    } else {
      const list = current === 'experience' ? p.experience : p.projects;
      let headLine = bucket[0];
      let bullets = bucket.slice(1).map(cleanBullet).filter(Boolean);
      // 历史简历常见"板块：一整句话"的写法，这里把长句拆成"标题 + 若干要点"
      if (!bullets.length) {
        const sentences = headLine.split(/[。；;]/).map((s) => s.trim()).filter(Boolean);
        if (sentences.length > 1) {
          headLine = sentences[0];
          bullets = sentences.slice(1);
        } else {
          const clauses = headLine.split(/[，,]/).map((s) => s.trim()).filter(Boolean);
          if (clauses.length > 1) {
            headLine = clauses[0];
            bullets = clauses.slice(1);
          }
        }
      }
      headLine = headLine.replace(/^(参与|负责|协助|参加|做过)/, '').trim() || headLine;
      const { head, role, period } = splitEntry(headLine);
      list.push(current === 'experience'
        ? { org: head, role, period, bullets: bullets.length ? bullets : [headLine] }
        : { name: head, role, period, bullets: bullets.length ? bullets : [headLine] });
    }
    bucket = [];
  };

  for (const raw of lines) {
    const sec = detectSection(raw);
    if (sec) {
      flush();
      current = sec.key;
      if (sec.rest) bucket.push(sec.rest);
      continue;
    }
    const kv = raw.match(/^(姓名|电话|手机|邮箱|Email|城市|所在地|求职意向|个人网站|主页)[：:]\s*(.*)$/i);
    if (kv) {
      const k = kv[1].toLowerCase();
      const v = kv[2].trim();
      if (k === '姓名') p.basics.name = v;
      else if (k === '电话' || k === '手机') p.basics.phone = v;
      else if (k === '邮箱' || k === 'email') p.basics.email = v;
      else if (k === '城市' || k === '所在地') p.basics.city = v;
      else if (k === '求职意向') p.basics.targetJob = v;
      else p.basics.website = v;
      continue;
    }
    bucket.push(raw);
  }
  flush();

  // 没有任何板块标题的纯段落：整体归入项目经历，避免内容丢失
  if (!p.education.length && !p.experience.length && !p.projects.length && !p.selfEval && !p.skills.length) {
    const body = lines.filter((l) => !/^(姓名|电话|手机|邮箱|求职意向)[：:]/.test(l));
    if (body.length) p.projects.push({ name: '经历描述', role: '', period: '', bullets: body });
  }
  return normalizeProfile(p);
}

// 统计信息：字数、条目数，用于"一页纸"提示
function profileStats(profile) {
  const p = normalizeProfile(profile);
  const text = profileToText(p);
  return {
    chars: text.replace(/\s/g, '').length,
    education: p.education.length,
    experience: p.experience.length,
    projects: p.projects.length,
    skills: p.skills.length,
    certificates: p.certificates.length,
  };
}

// 尝试把大模型返回的文本解析成 profile（容忍多余说明文字 / 代码块包裹）
// 解析失败或内容明显为空时返回 null，由调用方走本地兜底
function tryParseProfile(raw) {
  if (!raw) return null;
  const m = String(raw).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const p = normalizeProfile(JSON.parse(m[0]));
    const empty = !p.education.length && !p.experience.length && !p.projects.length
      && !p.skills.length && !p.selfEval;
    return empty ? null : p;
  } catch (e) {
    return null;
  }
}

module.exports = {
  emptyProfile, normalizeProfile, profileToText, parseTextToProfile, profileStats, tryParseProfile,
};
