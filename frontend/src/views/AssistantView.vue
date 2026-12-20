<script setup>
// AI 简历顾问（智能体）聊天页（业务页面 5）
import { ref, onMounted, nextTick } from 'vue'
import api from '../api'

const messages = ref([])
const input = ref('')
const busy = ref(false)
const box = ref(null)

const TIPS = ['简历写几页合适？', '没有实习经历怎么写简历？', '什么是 STAR 法则？', '自我评价怎么写？']

async function load() {
  messages.value = await api.get('/ai/history')
  scrollDown()
}

async function ask(q) {
  const question = (q || input.value).trim()
  if (!question || busy.value) return
  input.value = ''
  messages.value.push({ role: 'user', content: question })
  busy.value = true
  scrollDown()
  try {
    const data = await api.post('/ai/chat', { question })
    messages.value.push({ role: 'assistant', content: data.answer })
  } catch (e) {
    messages.value.push({ role: 'assistant', content: e.message || '网络异常，请稍后重试' })
  } finally {
    busy.value = false
    scrollDown()
  }
}

function scrollDown() {
  nextTick(() => { if (box.value) box.value.scrollTop = box.value.scrollHeight })
}

onMounted(load)
</script>

<template>
  <div class="card chat-card">
    <div class="chat-head">
      <img src="/img/ai_avatar.jpg" alt="AI 顾问" />
      <div style="flex:1; min-width:0">
        <h3>AI 简历顾问 <span class="online"><i></i>ONLINE</span></h3>
        <p style="color: var(--muted); font-size: 12.5px">
          任何简历问题都可以问：自我介绍、篇幅、无经验怎么办、社会工作岗要点……
        </p>
      </div>
    </div>

    <div ref="box" style="flex: 1; overflow-y: auto; padding: 4px 2px">
      <div class="chat-empty" v-if="!messages.length">
        <img src="/img/art_hands.jpg" alt="" />
        <p>开始你的第一个提问吧</p>
        <span>简历怎么写、怎么改、怎么投，都可以问 AI 顾问</span>
      </div>
      <div v-for="(m, i) in messages" :key="i" :class="['msg', m.role]" style="margin: 10px 0">
        <div class="bubble">{{ m.content }}</div>
      </div>
      <p v-if="busy" style="color: #ff7b87; font-size: 13px; padding: 4px 2px">顾问思考中…</p>
    </div>

    <div v-if="!messages.length" style="display: flex; gap: 8px; flex-wrap: wrap; margin: 10px 0">
      <button v-for="t in TIPS" :key="t" class="btn sm outline" @click="ask(t)">{{ t }}</button>
    </div>

    <div style="display: flex; gap: 10px; margin-top: 10px">
      <input v-model="input" placeholder="输入你的简历问题…" @keyup.enter="ask()" />
      <button class="btn" :disabled="busy" @click="ask()">发送</button>
    </div>
  </div>
</template>

<style scoped>
.chat-card { height: calc(100vh - 210px); min-height: 420px; display: flex; flex-direction: column; }
.chat-head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--border); }
.chat-head img { width: 42px; height: 42px; border-radius: 10px; object-fit: cover; border: 1px solid rgba(225, 29, 51, .55); box-shadow: 0 0 16px rgba(225, 29, 51, .18); flex-shrink: 0; }
.chat-head h3 { display: flex; align-items: center; gap: 8px; margin-bottom: 2px; }
.online { display: inline-flex; align-items: center; gap: 5px; font-family: var(--font-condensed); font-size: 10px; letter-spacing: .16em; color: #43d39a; font-weight: 400; }
.online i { width: 6px; height: 6px; border-radius: 50%; background: #43d39a; box-shadow: 0 0 8px #43d39a; animation: pulseDot 1.8s infinite; }
.msg { display: flex; }
.msg.user { justify-content: flex-end; }
.bubble {
  max-width: 78%; padding: 10px 14px; border-radius: 12px; font-size: 14px;
  white-space: pre-wrap; line-height: 1.65;
}
.msg.user .bubble { background: linear-gradient(180deg, #e11d33, #b3122a); color: #fff; border-bottom-right-radius: 4px; box-shadow: 0 6px 18px rgba(225, 29, 51, .22); }
.msg.assistant .bubble { background: #1a1a22; color: #e6e1da; border: 1px solid var(--border); border-bottom-left-radius: 4px; }
@media (max-width: 600px) { .bubble { max-width: 90%; } .chat-card { height: calc(100vh - 230px); } }
.chat-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 26px 0 12px; text-align: center; }
.chat-empty img {
  width: 132px; height: 132px; object-fit: cover; border-radius: 16px;
  border: 1px solid rgba(225, 29, 51, .45);
  box-shadow: 0 0 0 4px rgba(225, 29, 51, .08), 0 16px 36px rgba(0, 0, 0, .55);
}
.chat-empty p { color: #ece6de; font-family: var(--font-display); font-size: 15px; letter-spacing: 1px; margin-top: 8px; }
.chat-empty span { color: var(--muted); font-size: 12.5px; }
</style>
