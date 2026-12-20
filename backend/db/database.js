// 数据库连接：Node 22 内置 SQLite（node:sqlite），无需任何原生编译依赖
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'resume_assistant.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;'); // 打开外键约束（老师要求：表间关系必须真实生效）

// 启动时执行建表脚本（脚本本身是幂等的，可重复执行）
db.exec(fs.readFileSync(path.join(__dirname, 'init.sql'), 'utf8'));

// 旧库升级迁移：补齐后续版本新增的列
const resumeCols = db.prepare('PRAGMA table_info(resumes)').all().map((c) => c.name);
if (!resumeCols.includes('final_content')) db.exec('ALTER TABLE resumes ADD COLUMN final_content TEXT');
if (!resumeCols.includes('source')) db.exec("ALTER TABLE resumes ADD COLUMN source TEXT DEFAULT 'manual'");

const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
if (!userCols.includes('avatar')) db.exec('ALTER TABLE users ADD COLUMN avatar TEXT');

module.exports = db;
