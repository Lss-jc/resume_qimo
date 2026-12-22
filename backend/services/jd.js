// 岗位 JD 匹配分析：粘贴 JD -> 提取要求 -> 对照简历给出匹配度与缺口
// 有大模型时用模型抽取要求（更准），无 Key 时用词典 + 正则兜底，保证功能可用。

const { normalizeProfile, profileToText } = require('./profile');
const llm = require('./llm');

// 常见技能词库（兜底抽取用）
const DICT = {
  tech: ['Vue', 'React', 'Angular', 'Node', 'TypeScript', 'JavaScript', 'HTML', 'CSS', 'Webpack', 'Vite',
    'Python', 'Java', 'Spring', 'MySQL', 'PostgreSQL', 'Redis', 'MongoDB', 'Git', 'Linux', 'Docker',
    'SQL', 'Excel', 'PPT', 'Word', 'Photoshop', 'Figma', 'Axure', '数据分析', '机器学习'],
  social: ['个案工作', '小组工作', '社区工作', '社会调查', '需求评估', '服务对象', '督导', '个案管理',
    '活动策划', '志愿者管理', '心理辅导', '危机干预', '家庭服务', '青少年服务', '老年服务', '残障服务'],
  soft: ['沟通能力', '团队协作', '抗压能力', '学习能力', '责任心', '组织能力', '协调能力', '文案', '演讲'],
  cert: ['社会工作师', '教师资格证', '心理咨询师', '计算机二级', '英语四级', '英语六级', '雅思', '托福', '驾照'],
};

// 硬性要求：学历 / 年限 / 证书
const DEGREE_RANK = { '博士': 4, '硕士': 3, '研究生': 3, '本科': 2, '大专': 1, '专科': 1 };

