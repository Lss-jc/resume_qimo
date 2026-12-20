#!/usr/bin/env node
// 一键打包脚本：node scripts/package.mjs <序号> <学号> <姓名>
// 生成「序号_学号_姓名_简历优化建议助手.zip」，自动排除 node_modules / .env / 数据库 / 构建产物等
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '..');
const parentDir = path.resolve(projectDir, '..');
const projectName = '简历优化建议助手';

const [seq, studentId, name] = process.argv.slice(2);
if (!seq || !studentId || !name) {
  console.error('用法: node scripts/package.mjs <序号> <学号> <姓名>');
  console.error('示例: node scripts/package.mjs 12 20230001 张三');
  process.exit(1);
}

const safe = (s) => s.replace(/[\\/:*?"<>|\s]+/g, '-');
const zipName = `${safe(seq)}_${safe(studentId)}_${safe(name)}_${projectName}.zip`;
const zipPath = path.join(parentDir, zipName);
if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

const excludes = [
  '*/node_modules',
  '*/node_modules/*',
  '*/.git',
  '*/.git/*',
  '*/.env',
  '*/backend/data',
  '*/backend/data/*',
  '*/backups',
  '*/backups/*',
  '*/logs',
  '*/logs/*',
  '*/frontend/dist',
  '*/frontend/dist/*',
  '*/deploy/.env',
  '*/.DS_Store',
];

// Windows 自带 tar.exe 支持 zip（bsdtar）；Linux/macOS 优先 zip
const tarCandidates = [
  'C:/Windows/System32/tar.exe',
  'tar',
];
let tar = tarCandidates.find((p) => {
  const r = spawnSync(p, ['--version'], { encoding: 'utf8' });
  return r.status === 0;
});
if (!tar) {
  console.error('未找到 tar 命令，请手动压缩项目目录（排除 node_modules/.env/backend/data/frontend/dist）。');
  process.exit(1);
}

const args = ['-a', '-c', '-f', zipPath];
for (const ex of excludes) args.push(`--exclude=${ex}`);
args.push('-C', parentDir, path.basename(projectDir));

const r = spawnSync(tar, args, { encoding: 'utf8' });
if (r.status !== 0) {
  console.error('打包失败:', r.stderr || r.stdout);
  process.exit(1);
}

// 校验：确认压缩包不含敏感文件
const list = spawnSync(tar, ['-tf', zipPath], { encoding: 'utf8' });
const bad = (list.stdout || '').split('\n').filter((l) =>
  /(^|\/)\.env$|node_modules\/|\.git\/|backend\/data\/|frontend\/dist\/|\.db$/.test(l)
);
if (bad.length) {
  console.warn('警告：压缩包中出现不应提交的文件：\n  ' + bad.slice(0, 10).join('\n  '));
  process.exit(1);
}

const size = (fs.statSync(zipPath).size / 1024).toFixed(0);
console.log(`打包完成: ${zipPath}`);
console.log(`大小: ${size} KB`);
console.log(`内含文件数: ${(list.stdout || '').split('\n').filter(Boolean).length}`);
console.log('已排除: node_modules / .env / backend/data / backups / logs / frontend/dist');
