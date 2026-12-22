// 把演示简历（id 1 / 2）重置为 init.sql 里的结构化示例数据
// 用途：老库升级后，让示例简历在模板里呈现出完整结构（姓名/联系方式/教育/经历分板块）
// 用法：在项目根目录执行  node scripts/refresh-demo.js
const fs = require('fs');
const path = require('path');

const db = require('../backend/db/database'); // 加载即完成建表、列迁移与 content 归一
const { profileToText } = require('../backend/services/profile');

const sql = fs.readFileSync(path.join(__dirname, '..', 'backend', 'db', 'init.sql'), 'utf8');
const profiles = [...sql.matchAll(/'(\{"basics":.*?\})'/g)].map((m) => m[1]);
const TEMPLATE = { 1: 'classic', 2: 'modern' };

if (!profiles.length) {
  console.error('未在 init.sql 中找到演示 profile，请检查脚本格式');
  process.exit(1);
}

profiles.forEach((p, i) => {
  const id = i + 1;
  const row = db.prepare('SELECT id, title FROM resumes WHERE id = ? AND user_id = 1').get(id);
  if (!row) {
    console.log('跳过（该简历不存在）:', id);
    return;
  }
  const text = profileToText(JSON.parse(p));
  db.prepare('UPDATE resumes SET profile = ?, content = ?, template = ? WHERE id = ?')
    .run(p, text, TEMPLATE[id] || 'classic', id);
  console.log('已重置演示简历:', id, row.title);
});

console.log('完成。刷新浏览器即可看到结构化示例简历。');
