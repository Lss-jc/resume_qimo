# 简历优化建议助手（Resume Assistant）

面向**学生与社会工作者**的简历优化与生成工具，内置 **AI 简历顾问智能体**，完整闭环：

**AI 顾问随时答疑 → AI 生成结构化初稿 → 岗位 JD 匹配分析 → 优化建议逐条「应用」真实改写 → 终稿润色 → 套用 A4 模板打印/导出 PDF**

平台化设计：**工作台数据看板 / 桌面侧边栏 + 移动端底部一键导航 / 自定义头像上传 / 个人中心 / 多栏站点页脚导航 / 鼠标雪花轨迹粒子 / 图片封面板块卡片（悬停升起回落）**。

简历能力：**结构化分板块填写（基本信息/教育/经历/项目/技能/证书/自评） / 三套 A4 模板（经典单栏·现代双栏·紧凑社招）实时切换 / 岗位 JD 匹配度分析 / 建议带「改前→改后」对照并真实写入 / 缺数字时追问而不是替用户编造 / 一份底稿另存多个岗位版本 / 超出一页提醒**。

视觉主题：**东京喰種（Tokyo Ghoul）暗黑绯红风格** —— 黑 / 骨白 / 绯红三色体系、墨迹噪点背景、多张官方风格素材分页面轮换（`frontend/public/img/`，全部来自用户提供的素材图，**不使用 AI 生成图片**；CSS `background-size: cover` 等比自适应裁剪、不拉伸，并按区域设定取景焦点）、竖排「東京喰種」题字与朱印「喰」。成品简历预览页保持白纸黑字，不受暗色主题与打印影响。

技术栈：**Vue3 + Vite 前端 / Node.js(Express) 后端 / SQLite 数据库（四表 + 外键 + 索引）+ OpenAI 兼容大模型接口**

> 智能体采用 OpenAI 兼容协议（DeepSeek / Kimi / 通义 / 豆包均可），在 `.env` 配置 `AI_API_KEY` 即启用真实大模型；
> 未配置时自动降级为本地知识库+模板模式，全部功能仍可走通（答辩演示不依赖网络与额度）。

> **在线访问（已部署，公网可访问）**：http://47.112.3.157
>
> **注意**：本机的 `http://localhost:3000` 只是本地调试地址，不是交付地址。老师要求的“公网访问”请打开上面这条阿里云地址（部署在阿里云 ECS，Nginx 80 端口反代 + pm2 守护 + 开机自启）。

## 一、本地运行（5 分钟跑通）

前置：Node.js ≥ 22.5（使用了内置 SQLite，零原生编译依赖）

**方式一：一条龙启动（推荐，答辩演示用）** —— 在项目根目录依次执行：

```bash
npm run install:all          # 安装后端与前端依赖
npm run build                # 构建前端到 frontend/dist
npm start                    # 启动后端并同时托管前端 → http://localhost:3000
```

首次启动会自动建表并写入演示数据（`backend/data/resume_assistant.db`），浏览器打开 <http://localhost:3000> 即可。

**方式二：开发模式（前后端分离，改代码热更新）**

```bash
# 终端 1：后端
cd backend
cp .env.example .env        # Windows: copy .env.example .env
npm install
npm start                    # http://localhost:3000

# 终端 2：前端（Vite 已配置 /api 代理到 3000）
cd frontend
npm install
npm run dev                  # http://localhost:5173
```

测试账号：**test / 123456**（或直接注册新账号，注册时选择"学生"或"社会工作者"）

## 二、目录结构

