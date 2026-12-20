<script setup>
// 个人中心：自定义头像（canvas 裁剪压缩上传）+ 资料展示 + 账号操作
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import api from '../api'
import { useUserStore } from '../stores/user'
import UserAvatar from '../components/UserAvatar.vue'

const store = useUserStore()
const router = useRouter()
const me = ref(null)
const toast = ref('')
const fileInput = ref(null)
const busy = ref(false)

function flash(msg) { toast.value = msg; setTimeout(() => (toast.value = ''), 2200) }

async function load() { me.value = await api.get('/auth/me') }

// 选择图片 -> canvas 裁成正方形并压缩到 160px -> base64 -> 存库
function pickFile() { fileInput.value?.click() }

function onFile(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) return flash('请选择图片文件')
  if (file.size > 8 * 1024 * 1024) return flash('图片过大（限 8MB 内）')

  const reader = new FileReader()
  reader.onload = () => {
    const img = new Image()
    img.onload = () => {
      const S = 160 // 压缩后边长
      const canvas = document.createElement('canvas')
      canvas.width = S; canvas.height = S
      const ctx = canvas.getContext('2d')
      // 居中裁剪为正方形
      const side = Math.min(img.width, img.height)
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S)
      upload(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.src = reader.result
  }
  reader.readAsDataURL(file)
}

async function upload(avatar) {
  busy.value = true
  try {
    const user = await api.put('/auth/profile', { avatar })
    store.patchUser({ avatar: user.avatar })
    me.value = { ...me.value, avatar: user.avatar }
    flash('头像已更新')
  } catch (err) {
    flash(err.message || '上传失败')
  } finally {
    busy.value = false
  }
}

async function clearAvatar() {
  busy.value = true
  try {
    const user = await api.put('/auth/profile', { avatar: null })
    store.patchUser({ avatar: null })
    me.value = { ...me.value, avatar: null }
    flash('已恢复默认头像')
  } catch (err) {
    flash(err.message || '操作失败')
  } finally {
    busy.value = false
  }
}

function onLogout() { store.logout(); router.push('/login') }

onMounted(load)
</script>

<template>
  <div class="toast" v-if="toast">{{ toast }}</div>

  <div class="profile-layout" v-if="me">
    <div class="profile-main">
      <div class="card" style="padding:0; overflow:hidden; margin-bottom:16px">
        <div class="profile-cover">
          <div class="pc-text">个人中心<small>PROFILE · GHOUL ID</small></div>
        </div>
        <div class="profile-body" style="padding-top:0">
          <UserAvatar :user="me" :size="96" />
          <div style="text-align:center">
            <div style="font-size:18px; font-weight:600">{{ me.username }}</div>
            <div style="color:var(--muted); font-size:13px; margin-top:2px">{{ me.role === 'worker' ? '社会工作者' : '学生' }} · {{ me.email }}</div>
          </div>
          <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center">
            <button class="btn" :disabled="busy" @click="pickFile">上传自定义头像</button>
            <button class="btn ghost" v-if="me.avatar" :disabled="busy" @click="clearAvatar">恢复默认</button>
          </div>
          <input ref="fileInput" type="file" accept="image/*" style="display:none" @change="onFile" />
          <p style="color:var(--muted); font-size:12px">支持 JPG / PNG，自动裁剪压缩为 160×160 存入数据库</p>
        </div>
      </div>

      <div class="card">
        <div class="section-title">账号信息</div>
        <div style="display:grid; grid-template-columns:110px 1fr; row-gap:12px; column-gap:16px; font-size:14px">
          <span style="color:var(--muted)">用户名</span><span>{{ me?.username }}</span>
          <span style="color:var(--muted)">邮箱</span><span>{{ me?.email }}</span>
          <span style="color:var(--muted)">用户身份</span><span>{{ me?.role === 'worker' ? '社会工作者' : '学生' }}</span>
          <span style="color:var(--muted)">注册时间</span><span>{{ me?.created_at }}</span>
        </div>
      </div>

      <div class="card" style="margin-bottom:0">
        <div class="section-title">账号操作</div>
        <button class="btn danger" @click="onLogout">退出登录</button>
      </div>
    </div>

    <aside class="profile-side">
      <div class="card ghoul-card">
        <img src="/img/art_card_dark.jpg" alt="金木研角色档案" />
        <div class="gc-foot">
          <b>金木研 · KANEKI</b>
          <small>CHARACTER FILE</small>
        </div>
      </div>
      <div class="ghost-quote">
        「与其被世界吞噬，<br />不如让世界记住你的名字。」
        <b>—— 觉醒，从一份简历开始</b>
      </div>
    </aside>
  </div>
</template>
