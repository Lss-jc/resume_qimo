#!/usr/bin/env bash
# SQLite 数据备份脚本：保留最近 14 份，建议加入 crontab 每天凌晨执行
# crontab: 0 3 * * * /opt/resume-assistant/deploy/backup.sh >> /var/log/resume-backup.log 2>&1
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DB_FILE="${DB_PATH:-$APP_DIR/backend/data/resume_assistant.db}"
BACKUP_DIR="${BACKUP_DIR:-$APP_DIR/backups}"
KEEP=14

if [ ! -f "$DB_FILE" ]; then
  echo "[$(date '+%F %T')] 数据库文件不存在: $DB_FILE"
  exit 1
fi

mkdir -p "$BACKUP_DIR"
TS="$(date +%Y%m%d_%H%M%S)"
DEST="$BACKUP_DIR/resume_assistant_$TS.db"
cp "$DB_FILE" "$DEST"
echo "[$(date '+%F %T')] 备份完成 -> $DEST ($(du -h "$DEST" | cut -f1))"

# 清理超出保留份数的旧备份
ls -1t "$BACKUP_DIR"/resume_assistant_*.db 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -f
