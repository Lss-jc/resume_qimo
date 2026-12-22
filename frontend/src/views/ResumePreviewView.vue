<script setup>
// 成品简历预览页：按所选模板渲染 A4 纸张，可直接打印 / 导出 PDF
import { ref, computed, onMounted, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import api from '../api'
import ResumeTemplate from '../components/ResumeTemplate.vue'
import { TEMPLATES, normalizeProfile } from '../utils/profile'

const route = useRoute()
const resume = ref(null)
const profile = ref(normalizeProfile({}))
const template = ref('classic')
const busy = ref(false)
const toast = ref('')
const overflow = ref(false)
const paperRef = ref(null)

// A4 高度（96dpi 下 297mm ≈ 1123px），用于判断是否超出一页
const A4_PX = 1123

function flash(msg) {
  toast.value = msg
  setTimeout(() => (toast.value = ''), 2500)
}

async function checkOverflow() {
  await nextTick()
  if (!paperRef.value) return
  overflow.value = paperRef.value.offsetHeight > A4_PX + 8
}

async function load() {
  const data = await api.get(`/resumes/${route.params.id}`)
  resume.value = data
  profile.value = normalizeProfile(data.profile)
  template.value = data.template || 'classic'
  await checkOverflow()
}

async function changeTemplate(id) {
  if (template.value === id) return
  template.value = id
  busy.value = true
  try {
    await api.put(`/resumes/${route.params.id}`, {
      title: resume.value.title,
      target_job: resume.value.target_job,
      profile: profile.value,
      template: id,
    })
    flash('已切换模板')
  } catch (e) {
    flash(e.message || '切换失败')
  } finally {
    busy.value = false
    await checkOverflow()
  }
}

function printResume() {
  window.print()
}

async function copyText() {
  try {
    await navigator.clipboard.writeText(resume.value.content || '')
    flash('已复制纯文本，可直接粘贴到邮件或网申表单')
  } catch (e) {
    flash('复制失败，请手动选择文字复制')
  }
}

onMounted(load)
</script>

<template>
  <div class="toast" v-if="toast">{{ toast }}</div>

  <div class="card no-print" v-if="resume">
    <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap">
      <div>
        <h3 style="margin-bottom:4px">{{ resume.title }}</h3>
        <span style="color:var(--muted); font-size:13px">
          导出方式：点「打印 / 导出 PDF」→ 目标打印机选「另存为 PDF」
        </span>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap">
        <button class="btn" @click="printResume">打印 / 导出 PDF</button>
        <button class="btn outline" @click="copyText">复制纯文本</button>
        <RouterLink :to="`/resumes/edit/${resume.id}`" class="btn ghost" style="text-decoration:none">返回编辑</RouterLink>
      </div>
    </div>

    <div class="tpl-bar">
      <span class="tpl-label">简历模板</span>
      <button
        v-for="t in TEMPLATES" :key="t.id"
        class="tpl-item" :class="{ active: template === t.id }"
        :disabled="busy" @click="changeTemplate(t.id)">
        <b>{{ t.name }}</b>
        <i>{{ t.desc }}</i>
      </button>
    </div>

    <p v-if="overflow" class="tpl-warn">
      当前内容超出一页 A4。建议删掉与目标岗位无关的经历，或把每条经历压到 2–3 行；也可以切换到「紧凑社招」模板。
    </p>
  </div>

  <div class="paper-scroll" v-if="resume">
    <div ref="paperRef">
      <ResumeTemplate :profile="profile" :template="template" />
    </div>
  </div>
</template>

<style scoped>
.tpl-bar { display: flex; gap: 10px; align-items: stretch; margin-top: 14px; flex-wrap: wrap; }
.tpl-label { color: var(--muted); font-size: 13px; align-self: center; margin-right: 4px; }
.tpl-item {
  flex: 1 1 180px; text-align: left; cursor: pointer;
  background: var(--card-2); border: 1px solid var(--border); border-radius: 10px;
  padding: 10px 12px; color: var(--text); transition: transform .25s, border-color .25s;
}
.tpl-item b { display: block; font-size: 14px; }
.tpl-item i { display: block; font-style: normal; font-size: 12px; color: var(--muted); margin-top: 2px; }
.tpl-item:hover { transform: translateY(-3px); border-color: var(--primary-line); }
.tpl-item.active { border-color: var(--primary); background: var(--primary-soft); }
.tpl-warn {
  margin-top: 12px; font-size: 13px; color: var(--amber);
  background: var(--amber-soft); border-radius: 8px; padding: 8px 12px;
}
.paper-scroll { overflow-x: auto; padding-bottom: 24px; }
.paper-scroll > div { display: flex; justify-content: center; }
</style>
