#!/usr/bin/env bash
# 阿里云 ECS 一键部署脚本（Ubuntu/Debian 或 CentOS/RHEL）
# 用法：
#   1) 先把源码压缩包上传到服务器的 /opt/resume-assistant 并解压，使 /opt/resume-assistant/backend/server.js 存在
#   2) sudo bash deploy/setup-ecs.sh 你的公网IP或域名
# 注意：阿里云控制台「安全组」需自行放行 80 端口（TCP 80）。
set -euo pipefail

APP_DIR=/opt/resume-assistant
DOMAIN="${1:-}"
if [ -z "$DOMAIN" ]; then echo "用法: sudo bash deploy/setup-ecs.sh <公网IP或域名>"; exit 1; fi
if [ "$(id -u)" -ne 0 ]; then echo "请用 root 或 sudo 执行"; exit 1; fi
if [ ! -f "$APP_DIR/backend/server.js" ]; then echo "未找到 $APP_DIR/backend/server.js，请先上传并解压源码"; exit 1; fi

echo "[1/7] 检测系统并安装 Node 22 / Nginx"
if [ -f /etc/os-release ]; then . /etc/os-release; else echo "无法识别系统"; exit 1; fi
case "$ID" in
  ubuntu|debian)
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get update -y && apt-get install -y nodejs nginx openssl unzip
    ;;
  centos|rhel|almalinux|rocky|alinux|anolis)
    curl -fsSL https://rpm.nodesource.com/setup_22.x | bash -
    yum install -y nodejs nginx openssl unzip
    ;;
  *) echo "暂不支持的系统: $ID（请手动安装 Node 22 与 Nginx）"; exit 1 ;;
esac
# 兜底：若 NodeSource 未装上 Node 22，直接用官方二进制包
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d 'v')" -lt 22 ]; then
  echo "NodeSource 未装好，改用 Node 官方二进制包"
  curl -fsSL https://nodejs.org/dist/v22.23.4/node-v22.23.4-linux-x64.tar.xz -o /tmp/node-v22.tar.xz
  tar -xJf /tmp/node-v22.tar.xz -C /usr/local --strip-components=1
fi
node -v && npm -v

echo "[2/7] 安装 pm2 进程守护"
npm install -g pm2

echo "[3/7] 生成后端 .env（随机 JWT 密钥）"
cd "$APP_DIR/backend"
if [ ! -f .env ]; then
  cp .env.example .env
  SECRET=$(openssl rand -hex 32)
  sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$SECRET|" .env
  echo "已生成 JWT_SECRET（如需接入真实大模型，请在 .env 填 AI_API_KEY）"
fi

echo "[4/7] 安装依赖并构建前端"
npm install
cd "$APP_DIR/frontend" && npm install && npm run build

echo "[5/7] 启动服务并配置开机自启"
cd "$APP_DIR"
pm2 start deploy/ecosystem.config.cjs || pm2 restart resume-assistant
pm2 save
pm2 startup systemd -u root --hp /root 2>/dev/null | grep -m1 '^sudo' | bash || true

echo "[6/7] 配置 Nginx 反向代理（80 → 3000）"
sed "s/你的公网IP或域名/$DOMAIN/g" "$APP_DIR/deploy/nginx.conf" > /etc/nginx/conf.d/resume.conf
nginx -t && (systemctl enable --now nginx || systemctl reload nginx)

echo "[7/7] 放行防火墙 80 端口"
if command -v ufw >/dev/null 2>&1; then ufw allow 80/tcp >/dev/null 2>&1 || true; fi
if command -v firewall-cmd >/dev/null 2>&1; then
  firewall-cmd --permanent --add-service=http >/dev/null 2>&1 || true
  firewall-cmd --reload >/dev/null 2>&1 || true
fi

echo ""
echo "============================================"
echo "部署完成！请在浏览器打开： http://$DOMAIN"
echo "测试账号：test / 123456"
echo "常用命令：pm2 logs resume-assistant  # 查看日志"
echo "          pm2 restart resume-assistant # 重启服务"
echo "          bash /opt/resume-assistant/deploy/backup.sh # 备份数据库"
echo "提醒：阿里云控制台安全组需放行 TCP 80；"
echo "      若实例为按量付费，平时可在控制台「停止」实例省钱，答辩前「启动」即可，数据不丢。"
echo "============================================"
