<script setup>
// 简历编辑 + AI 初稿生成 + 优化建议 + 终稿融合页（业务页面 3）
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import api from '../api'

const route = useRoute()
const router = useRouter()
const editingId = computed(() => (route.params.id ? Number(route.params.id) : null))

const form = ref({ title: '', target_job: '', content: '' })
const suggestions = ref([])
const finalContent = ref('')
const busy = ref(false)
const toast = ref('')

// AI 初稿表单（新建模式显示）
const draft = ref({ target_job: '', education: '', skills: '', experiences: '' })
const showDraftBox = ref(true)

const TYPE_LABEL = {
  quantification: '量化不足', verb: '弱动词', keyword: '关键词缺失',
  length: '篇幅过短', vague: '空泛自评', format: '表达细节',
}

function flash(msg) {
  toast.value = msg
  setTimeout(() => (toast.value = ''), 2500)
}

async function load() {
  if (!editingId.value) return // 新建模式，表单留空
  const data = await api.get(`/resumes/${editingId.value}`)
  form.value = { title: data.title, target_job: data.target_job, content: data.content }
  finalContent.value = data.final_content || ''
  await loadSuggestions()
}

async function loadSuggestions() {
  if (!editingId.value) return
  suggestions.value = await api.get(`/resumes/${editingId.value}/suggestions`)
}

async function save() {
  busy.value = true
  try {
    if (editingId.value) {
      await api.put(`/resumes/${editingId.value}`, form.value)
      flash('已保存')
    } else {
      const data = await api.post('/resumes', form.value)
      router.replace(`/resumes/edit/${data.id}`)
      flash('已创建')
    }
  } catch (e) {
    flash(e.message || '保存失败')
  } finally {
    busy.value = false
  }
}

// AI 生成初稿：填要点 -> 智能体写全文 -> 存库并进入编辑
async function genDraft() {
  const d = draft.value
  if (!d.target_job || !d.experiences) return flash('目标岗位和经历要点必填')
  busy.value = true
  try {
    const data = await api.post('/ai/draft', d)
    router.replace(`/resumes/edit/${data.id}`)
    form.value.title = d.target_job + ' · AI 初稿'
    form.value.target_job = d.target_job
    form.value.content = data.content
    flash('AI 初稿已生成，可继续编辑或提交优化')
  } catch (e) {
    flash(e.message || '生成失败')
  } finally {
    busy.value = false
  }
}

async function optimize() {
  if (!editingId.value) return flash('请先保存简历再优化')
  busy.value = true
  try {
    await save()
    const data = await api.post(`/resumes/${editingId.value}/optimize`)
    await loadSuggestions()
    flash(`优化完成，共 ${data.count} 条建议`)
  } catch (e) {
    flash(e.message || '优化失败')
  } finally {
    busy.value = false
  }
}

async function toggle(sid) {
  await api.post(`/resumes/suggestions/${sid}/adopt`)
  await loadSuggestions()
}

