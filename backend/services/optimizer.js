// 简历优化建议 · 规则引擎（结构化版）
// 输入 profile（结构化简历），输出建议数组。每条建议可能带：
//   patch    —— 可直接应用的精确修改（定位到板块/条目/要点，含 before/after）
//   question —— 需要用户补充的事实（绝不替用户编造数字或经历）
// 约定：凡是涉及"数字/规模/成果"的缺失，一律走 question 追问，由用户自己填。

const { normalizeProfile, profileToText } = require('./profile');

const WEAK_VERBS = ['负责', '参与', '协助', '了解', '做过', '参加'];
const STRONG_VERBS = ['主导', '独立完成', '设计', '推动', '搭建', '上线', '优化'];
const VAGUE_WORDS = ['吃苦耐劳', '学习能力', 'strong', '精通', '热爱', '积极', '认真负责'];
const TECH_WHITELIST = ['HTML', 'CSS', 'JavaScript', 'TypeScript', 'Vue', 'React', 'Node', 'MySQL',
  'PostgreSQL', 'GitHub', 'Python', 'Java', 'Spring', 'SQL', 'Excel', 'Word', 'PPT', 'Photoshop'];

const clip = (t, max = 46) => (t && t.length > max ? t.slice(0, max) + '…' : t || '');

// 遍历所有"要点"，统一给出 (section, index, bulletIndex, text)
function eachBullet(p) {
  const out = [];
  p.experience.forEach((e, i) => e.bullets.forEach((b, bi) =>
    out.push({ section: 'experience', index: i, bulletIndex: bi, text: b, label: e.org || '工作经历' })));
  p.projects.forEach((e, i) => e.bullets.forEach((b, bi) =>
    out.push({ section: 'projects', index: i, bulletIndex: bi, text: b, label: e.name || '项目经历' })));
  return out;
}