function extractKeywords(text) {
  const found = new Map();
  const add = (word, kind) => { if (word && !found.has(word)) found.set(word, kind); };
  const lower = text.toLowerCase();
  for (const [kind, words] of Object.entries(DICT)) {
    for (const w of words) if (lower.includes(w.toLowerCase())) add(w, kind);
  }
  // 英文技术词兜底（连续英文/点号，如 Vue3、Node.js）
  for (const m of text.match(/[A-Za-z][A-Za-z0-9+#.\-]{2,}/g) || []) {
    const w = m.replace(/\.js$/i, '').trim();
    if (w.length >= 3 && !found.has(w) && !/^(and|the|for|with|you|our)$/i.test(w)) add(w, 'tech');
  }
  // 去掉被其他关键词包含的碎片（如 MySQL 已命中时不再单列 SQL）
  const all = [...found.keys()];
  const result = all
    .filter((w) => !all.some((o) => o !== w && o.toLowerCase().includes(w.toLowerCase())))
    .map((word) => ({ word, kind: found.get(word) }));
  return result;
}

// 「优先 / 加分 / 更佳」属于加分项，不该当硬性门槛卡掉候选人
const OPTIONAL_RE = /优先|加分|更佳|更优|尤佳|最好|有.+者佳/;
const isOptional = (text, idx, len) =>
  OPTIONAL_RE.test(text.slice(Math.max(0, idx - 16), idx + len + 16));

function extractHard(text) {
  const hard = [];
  const degIdx = Object.keys(DEGREE_RANK).map((d) => ({ d, i: text.indexOf(d) })).filter((x) => x.i >= 0)
    .sort((a, b) => b.d.length - a.d.length)[0];
  if (degIdx) {
    hard.push({ type: 'degree', label: '学历要求', value: degIdx.d, optional: isOptional(text, degIdx.i, degIdx.d.length) });
  }

  const years = text.match(/(\d+)\s*年以上|(\d+)\s*-\s*(\d+)\s*年|经验\s*(\d+)\s*年/);
  if (years) {
    const n = Number(years[1] || years[2] || years[4] || 0);
    if (n) {
      hard.push({
        type: 'years', label: '经验年限', value: `${n} 年以上`,
        optional: isOptional(text, years.index, years[0].length),
      });
    }
  }
  for (const c of DICT.cert) {
    const i = text.indexOf(c);
    if (i >= 0) hard.push({ type: 'cert', label: '证书要求', value: c, optional: isOptional(text, i, c.length) });
  }
  const freshIdx = text.search(/应届|实习生|在校/);
  if (freshIdx >= 0) hard.push({ type: 'fresh', label: '身份要求', value: '应届/在校可投', optional: false });
  return hard;
}

// 关键词该补到哪个板块
const WHERE = {
  tech: '专业技能',
  social: '工作/实习或项目经历',
  soft: '自我评价或经历描述中举例说明',
  cert: '证书/获奖',
};

async function match(profile, jdText, opts = {}) {
  const p = normalizeProfile(profile);
  const resumeText = profileToText(p);
  const jd = String(jdText || '').trim();
  if (!jd) return { score: 0, error: '请粘贴岗位 JD 内容' };

  let keywords = extractKeywords(jd);
  let hard = extractHard(jd);
  let source = 'local';

  // 有大模型时让模型抽取，结果更贴近真实 JD 表述
  if (llm.available) {
    try {
      const raw = await llm.chat(
        [
          { role: 'system', content: '你是招聘专家。从岗位JD中提取要求，只输出JSON，不要解释。格式：{"keywords":[{"word":"技能词","kind":"tech|social|soft|cert"}],"hard":[{"type":"degree|years|cert|fresh","value":"具体要求"}]}。keywords 最多 12 个，只提取明确写出的技能/证书/能力词。' },
          { role: 'user', content: jd.slice(0, 3000) },
        ],
        { temperature: 0.2 }
      );
      const m = raw && raw.match(/\{[\s\S]*\}/);
      if (m) {
        const parsed = JSON.parse(m[0]);
        if (Array.isArray(parsed.keywords) && parsed.keywords.length) {
          keywords = parsed.keywords.slice(0, 12).map((k) => ({ word: String(k.word || ''), kind: k.kind || 'tech' })).filter((k) => k.word);
          source = 'ai';
        }
        if (Array.isArray(parsed.hard) && parsed.hard.length) {
          hard = parsed.hard.map((h) => ({ type: h.type, label: labelOf(h.type), value: String(h.value || '') })).filter((h) => h.value);
        }
      }
    } catch (e) { /* 抽取失败则继续用本地结果 */ }
  }

  const lowerResume = resumeText.toLowerCase();
  const matched = [];
  const missing = [];
  for (const k of keywords) {
    const hit = lowerResume.includes(k.word.toLowerCase());
    (hit ? matched : missing).push({ ...k, where: WHERE[k.kind] || '专业技能' });
  }

  // 硬性要求核对
  const hardResult = hard.map((h) => {
    let met = null;
    if (h.type === 'degree') {
      const mine = p.education.map((e) => e.degree + e.detail).join(' ');
      const myRank = Object.entries(DEGREE_RANK).reduce((acc, [d, r]) => (mine.includes(d) ? Math.max(acc, r) : acc), 0);
      const need = DEGREE_RANK[Object.keys(DEGREE_RANK).find((d) => h.value.includes(d))] || 0;
      met = myRank ? myRank >= need : null;
    } else if (h.type === 'cert') {
      met = resumeText.includes(h.value.replace(/要求|证书/g, '').trim());
    } else if (h.type === 'years') {
      const n = Number((h.value.match(/\d+/) || [0])[0]);
      const myYears = (p.experience.map((e) => e.period).join(' ') + p.experience.map((e) => e.bullets.join(' ')).join(' '));
      met = n === 0 ? true : /\d{4}/.test(myYears) ? null : false;
    } else if (h.type === 'fresh') {
      met = /在读|应届|实习|大三|大四/.test(resumeText) ? true : null;
    }
    return { ...h, met };
  });

  // 评分：关键词覆盖率占 75%，硬性要求占 25%（加分项不参与评分）
  const total = keywords.length || 1;
  const kwScore = matched.length / total;
  const musts = hardResult.filter((h) => !h.optional);
  const hardKnown = musts.filter((h) => h.met !== null);
  const hardScore = hardKnown.length ? hardKnown.filter((h) => h.met).length / hardKnown.length : 1;
  const score = Math.round((kwScore * 0.75 + hardScore * 0.25) * 100);

  const advice = [];
  if (missing.length) {
    advice.push(`优先补齐这些关键词（放进「${missing[0].where}」）：${missing.slice(0, 6).map((m) => m.word).join('、')}`);
  }
  for (const h of hardResult) {
    if (h.optional) {
      if (h.met !== true) advice.push(`加分项「${h.label}：${h.value}」你没有，满足会更占优，但不影响投递`);
      continue;
    }
    if (h.met === false) advice.push(`硬性要求未满足：${h.label}「${h.value}」，若确实不具备建议换投更匹配的岗位`);
    if (h.met === null) advice.push(`${h.label}「${h.value}」简历里看不出，请确认写清楚了`);
  }
  if (score >= 80) advice.push('匹配度不错，重点打磨经历描述的量化成果即可');
  if (!advice.length) advice.push('简历已覆盖 JD 的大部分要求');

  return {
    score,
    source,
    total: keywords.length,
    matched,
    missing,
    hard: hardResult,
    advice,
    stats: { chars: resumeText.replace(/\s/g, '').length },
  };
}

function labelOf(type) {
  return { degree: '学历要求', years: '经验年限', cert: '证书要求', fresh: '身份要求' }[type] || '要求';
}

module.exports = { match, extractKeywords };