```
backend/
  server.js            入口：路由挂载 + 静态托管 + 错误兜底
  db/init.sql          建表脚本 + 初始化数据（幂等可重复执行）★考核材料
  db/database.js        SQLite 连接 + 旧库列迁移（node:sqlite）
  routes/auth.js       注册 / 登录 / 我的信息 / 自定义头像（base64 存库）
  routes/resumes.js    简历 CRUD（结构化 profile）、搜索分页、优化、应用补丁、JD 匹配、终稿、另存版本
  routes/ai.js         智能体三能力：问答 / 生成初稿 /（终稿见 resumes）
  routes/stats.js      工作台统计（简历数/定稿数/建议采纳/AI 咨询量）
  middleware/auth.js   JWT 鉴权中间件（权限控制核心）
  services/llm.js     大模型调用封装（OpenAI 兼容，无 key 自动降级）
  services/optimizer.js 优化建议规则引擎（联系方式/弱动词/量化/空泛/关键词/篇幅/细节）
  services/profile.js  结构化简历模型：profile ⇄ 纯文本互转、历史纯文本简历自动解析迁移
  services/jd.js        岗位 JD 匹配分析：提取关键词与硬性要求、算匹配度、指出该补到哪个板块
frontend/
  src/api/index.js     axios 接口封装（token 注入 + 401 处理）
  src/stores/user.js  Pinia 状态管理（登录态 + 头像）
  src/components/UserAvatar.vue  头像组件（自定义图片/首字符兜底）
  src/router/index.js 路由 + 登录守卫
  src/views/          7 个业务页面：登录注册 / 工作台看板 / AI 助手 / 简历列表 / 编辑优化 / 成品预览 / 个人中心
  src/components/     UserAvatar（头像）/ SiteFooter（多栏页脚导航）/ SnowTrail（Canvas 雪花鼠标轨迹）/
                      ResumeTemplate（三套 A4 简历模板，打印时白纸黑字）
  src/utils/profile.js 前端结构化简历工具（与后端 profile.js 字段约定一致）
  布局：桌面侧边栏导航 + 移动端底部 Tab 一键跳转（手机/桌面双适配）
  src/style.css       东京喰種主题设计系统（色板/组件/响应式/打印样式）
  public/img/         素材（均由用户提供的 7 张图加工而来，白底图做反色适配暗色主题）：
                      art_kakugan.jpg（工作台 Hero 赫眼主视觉）、art_white_kaneki.jpg（登录页左侧背景）、
                      art_down.jpg（个人中心封面）、art_logo_dark.jpg（工作台底部 Key Visual 横幅）、
                      art_card_dark.jpg（个人中心角色档案卡）、art_butterfly_dark.jpg（简历列表空状态插图）、
                      art_hands.jpg（AI 助手空状态插图）、kaneki_emblem.jpg（品牌徽标/头像兜底）、ai_avatar.jpg（AI 顾问头像）
```

## 三、数据库设计（四表闭环）

| 表 | 说明 | 关键约束 |
|---|---|---|
| users | 用户（role 区分学生/社会工作者，avatar 存自定义头像 base64） | 主键 id，username 唯一+索引 |
| resumes | 简历（profile=结构化 JSON，template=模板，content 由 profile 自动派生，source=手写/AI） | 外键 user_id→users.id（级联删除），user_id/title 建索引 |
| suggestions | 优化建议（patch=可定位的修改补丁，question=需用户补充的事实追问，applied=是否已写入简历） | 外键 resume_id→resumes.id（级联删除），resume_id 建索引 |
| ai_messages | 智能体对话历史 | 外键 user_id→users.id（级联删除），user_id 建索引 |

- 所有查询走后端接口，前端不直连数据库；
- 每个接口都校验 JWT 且 SQL 强制 `user_id = 当前用户`，实现数据权限隔离。

## 四、部署上线（方案 A：阿里云 ECS 一台全包，推荐）

```bash
# 1. 服务器上安装 Node 22 与 pm2
curl -fsSL https://rpm.nodesource.com/setup_22.x | bash - && yum install -y nodejs
npm i -g pm2

# 2. 上传代码（git clone 或 scp），装依赖
cd backend && npm install && cp .env.example .env && vi .env   # 改 JWT_SECRET！
cd ../frontend && npm install && npm run build                  # 产物在 frontend/dist

# 3. pm2 守护启动（重启不丢）
cd ../backend && pm2 start server.js --name resume-app && pm2 save && pm2 startup
```

