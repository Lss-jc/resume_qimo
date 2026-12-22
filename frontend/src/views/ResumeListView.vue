<script setup>
// 我的简历列表页（业务页面 2）：搜索 + 分页 + 增删入口
import { ref, onMounted } from 'vue'
import api from '../api'
import { TEMPLATES } from '../utils/profile'

const tplName = (id) => TEMPLATES.find((t) => t.id === id)?.name || '经典单栏'

const list = ref([])
const total = ref(0)
const keyword = ref('')
const page = ref(1)
const pageSize = 6
const toast = ref('')

function flash(msg) {
  toast.value = msg
  setTimeout(() => (toast.value = ''), 2000)
}

async function load() {
  const data = await api.get('/resumes', {
    params: { keyword: keyword.value, page: page.value, pageSize },
  })
  list.value = data.list
  total.value = data.total
}

async function search() {
  page.value = 1
  await load()
}

async function turn(delta) {
  const next = page.value + delta
  if (next < 1 || next > Math.ceil(total.value / pageSize)) return
  page.value = next
  await load()
}

async function remove(id) {
  if (!confirm('确定删除这份简历？其优化建议会一并删除。')) return
  await api.delete(`/resumes/${id}`)
  await load()
  flash('已删除')
}

onMounted(load)
</script>

<template>
  <div class="toast" v-if="toast">{{ toast }}</div>

  <div class="card" style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap">
    <input v-model="keyword" placeholder="搜索标题 / 目标岗位" style="flex: 1; min-width: 180px" @keyup.enter="search" />
    <button class="btn" @click="search">搜索</button>
    <RouterLink to="/resumes/edit" class="btn outline" style="text-decoration: none">+ 新建简历</RouterLink>
  </div>

  <div class="empty-art" v-if="!list.length">
    <img src="/img/art_butterfly_dark.jpg" alt="" />
    <div class="ea-title">还没有简历</div>
    <div class="ea-sub">点上方「新建简历」或右下角按钮，开始你的第一次进化</div>
    <RouterLink to="/resumes/edit" class="btn sm outline" style="text-decoration: none">+ 新建第一份简历</RouterLink>
  </div>

  <div class="grid" style="margin-top: 16px">
    <div class="card card-hover resume-card" v-for="r in list" :key="r.id">
      <div class="rc-head">
        <RouterLink :to="`/resumes/edit/${r.id}`" class="rc-title">{{ r.title }}</RouterLink>
        <span class="tag" :class="r.status">{{ r.status === 'final' ? '已定稿' : r.status === 'optimized' ? '已优化' : '草稿' }}</span>
      </div>
      <p class="rc-meta">目标岗位：{{ r.target_job || '未填写' }} · 模板：{{ tplName(r.template) }} · 更新于 {{ r.updated_at }}</p>
      <div class="rc-actions">
        <RouterLink :to="`/resumes/edit/${r.id}`" class="btn sm outline" style="text-decoration: none">编辑 / 优化</RouterLink>
        <RouterLink :to="`/resumes/preview/${r.id}`" class="btn sm ghost" style="text-decoration: none">成品预览</RouterLink>
        <button class="btn sm danger" @click="remove(r.id)">删除</button>
      </div>
    </div>
  </div>

  <div class="pager" v-if="total > pageSize">
    <button class="btn sm ghost" @click="turn(-1)">上一页</button>
    <span>第 {{ page }} / {{ Math.ceil(total / pageSize) }} 页 · 共 {{ total }} 份</span>
    <button class="btn sm ghost" @click="turn(1)">下一页</button>
  </div>
</template>
