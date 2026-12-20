<script setup>
// 登录 / 注册页（业务页面 1）：画廊式分屏 + 喰种主题主视觉
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import api from '../api'
import { useUserStore } from '../stores/user'

const router = useRouter()
const store = useUserStore()
const tab = ref('login')
const toast = ref('')
const busy = ref(false)

// 登录表单
const loginForm = ref({ username: '', password: '' })
// 注册表单：role 选择 学生 / 社会工作者
const regForm = ref({ username: '', email: '', password: '', role: 'student' })

function flash(msg) {
  toast.value = msg
  setTimeout(() => (toast.value = ''), 2000)
}

async function login() {
  busy.value = true
  try {
    const data = await api.post('/auth/login', loginForm.value)
    store.setSession(data.token, data.user)
    router.push('/dashboard')
  } catch (e) {
    flash(e.message || '登录失败')
  } finally {
    busy.value = false
  }
}

async function register() {
  if (regForm.value.password.length < 6) return flash('密码至少 6 位')
  busy.value = true
  try {
    await api.post('/auth/register', regForm.value)
    flash('注册成功，请登录')
    tab.value = 'login'
    loginForm.value.username = regForm.value.username
  } catch (e) {
    flash(e.message || '注册失败')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="toast" v-if="toast">{{ toast }}</div>

  <div class="auth-wrap">
    <!-- 左侧主视觉 -->
    <section class="auth-visual">
      <div class="bg"></div>
      <span class="v-kanji">東京喰種</span>
      <span class="v-seal">喰</span>
      <div class="v-inner">
        <div class="v-tag">RESUME ASSISTANT · TOKYO GHOUL EDITION</div>
        <h1>简历优化建议<br /><em>助手</em></h1>
        <div class="v-en">AI RESUME WORKSHOP — 喰种级简历工坊</div>
        <p class="v-quote">
          「与其被世界吞噬，不如让世界记住你的名字。」<br />
          AI 顾问答疑 · 智能初稿 · 优化建议 · 终稿生成
        </p>
        <div class="v-feats">
          <span>AI 智能体问答</span>
          <span>初稿一键生成</span>
          <span>建议逐条采纳</span>
          <span>终稿融合导出</span>
        </div>
      </div>
    </section>

    <!-- 右侧表单 -->
    <section class="auth-panel">
      <div class="auth-card">
        <div class="auth-head">
          <h2>欢迎回来</h2>
          <p>登录你的账号，继续简历进化之路</p>
        </div>

        <div class="card">
          <div class="auth-tabs">
            <button class="btn sm" :class="{ active: tab === 'login' }" @click="tab = 'login'">登录</button>
            <button class="btn sm" :class="{ active: tab === 'reg' }" @click="tab = 'reg'">注册</button>
          </div>

          <template v-if="tab === 'login'">
            <label>用户名</label>
            <input v-model="loginForm.username" placeholder="测试账号：test" />
            <label>密码</label>
            <input v-model="loginForm.password" type="password" placeholder="测试密码：123456" @keyup.enter="login" />
            <button class="btn" style="width: 100%; margin-top: 18px" :disabled="busy" @click="login">登 录</button>
            <p class="auth-hint">演示账号 test / 123456，可直接体验</p>
          </template>

          <template v-else>
            <label>用户名</label>
            <input v-model="regForm.username" placeholder="给自己起一个代号" />
            <label>邮箱</label>
            <input v-model="regForm.email" type="email" placeholder="name@example.com" />
            <label>密码（至少 6 位）</label>
            <input v-model="regForm.password" type="password" placeholder="至少 6 位" />
            <label>我是</label>
            <select v-model="regForm.role">
              <option value="student">学生</option>
              <option value="worker">社会工作者</option>
            </select>
            <button class="btn" style="width: 100%; margin-top: 18px" :disabled="busy" @click="register">注 册</button>
          </template>
        </div>

        <p class="auth-foot">© 2026 简历优化建议助手 · Vue3 + Express + SQLite</p>
      </div>
    </section>
  </div>
</template>