Nginx 反向代理（`/etc/nginx/conf.d/resume.conf`）：

```nginx
server {
    listen 80;
    server_name 你的公网IP或域名;
    client_max_body_size 10m;
    location / {
        proxy_pass http://127.0.0.1:3000;   # 前后端同一服务，天然同源
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

> 后端 server.js 检测到 `frontend/dist` 存在时会自动托管前端页面，所以 **只需守护一个进程**。
> 数据备份：`backend/data/resume_assistant.db` 定期 `cp` 到备份目录并 `scp` 回本地即可。

**配套部署文件（`deploy/` 目录，可直接照抄）**

| 文件 | 用途 |
|---|---|
| `deploy/ecosystem.config.cjs` | pm2 进程守护配置：`pm2 start deploy/ecosystem.config.cjs && pm2 save` |
| `deploy/nginx.conf` | Nginx 80 端口反向代理到 3000，静态资源长缓存 |
| `deploy/Dockerfile` + `deploy/docker-compose.yml` | 容器化部署（多阶段构建前端，SQLite 数据挂载到数据卷） |
| `deploy/backup.sh` | SQLite 备份脚本，自动保留最近 14 份，可配 crontab |
| `deploy/.env.example` | docker-compose 用的环境变量模板（复制为 `deploy/.env`） |
| `deploy/setup-ecs.sh` | 阿里云 ECS 一键部署脚本：装 Node 22 / pm2 / Nginx、构建前端、配置开机自启与 80 端口反代 |

**一键部署（已有阿里云 ECS 时）**

```bash
# 1. 本地打包源码后上传到服务器（也可用 git clone）
scp 序号_学号_姓名_简历优化建议助手.zip root@服务器公网IP:/opt/
# 2. 在服务器上解压到 /opt/resume-assistant（使 backend/server.js 存在）
mkdir -p /opt/resume-assistant && cd /opt/resume-assistant && unzip /opt/序号_学号_姓名_简历优化建议助手.zip && mv resume-assistant/* . && rmdir resume-assistant
# 3. 一键部署（阿里云安全组先放行 TCP 80）
sudo bash deploy/setup-ecs.sh 服务器公网IP
# 4. 浏览器打开 http://服务器公网IP ，测试账号 test / 123456
```

**按量付费省钱：平时关机、答辩当天开机**

- 阿里云 **ECS 按量付费**实例：在控制台点「停止」（**不要点「释放」**），实例配置与云盘数据都保留，停止后不再收实例费，只收少量云盘费；答辩前点「启动」即可，pm2 已配置开机自启，服务会自动拉起，SQLite 数据不丢。
- 若停止后公网 IP 会变化，请提前给实例**绑定弹性公网 IP（EIP）**，这样答辩当天启动后访问地址不变。
- 注意：**包年包月 ECS 与轻量应用服务器关机后仍计费**（套餐费照收），不能用停机省钱；如想省费用，请用按量付费 ECS。
- 可用阿里云云助手/OOS 设置定时启动与停止，避免答辩当天忘记开机。

```bash
# 方式一：pm2（裸机）
cd /opt/resume-assistant
cp deploy/ecosystem.config.cjs ./deploy/ && pm2 start deploy/ecosystem.config.cjs && pm2 save
pm2 logs resume-assistant --lines 100        # 查看运行日志

# 方式二：Docker Compose（已装 Docker 的服务器）
cd deploy && cp .env.example .env && vi .env  # 填 JWT_SECRET / AI_API_KEY
docker compose up -d --build && docker compose logs -f --tail=100

# 定时备份（每天 03:00）
crontab -e
# 0 3 * * * /opt/resume-assistant/deploy/backup.sh >> /var/log/resume-backup.log 2>&1
```

> 当前已完成公网部署：**阿里云 ECS + Nginx + pm2 + SQLite 持久化**，链接见文首；pm2 已配置开机自启，实例停机后重新启动会自动拉起服务。

## 五、部署上线（方案 B：前端 GitHub Pages + 后端阿里云/Render）

1. 前端：`npm run build` 后把 `frontend/dist` 推到仓库 `gh-pages` 分支（或用 Vercel/Netlify 拖拽上传，更快）；
2. 后端：仍按方案 A 部署到阿里云（或 Render 免费版），设 CORS 允许前端域名；
3. 注意：**GitHub Pages 只能放静态前端，跑不了后端和数据库**，所以后端必须另有服务器——单用 GitHub Pages 部署不满足"完整全栈"考核要求。

## 六、迁移到 PostgreSQL / Supabase（可选）

若想用 Supabase 免费托管数据库：`backend/db/init.sql` 中 `INTEGER PRIMARY KEY AUTOINCREMENT` 改为 `SERIAL PRIMARY KEY`，`node:sqlite` 换成 `pg`（npm i pg）即可，表结构完全复用。**若使用 Supabase，请在本 README 明确标注（默认数据库为 PostgreSQL）**。

## 七、环境变量说明（.env.example）

| 变量 | 说明 |
|---|---|
| PORT | 后端端口，默认 3000 |
| JWT_SECRET | 登录令牌签名密钥，**部署前必须改成长随机串** |
| AI_BASE_URL | 大模型 OpenAI 兼容端点，默认 DeepSeek |
| AI_API_KEY | 大模型密钥；**留空则智能体走本地降级模式，功能照常** |
| AI_MODEL | 模型名，默认 deepseek-chat |
| DB_PATH | SQLite 文件路径，默认 backend/data/resume_assistant.db |

## 八、智能体设计说明（答辩讲点）

三个 AI 能力共用一个"简历顾问智能体"人设，且全部**有数据库持久化**：
1. **问答**：`POST /api/ai/chat`，对话历史存 `ai_messages` 表，带最近 8 轮上下文；
2. **初稿**：`POST /api/ai/draft`，按要点生成**结构化简历**（JSON）并存入 resumes（source='ai'）；
3. **终稿**：`POST /api/resumes/:id/finalize`，在**已应用的修改**基础上润色措辞，直接更新 profile，模板可渲染。

降级策略（无 key 时）：问答走本地 28 条知识库、初稿按要点整理成结构化简历、终稿直接汇总已应用的修改——保证离线可演示。

**不编造原则（答辩讲点）**：涉及数字、规模、成果的缺失一律走「追问表单」，由用户填真实信息后再写入；应用补丁前先展示「改前 → 改后」并要求确认；终稿润色的系统提示词明确禁止新增事实。
"规则引擎 → 大模型"的双轨设计本身就是考核里"智能体参与开发"与工程思维的讲点。

## 九、答辩与提交（配套文档）

- 答辩讲稿（10 分钟逐段提纲 + 5 个陈述方面）、随机抽代码的问答准备、提交清单与打包命名规则：见 [`docs/答辩讲稿与提交清单.md`](docs/答辩讲稿与提交清单.md)
- 一键打包脚本：`node scripts/package.mjs <序号> <学号> <姓名>`，产物为 `序号_学号_姓名_简历优化建议助手.zip`（自动排除 node_modules/.env/数据库/构建产物）

## 十、提交材料清单（对照考核要求）

- [x] 源代码（本仓库，Git 管理）
- [x] 建表脚本 + 初始化数据（backend/db/init.sql）
- [x] README（本文件）+ .env.example + .gitignore
- [x] 部署公网链接（已上线）：http://47.112.3.157
- [x] 测试账号（test / 123456，答辩前再核对）
