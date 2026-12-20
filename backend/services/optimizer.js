// 简历优化建议 · 规则引擎
// 目前用本地规则生成结构化建议；升级点：把 analyze() 内部换成对大模型的调用
// （输入简历文本，输出 JSON 建议数组），函数签名不变，前后端代码零改动。
const WEAK_VERBS = ['负责', '参与', '协助', '了解', '做过', '参加'];

function excerptOf(text, max = 40) {
  return text.length > max ? text.slice(0, max) + '…' : text;
}

function analyze(content, targetJob) {
  const list = [];
  const lines = content.split(/\n+/).map(s => s.trim()).filter(Boolean);

  // 规则 1：量化不足 —— 全文没有任何数字
  if (!/\d/.test(content)) {
    list.push({
      type: 'quantification',
      original: '（全文未出现任何数字）',
      suggestion: '为关键经历补充量化成果，例如“完成 8 个页面”“服务 500+ 用户”“效率提升 30%”',
      reason: '数字化成果可信度远高于形容词，是 HR 筛选简历的重要依据',
    });
  }

  // 规则 2：弱动词 —— “负责/参与/协助”等词弱化了你的贡献
  for (const line of lines) {
    const hit = WEAK_VERBS.find(v => line.includes(v));
    if (hit) {
      list.push({
        type: 'verb',
        original: excerptOf(line),
        suggestion: `把“${hit}”换成更能体现主导性的动词：主导 / 设计 / 独立完成 / 推动 / 上线`,
        reason: `“${hit}”无法体现个人贡献度，容易被理解为旁观者角色`,
      });
    }
  }

  // 规则 3：目标岗位关键词缺失 —— 简历里没有出现目标岗位相关的关键词
  if (targetJob) {
    const keywords = {
      '前端': ['前端', '页面', '组件', '浏览器', '性能'],
      '开发': ['项目', '开发', '代码', '调试'],
      '社工': ['个案', '小组', '社区', '服务对象', '评估'],
    };
    const matched = Object.keys(keywords).filter(k => targetJob.includes(k));
    const pool = matched.flatMap(k => keywords[k]).filter(k => !content.includes(k));
    if (pool.length > 0) {
      list.push({
        type: 'keyword',
        original: `目标岗位：${targetJob}`,
        suggestion: `补充与该岗位相关的关键词（如：${pool.slice(0, 5).join('、')}），并放到技能或经历描述中`,
        reason: '简历筛选常按岗位关键词检索，缺少关键词会直接漏筛',
      });
    }
  }

  // 规则 4：篇幅过短
  if (content.length < 120) {
    list.push({
      type: 'length',
      original: `当前正文约 ${content.length} 字`,
      suggestion: '补充教育背景、项目/实践经历（每条按“背景 + 动作 + 成果”三段式展开），全文 300-600 字为宜',
      reason: '内容过短无法支撑面试提问，也显得准备不足',
    });
  }

  // 规则 5：空泛自评 —— 出现“吃苦耐劳/学习能力强”等套话
  const vagueWords = ['吃苦耐劳', '学习能力', 'strong', '精通'];
  for (const line of lines) {
    const hit = vagueWords.find(v => line.includes(v));
    if (hit) {
      list.push({
        type: 'vague',
        original: excerptOf(line),
        suggestion: '删掉空泛形容，改为可验证的事实，如“两周内自学 Vue Router 并完成路由改造”',
        reason: '无法验证的自评是无效信息，用事例代替形容词',
      });
    }
  }

  // 规则 6：混入英文单词/语病风险（中英混杂等）
  for (const line of lines) {
    if (/[a-zA-Z]{4,}/.test(line) && /[\u4e00-\u9fa5]/.test(line)) {
      const m = line.match(/[a-zA-Z]{4,}/);
      if (m && !['HTML', 'CSS', 'JavaScript', 'Vue', 'MySQL', 'PostgreSQL', 'GitHub'].includes(m[0])) {
        list.push({
          type: 'format',
          original: excerptOf(line),
          suggestion: `“${m[0]}”疑似中英混杂或拼写错误，检查后统一为规范表达`,
          reason: '细节错误会放大“不细心”的印象',
        });
      }
    }
  }

  return list;
}

module.exports = { analyze };