function analyze(profile, opts = {}) {
  const p = normalizeProfile(profile);
  const targetJob = opts.targetJob || p.basics.targetJob || '';
  const list = [];
  const add = (item) => list.push(item);

  // ---------- 1. 联系方式完整性（HR 第一眼看的） ----------
  const b = p.basics;
  const missingContact = [];
  if (!b.name) missingContact.push('姓名');
  if (!b.phone) missingContact.push('电话');
  if (!b.email) missingContact.push('邮箱');
  if (missingContact.length) {
    add({
      type: 'contact',
      original: '基本信息：' + [b.name, b.phone, b.email].filter(Boolean).join(' / ') || '（未填写）',
      suggestion: `补充${missingContact.join('、')}，这些是 HR 联系你的唯一途径`,
      reason: '缺少联系方式的简历等于放弃面试机会',
    });
  }

  // ---------- 2. 弱动词：给出可确认的改写补丁（由用户判断是否属实） ----------
  for (const item of eachBullet(p)) {
    const hit = WEAK_VERBS.find((v) => item.text.includes(v));
    if (!hit) continue;
    const after = item.text.split(hit).join(hit === '了解' ? '掌握' : '主导');
    add({
      type: 'verb',
      original: clip(item.text),
      suggestion: `“${hit}”弱化了你的贡献。若确实是你主导的，可改为“主导”；若只是配合，建议保留并补充你具体负责的部分`,
      reason: `“${hit}”容易被理解为旁观者角色`,
      patch: {
        section: item.section, index: item.index, bulletIndex: item.bulletIndex,
        before: item.text, after,
        confirm: `请确认：这条经历确实是你主导的吗？（“${item.text}” → “${after}”）`,
      },
    });
  }

  // ---------- 3. 量化不足：追问，不编造 ----------
  for (const item of eachBullet(p)) {
    if (/\d/.test(item.text)) continue;
    add({
      type: 'quantification',
      original: clip(item.text),
      suggestion: '补充可验证的数字（规模/数量/周期/提升幅度），没有确切数字就写你实际负责的范围',
      reason: '量化成果比形容词可信得多，是 HR 筛选的重要依据',
      question: {
        prompt: `「${item.label}」这条经历有什么可以量化的数字？`,
        placeholder: '例如：服务 500+ 在校用户 / 完成 8 个页面 / 3 天内上线 / 效率提升 30%',
        hint: '填不出来的可以留空跳过，不要编造',
        section: item.section, index: item.index, bulletIndex: item.bulletIndex,
        base: item.text,
        template: `${item.text}（{你的数字}）`,
      },
    });
  }

  // ---------- 4. 空泛自评 ----------
  if (p.selfEval) {
    const hit = VAGUE_WORDS.find((v) => p.selfEval.includes(v));
    if (hit) {
      add({
        type: 'vague',
        original: clip(p.selfEval),
        suggestion: '删掉无法验证的形容词，改成一件可查证的小事',
        reason: '“' + hit + '”这类自评人人都会写，不构成区分度',
        question: {
          prompt: '用一件具体小事替代空泛自评，你做过什么能证明它？',
          placeholder: '例如：两周内自学 Vue Router 并完成路由改造 / 独立组织 3 场社区活动',
          hint: '写事实，不要写形容词',
          section: 'selfEval',
          template: '{你的事例}',
        },
      });
    }
  }

  // ---------- 5. 目标岗位关键词 ----------
  if (targetJob) {
    const keywords = {
      '前端': ['组件', '浏览器', '性能', '响应式', '工程化'],
      '开发': ['调试', '联调', '代码规范', '版本管理'],
      '社工': ['个案', '小组', '社区', '服务对象', '评估', '督导'],
      '设计': ['原型', '视觉', '交互', '规范'],
      '运营': ['转化', '留存', '活动', '数据复盘'],
    };
    const matched = Object.keys(keywords).filter((k) => targetJob.includes(k));
    const pool = matched.flatMap((k) => keywords[k]).filter((k) => !profileToText(p).includes(k));
    if (pool.length) {
      add({
        type: 'keyword',
        original: '目标岗位：' + targetJob,
        suggestion: `简历里缺少这些岗位常见词：${pool.slice(0, 5).join('、')}。若你确实具备，写进技能或对应经历里`,
        reason: '简历初筛常按岗位关键词检索，缺词容易被漏掉',
      });
    }
  }

  // ---------- 6. 篇幅 ----------
  const chars = profileToText(p).replace(/\s/g, '').length;
  if (chars < 180) {
    add({
      type: 'length',
      original: `当前正文约 ${chars} 字`,
      suggestion: '学生建议 300–500 字（一页纸），社招 500–800 字。每条经历按“背景 + 动作 + 成果”三段式展开',
      reason: '内容过短无法支撑面试提问，也显得准备不足',
    });
  }

  // ---------- 7. 中英混杂 ----------
  for (const item of eachBullet(p)) {
    const m = item.text.match(/[a-zA-Z]{4,}/);
    if (m && /[\u4e00-\u9fa5]/.test(item.text) && !TECH_WHITELIST.includes(m[0])) {
      add({
        type: 'format',
        original: clip(item.text),
        suggestion: `“${m[0]}”疑似中英混杂或拼写错误，确认后统一为规范表达`,
        reason: '细节错误会放大“不细心”的印象',
      });
    }
  }

  // ---------- 8. 必备板块缺失 ----------
  if (!p.education.length) {
    add({ type: 'section', original: '（缺少教育背景）', suggestion: '补充教育背景：学校 / 专业 / 学历 / 时间', reason: '教育背景是简历的基础信息，缺失会被直接询问' });
  }
  if (!p.experience.length && !p.projects.length) {
    add({ type: 'section', original: '（缺少经历板块）', suggestion: '补充至少一段项目或实践经历', reason: '没有经历内容，简历无法支撑任何面试问题' });
  }

  return list;
}

module.exports = { analyze };
