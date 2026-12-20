<script setup>
// 成品简历预览页（业务页面 4）：优先展示终稿，可打印/导出 PDF（白纸黑字，不受暗色主题影响）
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '../stores/user'
import api from '../api'

const route = useRoute()
const store = useUserStore()
const resume = ref(null)
const showFinal = computed(() => !!resume.value?.final_content)

onMounted(async () => {
  resume.value = await api.get(`/resumes/${route.params.id}`)
})
</script>

<template>
  <div class="card no-print" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px">
    <span style="color: var(--muted); font-size: 14px">
      <span class="tag" :class="showFinal ? 'final' : 'draft'" style="margin-right: 8px">{{ showFinal ? '终稿' : '初稿' }}</span>
      {{ showFinal ? '展示 AI 融合后的最终版' : '暂无终稿，展示初稿' }} · 可直接打印或「另存为 PDF」
    </span>
    <div style="display: flex; gap: 10px">
      <button class="btn" onclick="window.print()">打印 / 导出 PDF</button>
      <RouterLink to="/resumes" class="btn ghost" style="text-decoration: none">返回列表</RouterLink>
    </div>
  </div>

  <div class="resume-paper" v-if="resume">
    <h2>{{ resume.title }}</h2>
    <p class="meta">
      求职意向：{{ resume.target_job || '—' }} ·
      {{ store.roleLabel }} · {{ store.info?.username }}
    </p>
    <hr />
    <div class="body">{{ showFinal ? resume.final_content : resume.content }}</div>
  </div>
</template>
