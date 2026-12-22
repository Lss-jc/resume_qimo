-- =============================================================
-- 简历优化建议助手 · 建表脚本 + 初始化数据（幂等，可重复执行）
-- 数据库：SQLite（部署到 Supabase 时改为 PostgreSQL，语法基本兼容，
--         AUTOINCREMENT 换成 SERIAL / GENERATED ... IDENTITY 即可）
-- =============================================================

-- 用户表：role 区分 学生 / 社会工作者 两类目标用户
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,      -- 主键
  username      TEXT NOT NULL UNIQUE,                  -- 用户名（唯一，加索引）
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,                         -- bcrypt 哈希，绝不存明文
  role          TEXT NOT NULL DEFAULT 'student',       -- student=学生 / worker=社会工作者
  avatar        TEXT,                                   -- 自定义头像（base64 data URL，可空）
  created_at    TEXT DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);

-- 简历表：外键 user_id -> users.id， CASCADE 保证删用户时简历一并清理
-- source 标记简历来源（手写 manual / AI 生成 ai）；final_content 存 AI 融合后的终稿
-- profile 存结构化简历 JSON（模板渲染与精准修改的唯一数据源）
-- template 选择排版模板；content 由 profile 自动生成的纯文本，供规则引擎与大模型阅读
CREATE TABLE IF NOT EXISTS resumes (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,      -- 主键
  user_id       INTEGER NOT NULL,                       -- 外键：属于哪个用户
  title         TEXT NOT NULL,                          -- 简历标题
  target_job    TEXT DEFAULT '',                       -- 目标岗位（用于优化建议）
  content       TEXT NOT NULL,                         -- 简历正文（由 profile 自动生成）
  final_content TEXT,                                  -- AI 融合生成的终稿（未生成时为空）
  profile       TEXT,                                  -- 结构化简历 JSON
  template      TEXT DEFAULT 'classic',                 -- 排版模板：classic / modern / compact
  source        TEXT DEFAULT 'manual',                -- manual=手写 / ai=AI 生成初稿
  status        TEXT NOT NULL DEFAULT 'draft',        -- draft/optimized/final
  created_at    TEXT DEFAULT (datetime('now','localtime')),
  updated_at    TEXT DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_resumes_user  ON resumes(user_id);   -- 常用索引：按用户查简历
CREATE INDEX IF NOT EXISTS idx_resumes_title ON resumes(title);     -- 常用索引：标题搜索

-- 优化建议表：外键 resume_id -> resumes.id，一份简历可有多条建议
-- patch 存可精确定位的修改补丁(JSON)，question 存需要用户补充的事实追问(JSON)
-- is_apopted 标记用户是否认可；applied 标记补丁是否已真实写入简历
CREATE TABLE IF NOT EXISTS suggestions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,       -- 主键
  resume_id   INTEGER NOT NULL,                         -- 外键：针对哪份简历
  type        TEXT NOT NULL,                            -- quantification/verb/length/keyword/vague
  original    TEXT DEFAULT '',                         -- 问题原文摘录
  suggestion  TEXT NOT NULL,                            -- 修改建议
  reason      TEXT NOT NULL,                            -- 为什么要改
  patch       TEXT,                                    -- 可应用的修改补丁 JSON
  question    TEXT,                                    -- 追问表单 JSON（绝不替用户编造事实）
  is_adopted  INTEGER NOT NULL DEFAULT 0,              -- 是否已采纳（0/1）
  applied     INTEGER NOT NULL DEFAULT 0,              -- 补丁是否已写入简历（0/1）
  created_at  TEXT DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_suggestions_resume ON suggestions(resume_id);

-- AI 智能体对话记录表：保存用户与简历顾问的问答历史
CREATE TABLE IF NOT EXISTS ai_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,        -- 主键
  user_id    INTEGER NOT NULL,                         -- 外键：哪个用户的对话
  role       TEXT NOT NULL,                            -- user=提问 / assistant=回答
  content    TEXT NOT NULL,                            -- 消息内容
  created_at TEXT DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ai_messages_user ON ai_messages(user_id);

-- -------------------------------------------------------------
-- 初始化数据（演示用）：测试账号 test / 123456
-- 下方 password_hash 是该密码经 bcrypt 加密后的固定值（10 轮加盐）
-- -------------------------------------------------------------
INSERT OR IGNORE INTO users (id, username, email, password_hash, role) VALUES
  (1, 'test', 'test@example.com', '$2a$10$qHdjVMwK9rEFqc/oCwc9V.anbmEj4PANgQFCA5rUEPd8gZhiZIjlq', 'student');

-- 演示简历：profile 字段即结构化数据，content 由 profile 自动生成（见 database.js 启动时归一）
INSERT OR IGNORE INTO resumes (id, user_id, title, target_job, content, profile, template, status) VALUES
  (1, 1, '我的求职简历（示例）', '前端开发工程师',
   '个人技能：熟悉 HTML、CSS、JavaScript，了解 Vue 框架。
项目经历：参与校园二手交易平台项目，负责前端页面开发，协助后端联调。
实践经历：负责社团宣传物料制作，参与组织 3 场活动。
自我评价：吃苦耐劳，学习能力 strong，希望获得一份前端开发工作。',
   '{"basics":{"name":"李明","phone":"13800000000","email":"liming@example.com","city":"广州","website":"github.com/liming","targetJob":"前端开发工程师"},"education":[{"school":"某某大学","major":"计算机科学与技术","degree":"本科 · 大三在读","period":"2023.09 - 2027.06","detail":""}],"experience":[{"org":"校社团联合会","role":"宣传部干事","period":"2024.09 - 2025.06","bullets":["负责社团宣传物料制作","参与组织 3 场活动"]}],"projects":[{"name":"校园二手交易平台","role":"前端开发","period":"2025.03 - 2025.06","bullets":["负责前端页面开发","协助后端联调"]}],"skills":["HTML","CSS","JavaScript","Vue"],"certificates":[],"selfEval":"吃苦耐劳，学习能力 strong，希望获得一份前端开发工作。"}',
   'classic', 'draft'),
  (2, 1, '社会工作者求职简历（示例）', '社区服务专员',
   '教育背景：社会工作专业本科毕业。
工作经历：负责社区老年人探访工作，参与组织社区志愿活动，协助整理居民档案。
技能证书：社会工作师（初级）。
自我评价：有耐心，善于沟通，热爱公益事业。',
   '{"basics":{"name":"王芳","phone":"13900000000","email":"","city":"成都","website":"","targetJob":"社区服务专员"},"education":[{"school":"某某大学","major":"社会工作","degree":"本科","period":"2020.09 - 2024.06","detail":""}],"experience":[{"org":"XX街道社区服务中心","role":"实习社工","period":"2024.03 - 2024.09","bullets":["负责社区老年人探访工作","参与组织社区志愿活动","协助整理居民档案"]}],"projects":[],"skills":["个案工作","小组工作","社区工作"],"certificates":["社会工作师（初级）"],"selfEval":"有耐心，善于沟通，热爱公益事业。"}',
   'modern', 'draft');

INSERT OR IGNORE INTO suggestions (resume_id, type, original, suggestion, reason) VALUES
  (1, 'quantification', '参与校园二手交易平台项目',
   '改为：主导校园二手交易平台前端开发，完成 8 个页面，服务 500+ 在校用户',
   '量化成果比“参与”更能证明你的实际贡献');