// 融合生成终稿：初稿 + 已采纳建议 -> 最终版
async function finalize() {
  if (!editingId.value) return flash('请先保存简历')
  busy.value = true
  try {
    const data = await api.post(`/resumes/${editingId.value}/finalize`)
    finalContent.value = data.final_content
    flash('终稿已生成，可到「成品预览」查看导出')
  } catch (e) {
    flash(e.message || '生成终稿失败')
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="toast" v-if="toast">{{ toast }}</div>

  <!-- AI 初稿生成（仅新建模式） -->
  <div class="card" v-if="!editingId">
    <div style="display: flex; justify-content: space-between; align-items: center; cursor: pointer" @click="showDraftBox = !showDraftBox">
      <h3>AI 生成初稿</h3>
      <span style="color: var(--muted); font-size: 13px">{{ showDraftBox ? '收起 ▲' : '展开 ▼' }}</span>
    </div>
    <template v-if="showDraftBox">
      <label>目标岗位</label>
      <input v-model="draft.target_job" placeholder="例如：前端开发工程师 / 社区服务专员" />
      <label>教育背景</label>
      <input v-model="draft.education" placeholder="例如：XX大学 计算机 大三在读 / 社会工作专业本科" />
      <label>技能特长</label>
      <input v-model="draft.skills" placeholder="例如：Vue3、Office、沟通协调" />
      <label>经历要点（每行一条）</label>
      <textarea v-model="draft.experiences" style="min-height: 110px" placeholder="校园二手交易平台项目，做了前端页面&#10;社团宣传部，做过招新海报&#10;社区志愿活动 3 次"></textarea>
      <button class="btn" style="margin-top: 14px" :disabled="busy" @click="genDraft">生成初稿</button>
      <p style="color: var(--muted); font-size: 13px; margin-top: 10px">也可以跳过这里，直接手写 ↓</p>
    </template>
  </div>

  <!-- 手写 / 编辑 -->
  <div class="card">
    <h3 style="margin-bottom: 4px">{{ editingId ? '编辑简历' : '新建简历' }}</h3>
    <label>简历标题</label>
    <input v-model="form.title" placeholder="例如：张三-前端开发求职简历" />
    <label>目标岗位（用于生成更贴合的建议）</label>
    <input v-model="form.target_job" placeholder="例如：前端开发工程师 / 社区服务专员" />
    <label>简历内容（教育背景、技能、项目/实践经历、自我评价）</label>
    <textarea v-model="form.content" placeholder="每段一行，例如：&#10;教育背景：XX大学 计算机 大三在读&#10;项目经历：参与XX项目，负责前端页面开发"></textarea>
    <div style="display: flex; gap: 12px; margin-top: 16px; flex-wrap: wrap">
      <button class="btn" :disabled="busy" @click="save">保存</button>
      <button class="btn outline" :disabled="busy" @click="optimize">开始优化</button>
      <button class="btn outline" v-if="suggestions.some(s => s.is_adopted)" :disabled="busy" @click="finalize">
        融合生成终稿
      </button>
      <RouterLink v-if="editingId" :to="`/resumes/preview/${editingId}`" class="btn ghost" style="text-decoration: none">
        成品预览
      </RouterLink>
    </div>
  </div>

  <!-- 优化建议 -->
  <div v-if="suggestions.length" class="card">
    <h3 style="margin-bottom: 12px">优化建议（{{ suggestions.length }} 条 · 已采纳 {{ suggestions.filter(s => s.is_adopted).length }} 条）</h3>
    <div v-for="s in suggestions" :key="s.id"
         style="border: 1px solid var(--border); border-radius: 10px; padding: 14px; margin-bottom: 12px">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; flex-wrap: wrap">
        <span class="tag type">{{ TYPE_LABEL[s.type] || s.type }}</span>
        <span class="tag" :class="s.is_adopted ? 'adopted' : 'draft'">{{ s.is_adopted ? '已采纳' : '待采纳' }}</span>
      </div>
      <p style="font-size: 13px; color: var(--muted)">原文：{{ s.original }}</p>
      <p style="margin: 6px 0"><b>建议：</b>{{ s.suggestion }}</p>
      <p style="font-size: 13px; color: var(--muted)"><b>理由：</b>{{ s.reason }}</p>
      <button class="btn sm" :class="s.is_adopted ? 'ghost' : 'outline'" style="margin-top: 8px" @click="toggle(s.id)">
        {{ s.is_adopted ? '取消采纳' : '采纳这条建议' }}
      </button>
    </div>
    <p style="color: var(--muted); font-size: 13px">勾选建议后，点上方「融合生成终稿」，AI 会把采纳的改进全部落进最终版简历。</p>
  </div>

  <!-- 终稿预览区 -->
  <div class="card" v-if="finalContent">
    <h3 style="margin-bottom: 10px">最终版简历</h3>
    <div style="white-space: pre-wrap; font-size: 15px; border: 1px dashed var(--border); border-radius: 10px; padding: 16px">
      {{ finalContent }}
    </div>
  </div>
</template>
