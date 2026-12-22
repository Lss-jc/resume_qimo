// 数据库连接：Node 22 内置 SQLite（node:sqlite），无需任何原生编译依赖
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'resume_assistant.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;'); // 打开外键约束（老师要求：表间关系必须真实生效）

// ---------- 1. 旧库升级迁移：必须先补列，再执行建表脚本 ----------
// 原因：init.sql 里已经写入了新列（profile/template/patch…），
// 老库若不先补列，脚本里的 INSERT 会直接报"no such column"。
const colsOf = (table) => db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
const addColumn = (table, name, ddl) => {
  const cols = colsOf(table);
  if (!cols.length) return;               // 表还不存在（新库），交给 init.sql 建表
  if (!cols.includes(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${ddl}`);
};

addColumn('resumes', 'final_content', 'TEXT');
addColumn('resumes', 'source', "TEXT DEFAULT 'manual'");
addColumn('resumes', 'profile', 'TEXT');
addColumn('resumes', 'template', "TEXT DEFAULT 'classic'");
addColumn('users', 'avatar', 'TEXT');
addColumn('suggestions', 'patch', 'TEXT');
addColumn('suggestions', 'question', 'TEXT');
addColumn('suggestions', 'applied', 'INTEGER NOT NULL DEFAULT 0');

// ---------- 2. 建表 + 初始化数据（脚本幂等，可重复执行） ----------
db.exec(fs.readFileSync(path.join(__dirname, 'init.sql'), 'utf8'));

// ---------- 3. 历史简历迁移：只有纯文本 content 的旧数据自动解析成结构化 profile ----------
const { parseTextToProfile, profileToText } = require('../services/profile');
const legacy = db.prepare(
  `SELECT id, content, target_job FROM resumes WHERE profile IS NULL OR profile = ''`
).all();
if (legacy.length) {
  const upd = db.prepare('UPDATE resumes SET profile = ? WHERE id = ?');
  for (const r of legacy) {
    upd.run(JSON.stringify(parseTextToProfile(r.content, r.target_job)), r.id);
  }
  console.log(`[db] 已迁移 ${legacy.length} 份历史简历为结构化数据`);
}

// ---------- 4. content 是派生字段：统一由 profile 生成 ----------
// 保证规则引擎/大模型读到的文本，与模板渲染出来的简历完全一致
const withProfile = db.prepare(
  `SELECT id, profile, content FROM resumes WHERE profile IS NOT NULL AND profile != ''`
).all();
const syncContent = db.prepare('UPDATE resumes SET content = ? WHERE id = ?');
for (const r of withProfile) {
  try {
    const text = profileToText(JSON.parse(r.profile));
    if (text && text !== r.content) syncContent.run(text, r.id);
  } catch (e) { /* profile 损坏时保留原文本，交由读取时兜底解析 */ }
}

module.exports = db;
