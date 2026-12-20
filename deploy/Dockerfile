# 阿里云 ECS 一键部署镜像：构建阶段编译前端，运行阶段单端口托管 前端 + API + SQLite
# 构建（在项目根目录执行）：docker build -f deploy/Dockerfile -t resume-assistant:v1 .
# 运行：docker run -d --name resume-assistant -p 3000:3000 \
#         -e JWT_SECRET=你的随机长串 -e AI_API_KEY=你的key \
#         -v resume_data:/app/backend/data resume-assistant:v1

# ---------- 阶段 1：构建前端 ----------
FROM node:22-slim AS build
WORKDIR /app
COPY frontend/package*.json ./frontend/
RUN cd frontend && npm ci --no-audit --no-fund
COPY frontend ./frontend
RUN cd frontend && npm run build

# ---------- 阶段 2：运行时 ----------
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY backend ./
COPY --from=build /app/frontend/dist /app/frontend/dist

# SQLite 数据文件放在数据卷里，容器重建不丢数据
VOLUME ["/app/backend/data"]
EXPOSE 3000
CMD ["node", "server.js"]
