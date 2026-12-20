// 大模型调用封装：OpenAI 兼容协议（DeepSeek / Kimi / 通义 / 豆包等均支持）
// 未配置 AI_API_KEY 时 available=false，上层自动走本地降级逻辑，应用照常可跑
const BASE = (process.env.AI_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
const KEY = process.env.AI_API_KEY || '';
const MODEL = process.env.AI_MODEL || 'deepseek-chat';

const available = !!KEY;

// messages: [{role:'system'|'user'|'assistant', content:'...'}]
async function chat(messages, { temperature = 0.7 } = {}) {
  if (!available) return null;
  const res = await fetch(BASE + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
    body: JSON.stringify({ model: MODEL, messages, temperature }),
  });
  if (!res.ok) throw new Error('大模型接口调用失败(' + res.status + ')');
  const data = await res.json();
  return data.choices[0].message.content;
}

module.exports = { chat, available };
