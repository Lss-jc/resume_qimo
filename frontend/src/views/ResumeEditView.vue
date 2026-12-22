<script setup>
// 简历编辑页：结构化填写 / 模板实时预览 / 岗位 JD 匹配 / 优化建议（真实写入）
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import api from '../api'
import ResumeTemplate from '../components/ResumeTemplate.vue'
import { TEMPLATES, normalizeProfile } from '../utils/profile'

const route = useRoute()
const router = useRouter()
const editingId = computed(() => (route.params.id ? Number(route.params.id) : null))

const tab = ref('edit')
const busy = ref(false)
const toast = ref('')
const suggestions = ref([])
const answers = ref({})   // 追问表单里用户填的内容

const form = ref(blankForm())

// AI 初稿表单（新建模式显示）
const draft = ref({ target_job: '', education: '', skills: '', experiences: '' })
const showDraftBox = ref(true)

const TYPE_LABEL = {
  contact: '联系方式', quantification: '量化不足', verb: '弱动词', keyword: '关键词缺失',
  length: '篇幅过短', vague: '空泛自评', format: '表达细节', section: '板块缺失',
}

function blankForm() {
  return {
    title: '',
    template: 'classic',
    basics: { name: '', phone: '', email: '', city: '', website: '', targetJob: '' },
    education: [],
    experience: [],
    projects: [],
    skillsText: '',
    certText: '',
    selfEval: '',
  }
}

function flash(msg) {
  toast.value = msg
  setTimeout(() => (toast.value = ''), 2600)
}

// 表单模型 <-> 结构化 profile
function toProfile() {
  const f = form.value
  return normalizeProfile({
    basics: f.basics,
    education: f.education,
    experience: f.experience.map((e) => ({ ...e, bullets: e.bulletsText })),
    projects: f.projects.map((e) => ({ ...e, bullets: e.bulletsText })),
    skills: f.skillsText,
    certificates: f.certText,
    selfEval: f.selfEval,
  })
}

function fromProfile(p, meta = {}) {
  const n = normalizeProfile(p)
  form.value = {
    title: meta.title ?? form.value.title,
    template: meta.template ?? form.value.template,
    basics: { ...n.basics },
    education: n.education.map((e) => ({ ...e })),
    experience: n.experience.map((e) => ({ ...e, bulletsText: e.bullets.join('\n') })),
    projects: n.projects.map((e) => ({ ...e, bulletsText: e.bullets.join('\n') })),
    skillsText: n.skills.join('、'),
    certText: n.certificates.join('\n'),
    selfEval: n.selfEval,
  }
}

const liveProfile = computed(() => toProfile())
const charCount = computed(() => {
  const p = liveProfile.value
  let n = p.selfEval.length
  for (const e of p.education) n += e.school.length + e.major.length + e.degree.length + e.detail.length
  for (const list of [p.experience, p.projects]) {
    for (const e of list) n += (e.org || e.name || '').length + e.role.length + e.bullets.join('').length
  }
  return n + p.skills.join('').length + p.certificates.join('').length
})

const appliedCount = computed(() => suggestions.value.filter((s) => s.applied).length)

function addEducation() {
  form.value.education.push({ school: '', major: '', degree: '', period: '', detail: '' })
}
function addExperience() {
  form.value.experience.push({ org: '', role: '', period: '', bulletsText: '' })
}
function addProject() {
  form.value.projects.push({ name: '', role: '', period: '', bulletsText: '' })
}

async function load() {
  if (!editingId.value) return
  const data = await api.get(`/resumes/${editingId.value}`)
  fromProfile(data.profile, { title: data.title, template: data.template })
  await loadSuggestions()
}

async function loadSuggestions() {
  if (!editingId.value) return
  suggestions.value = await api.get(`/resumes/${editingId.value}/suggestions`)
}

async function save(silent = false) {
  busy.value = true
  try {
    const payload = {
      title: form.value.title,
      target_job: form.value.basics.targetJob,
      profile: toProfile(),
      template: form.value.template,
    }
    if (editingId.value) {
      await api.put(`/resumes/${editingId.value}`, payload)
      if (!silent) flash('已保存')
    } else {
      const data = await api.post('/resumes', payload)
      router.replace(`/resumes/edit/${data.id}`)
      if (!silent) flash('已创建')
    }
    return true
  } catch (e) {
    flash(e.message || '保存失败')
    return false
  } finally {
    busy.value = false
  }
}

// AI 生成初稿：填要点 -> 智能体产出结构化简历 -> 入库并进入编辑
async function genDraft() {
  const d = draft.value
  if (!d.target_job || !d.experiences) return flash('目标岗位和经历要点必填')
  busy.value = true
  try {
    const data = await api.post('/ai/draft', d)
    router.replace(`/resumes/edit/${data.id}`)
    form.value.title = d.target_job + ' · AI 初稿'
    fromProfile(data.profile, { title: form.value.title, template: 'classic' })
    tab.value = 'edit'
    flash(data.mode === 'ai' ? 'AI 初稿已生成，可继续完善' : '已按要点生成初稿（本地模式），请补全联系方式与细节')
  } catch (e) {
    flash(e.message || '生成失败')
  } finally {
    busy.value = false
  }
}

async function optimize() {
  if (!editingId.value) return flash('请先保存简历再优化')
  const ok = await save(true)
  if (!ok) return
  busy.value = true
  try {
    const data = await api.post(`/resumes/${editingId.value}/optimize`)
    await loadSuggestions()
    tab.value = 'advice'
    flash(`优化完成，共 ${data.count} 条建议`)
  } catch (e) {
    flash(e.message || '优化失败')
  } finally {
    busy.value = false
  }
}

// 应用建议：补丁直接改写；追问由用户填入真实信息后再写入（系统不替用户编造）
async function applySuggestion(s) {
  busy.value = true
  try {
    const body = s.question ? { answer: answers.value[s.id] || '' } : {}
    const data = await api.post(`/resumes/suggestions/${s.id}/apply`, body)
    fromProfile(data.profile)
    s.applied = 1
    flash(data.message || '已应用到简历')
  } catch (e) {
    flash(e.message || '应用失败')
  } finally {
    busy.value = false
  }
}

async function finalize() {
  if (!editingId.value) return flash('请先保存简历')
  busy.value = true
  try {
    const data = await api.post(`/resumes/${editingId.value}/finalize`)
    fromProfile(data.profile)
    flash(data.mode === 'ai' ? '终稿已生成（AI 润色措辞，未新增任何事实）' : '终稿已生成（已汇总你应用的修改）')
  } catch (e) {
    flash(e.message || '生成终稿失败')
  } finally {
    busy.value = false
  }
}

async function duplicate() {
  if (!editingId.value) return
  busy.value = true
  try {
    await save(true)
    const data = await api.post(`/resumes/${editingId.value}/duplicate`, {})
    flash('已另存为新版本，可针对另一个岗位修改')
    router.push(`/resumes/edit/${data.id}`)
  } catch (e) {
    flash(e.message || '另存失败')
  } finally {
    busy.value = false
  }
}

// ---------- 岗位 JD 匹配 ----------
const jd = ref('')
const matchResult = ref(null)
const matching = ref(false)

async function runMatch() {
  if (!editingId.value) return flash('请先保存简历再匹配')
  if (!jd.value.trim()) return flash('请先粘贴岗位 JD')
  const ok = await save(true)
  if (!ok) return
  matching.value = true
  try {
    matchResult.value = await api.post(`/resumes/${editingId.value}/match`, { jd: jd.value })
  } catch (e) {
    flash(e.message || '匹配失败')
  } finally {
    matching.value = false
  }
}

const scoreColor = computed(() => {
  const s = matchResult.value?.score ?? 0
  return s >= 80 ? 'var(--green)' : s >= 60 ? 'var(--amber)' : 'var(--red)'
})

onMounted(load)
</script>

<template>
  <div class="toast" v-if="toast">{{ toast }}</div>

  <!-- AI 初稿生成（仅新建模式） -->
  <div class="card" v-if="!editingId">
    <div style="display:flex; justify-content:space-between; align-items:center; cursor:pointer" @click="showDraftBox = !showDraftBox">
      <h3>AI 生成初稿</h3>
      <span style="color:var(--muted); font-size:13px">{{ showDraftBox ? '收起 ▲' : '展开 ▼' }}</span>
    </div>
    <template v-if="showDraftBox">
      <label>目标岗位</label>
      <input v-model="draft.target_job" placeholder="例如：前端开发工程师 / 社区服务专员" />
      <label>教育背景</label>
      <input v-model="draft.education" placeholder="例如：XX大学 计算机科学与技术 本科大三" />
      <label>技能特长</label>
      <input v-model="draft.skills" placeholder="例如：Vue3、JavaScript、Office、沟通协调" />
      <label>经历要点（每行一条）</label>
      <textarea v-model="draft.experiences" style="min-height:110px"
        placeholder="校园二手交易平台项目，独立完成前端 3 个页面&#10;社区敬老志愿服务，负责签到与需求登记&#10;社团宣传部，制作招新海报"></textarea>
      <button class="btn" style="margin-top:14px" :disabled="busy" @click="genDraft">生成初稿</button>
      <p style="color:var(--muted); font-size:13px; margin-top:10px">
        也可以跳过这里，直接在下面分板块填写。系统不会替你编造经历，缺的信息会留空或标注「待补充」。
      </p>
    </template>
  </div>

  <!-- 顶部操作栏 -->
  <div class="card">
    <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap">
      <div style="flex:1 1 260px">
        <label style="margin-top:0">简历标题</label>
        <input v-model="form.title" placeholder="例如：张三-前端开发求职简历" />
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end">
        <button class="btn" :disabled="busy" @click="save()">保存</button>
        <button class="btn outline" :disabled="busy" @click="optimize">开始优化</button>
        <button class="btn ghost" v-if="appliedCount" :disabled="busy" @click="finalize">生成终稿</button>
        <button class="btn ghost" v-if="editingId" :disabled="busy" @click="duplicate">另存为新版本</button>
        <RouterLink v-if="editingId" :to="`/resumes/preview/${editingId}`" class="btn ghost" style="text-decoration:none">成品预览</RouterLink>
      </div>
    </div>

    <div class="tabs">
      <button class="tab-btn" :class="{ active: tab === 'edit' }" @click="tab = 'edit'">内容填写</button>
      <button class="tab-btn" :class="{ active: tab === 'preview' }" @click="tab = 'preview'">实时预览</button>
      <button class="tab-btn" :class="{ active: tab === 'match' }" @click="tab = 'match'">岗位匹配</button>
      <button class="tab-btn" :class="{ active: tab === 'advice' }" @click="tab = 'advice'">
        优化建议<em v-if="suggestions.length">{{ suggestions.length }}</em>
      </button>
    </div>
  </div>

  <!-- ============ 内容填写 ============ -->
  <div v-if="tab === 'edit'">
    <div class="card">
      <h3>基本信息</h3>
      <div class="grid-2">
        <div><label>姓名</label><input v-model="form.basics.name" placeholder="张三" /></div>
        <div><label>求职意向</label><input v-model="form.basics.targetJob" placeholder="前端开发工程师" /></div>
        <div><label>电话</label><input v-model="form.basics.phone" placeholder="138xxxx0000" /></div>
        <div><label>邮箱</label><input v-model="form.basics.email" placeholder="name@example.com" /></div>
        <div><label>所在城市</label><input v-model="form.basics.city" placeholder="广州" /></div>
        <div><label>个人主页 / GitHub（选填）</label><input v-model="form.basics.website" placeholder="github.com/xxx" /></div>
      </div>
    </div>

    <div class="card">
      <div class="sec-head">
        <h3>教育背景</h3>
        <button class="btn sm outline" @click="addEducation">+ 添加</button>
      </div>
      <p v-if="!form.education.length" class="empty-tip">还没有教育背景，点右上角添加</p>
      <div class="entry" v-for="(e, i) in form.education" :key="'edu' + i">
        <div class="grid-2">
          <div><label>学校</label><input v-model="e.school" placeholder="XX大学" /></div>
          <div><label>专业</label><input v-model="e.major" placeholder="计算机科学与技术" /></div>
          <div><label>学历 / 年级</label><input v-model="e.degree" placeholder="本科 · 大三在读" /></div>
          <div><label>时间</label><input v-model="e.period" placeholder="2023.09 - 2027.06" /></div>
        </div>
        <label>补充说明（选填）</label>
        <input v-model="e.detail" placeholder="GPA 3.8/4.0、专业排名前 10%、主修课程…" />
        <button class="btn sm ghost danger" @click="form.education.splice(i, 1)">删除这段</button>
      </div>
    </div>

    <div class="card">
      <div class="sec-head">
        <h3>工作 / 实习经历</h3>
        <button class="btn sm outline" @click="addExperience">+ 添加</button>
      </div>
      <p v-if="!form.experience.length" class="empty-tip">没有实习或工作经历可以留空，用下面的项目经历代替</p>
      <div class="entry" v-for="(e, i) in form.experience" :key="'exp' + i">
        <div class="grid-3">
          <div><label>单位</label><input v-model="e.org" placeholder="XX科技有限公司" /></div>
          <div><label>岗位</label><input v-model="e.role" placeholder="前端实习生" /></div>
          <div><label>时间</label><input v-model="e.period" placeholder="2025.06 - 2025.09" /></div>
        </div>
        <label>经历要点（每行一条，建议「背景 + 动作 + 成果」）</label>
        <textarea v-model="e.bulletsText" placeholder="负责官网改版，独立完成 4 个页面&#10;首屏加载从 2.1s 优化到 1.2s"></textarea>
        <button class="btn sm ghost danger" @click="form.experience.splice(i, 1)">删除这段</button>
      </div>
    </div>

    <div class="card">
      <div class="sec-head">
        <h3>项目经历</h3>
        <button class="btn sm outline" @click="addProject">+ 添加</button>
      </div>
      <p v-if="!form.projects.length" class="empty-tip">课程设计、自学项目、社团活动都可以写在这里</p>
      <div class="entry" v-for="(e, i) in form.projects" :key="'pro' + i">
        <div class="grid-3">
          <div><label>项目名称</label><input v-model="e.name" placeholder="校园二手交易平台" /></div>
          <div><label>担任角色</label><input v-model="e.role" placeholder="独立开发 / 前端负责人" /></div>
          <div><label>时间</label><input v-model="e.period" placeholder="2025.03 - 2025.06" /></div>
        </div>
        <label>项目要点（每行一条）</label>
        <textarea v-model="e.bulletsText" placeholder="使用 Vue3 + Pinia 完成 5 个页面&#10;注册用户 800+，日活 120"></textarea>
        <button class="btn sm ghost danger" @click="form.projects.splice(i, 1)">删除这段</button>
      </div>
    </div>

    <div class="card">
      <h3>专业技能</h3>
      <label>用顿号或逗号分隔</label>
      <input v-model="form.skillsText" placeholder="Vue3、JavaScript、Git、MySQL、Office" />

      <h3 style="margin-top:18px">证书 / 获奖</h3>
      <label>每行一条</label>
      <textarea v-model="form.certText" style="min-height:80px" placeholder="社会工作者职业资格证（初级）&#10;校级奖学金 2024"></textarea>

      <h3 style="margin-top:18px">自我评价</h3>
      <label>写具体的事，别写形容词</label>
      <textarea v-model="form.selfEval" style="min-height:90px" placeholder="两周内自学 Vue Router 并完成路由改造；希望在前端工程化方向继续深入"></textarea>

      <p style="color:var(--muted); font-size:13px; margin-top:12px">当前正文约 {{ charCount }} 字，学生建议 300–500 字（一页纸）。</p>
    </div>
  </div>

  <!-- ============ 实时预览 ============ -->
  <div v-if="tab === 'preview'">
    <div class="card">
      <div class="tpl-bar">
        <span class="tpl-label">简历模板</span>
        <button v-for="t in TEMPLATES" :key="t.id" class="tpl-item" :class="{ active: form.template === t.id }"
          @click="form.template = t.id">
          <b>{{ t.name }}</b><i>{{ t.desc }}</i>
        </button>
      </div>
      <p style="color:var(--muted); font-size:13px; margin-top:10px">
        这里只是预览，导出请点「成品预览」→ 打印 / 导出 PDF。
      </p>
    </div>
    <div class="paper-scroll">
      <ResumeTemplate :profile="liveProfile" :template="form.template" />
    </div>
  </div>

  <!-- ============ 岗位匹配 ============ -->
  <div v-if="tab === 'match'">
    <div class="card">
      <h3>岗位 JD 匹配分析</h3>
      <p style="color:var(--muted); font-size:13px; margin:6px 0 12px">
        把招聘网站上的岗位职责和要求整段复制进来，系统会告诉你匹配度、缺哪些关键词、该补到哪个板块。
      </p>
      <textarea v-model="jd" style="min-height:150px"
        placeholder="粘贴岗位 JD，例如：&#10;岗位职责：负责公司官网与活动页的前端开发…&#10;任职要求：本科及以上学历，熟练掌握 Vue3、TypeScript，有 1 年以上经验优先…"></textarea>
      <button class="btn" style="margin-top:12px" :disabled="matching" @click="runMatch">
        {{ matching ? '分析中…' : '分析匹配度' }}
      </button>
    </div>

    <div class="card" v-if="matchResult">
      <div class="match-top">
        <div class="score" :style="{ color: scoreColor, borderColor: scoreColor }">{{ matchResult.score }}</div>
        <div>
          <h3 style="margin-bottom:4px">匹配度 {{ matchResult.score }} 分</h3>
          <span style="color:var(--muted); font-size:13px">
            JD 提取到 {{ matchResult.total }} 个关键词，已覆盖 {{ matchResult.matched.length }} 个
            <template v-if="matchResult.source === 'ai'"> · AI 提取</template>
          </span>
        </div>
      </div>

      <div v-if="matchResult.missing.length" style="margin-top:16px">
        <h4 class="m-title">简历里缺失的关键词</h4>
        <div class="kw-list">
          <span v-for="(k, i) in matchResult.missing" :key="'m' + i" class="kw miss">
            {{ k.word }}<i>补到：{{ k.where }}</i>
          </span>
        </div>
      </div>

      <div v-if="matchResult.matched.length" style="margin-top:16px">
        <h4 class="m-title">已覆盖的关键词</h4>
        <div class="kw-list">
          <span v-for="(k, i) in matchResult.matched" :key="'h' + i" class="kw hit">{{ k.word }}</span>
        </div>
      </div>

      <div v-if="matchResult.hard.length" style="margin-top:16px">
        <h4 class="m-title">硬性要求核对</h4>
        <div v-for="(h, i) in matchResult.hard" :key="'hd' + i" class="hard-row">
          <span class="hard-flag" :class="h.optional ? 'opt' : h.met === true ? 'ok' : h.met === false ? 'no' : 'unk'">
            {{ h.optional ? '加分项' : h.met === true ? '满足' : h.met === false ? '未满足' : '看不出' }}
          </span>
          <span>{{ h.label }}：{{ h.value }}</span>
        </div>
      </div>

      <div style="margin-top:16px">
        <h4 class="m-title">修改建议</h4>
        <ul class="advice">
          <li v-for="(a, i) in matchResult.advice" :key="i">{{ a }}</li>
        </ul>
        <p style="color:var(--muted); font-size:13px; margin-top:8px">
          缺失的关键词只在你确实具备时才补，面试会逐条追问。
        </p>
      </div>
    </div>
  </div>

  <!-- ============ 优化建议 ============ -->
  <div v-if="tab === 'advice'">
    <div class="card" v-if="!suggestions.length">
      <h3>优化建议</h3>
      <p style="color:var(--muted); font-size:13px; margin-top:8px">
        点上方「开始优化」，系统会检查联系方式、弱动词、量化成果、空泛自评、岗位关键词等并给出可执行的修改。
      </p>
    </div>

    <div class="card" v-else>
      <h3 style="margin-bottom:4px">优化建议（{{ suggestions.length }} 条 · 已应用 {{ appliedCount }} 条）</h3>
      <p style="color:var(--muted); font-size:13px; margin-bottom:14px">
        带按钮的建议会直接改写简历对应位置；带输入框的请你填真实数字或事例，系统不会替你编造。
      </p>
      <div class="sug" v-for="s in suggestions" :key="s.id" :class="{ done: s.applied }">
        <div class="sug-head">
          <span class="tag type">{{ TYPE_LABEL[s.type] || s.type }}</span>
          <span class="tag" :class="s.applied ? 'adopted' : 'draft'">{{ s.applied ? '已应用' : '待处理' }}</span>
        </div>
        <p class="sug-orig">原文：{{ s.original }}</p>
        <p class="sug-main"><b>建议：</b>{{ s.suggestion }}</p>
        <p class="sug-reason"><b>理由：</b>{{ s.reason }}</p>

        <!-- 可直接应用的补丁：先看对照，再决定 -->
        <div v-if="s.patch && !s.applied" class="diff">
          <div class="diff-line before"><span>改前</span>{{ s.patch.before }}</div>
          <div class="diff-line after"><span>改后</span>{{ s.patch.after }}</div>
          <p class="diff-confirm" v-if="s.patch.confirm">{{ s.patch.confirm }}</p>
          <button class="btn sm" :disabled="busy" @click="applySuggestion(s)">确认无误，应用这条修改</button>
        </div>

        <!-- 需要用户补充事实：填了才写入 -->
        <div v-if="s.question && !s.applied" class="ask">
          <label>{{ s.question.prompt }}</label>
          <input v-model="answers[s.id]" :placeholder="s.question.placeholder" />
          <div class="ask-foot">
            <span class="hint">{{ s.question.hint }}</span>
            <button class="btn sm" :disabled="busy" @click="applySuggestion(s)">写入简历</button>
          </div>
        </div>

        <p v-if="!s.patch && !s.question && !s.applied" class="manual-tip">
          这条需要你回到「内容填写」手动修改。
        </p>
      </div>

      <div v-if="appliedCount" style="margin-top:6px">
        <button class="btn" :disabled="busy" @click="finalize">生成终稿</button>
        <span style="color:var(--muted); font-size:13px; margin-left:10px">
          终稿只汇总已应用的修改，不会新增任何你没写过的经历。
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tabs { display: flex; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
.tab-btn {
  background: var(--card-2); border: 1px solid var(--border); color: var(--muted);
  padding: 8px 16px; border-radius: 999px; cursor: pointer; font-size: 13.5px;
  transition: border-color .2s, color .2s;
}
.tab-btn.active { color: #fff; border-color: var(--primary); background: var(--primary-soft); }
.tab-btn em {
  font-style: normal; background: var(--primary); color: #fff; border-radius: 999px;
  padding: 0 6px; font-size: 11.5px; margin-left: 6px;
}
.sec-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.empty-tip { color: var(--muted); font-size: 13px; padding: 6px 0; }
.entry {
  border: 1px solid var(--border); border-radius: 12px; padding: 14px;
  margin-bottom: 12px; background: var(--card-2);
}
.entry .btn.danger { margin-top: 10px; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.grid-3 { display: grid; grid-template-columns: 1.3fr 1fr 1fr; gap: 12px; }
@media (max-width: 700px) {
  .grid-2, .grid-3 { grid-template-columns: 1fr; }
}

.tpl-bar { display: flex; gap: 10px; align-items: stretch; flex-wrap: wrap; }
.tpl-label { color: var(--muted); font-size: 13px; align-self: center; }
.tpl-item {
  flex: 1 1 180px; text-align: left; cursor: pointer;
  background: var(--card-2); border: 1px solid var(--border); border-radius: 10px;
  padding: 10px 12px; color: var(--text); transition: transform .25s, border-color .25s;
}
.tpl-item b { display: block; font-size: 14px; }
.tpl-item i { display: block; font-style: normal; font-size: 12px; color: var(--muted); margin-top: 2px; }
.tpl-item:hover { transform: translateY(-3px); border-color: var(--primary-line); }
.tpl-item.active { border-color: var(--primary); background: var(--primary-soft); }
.paper-scroll { overflow-x: auto; padding-bottom: 24px; display: flex; justify-content: center; }

/* 岗位匹配 */
.match-top { display: flex; align-items: center; gap: 16px; }
.score {
  width: 78px; height: 78px; border-radius: 50%; border: 3px solid;
  display: flex; align-items: center; justify-content: center;
  font-size: 26px; font-weight: 700; flex: none;
}
.m-title { font-size: 13.5px; color: var(--text); margin-bottom: 8px; }
.kw-list { display: flex; flex-wrap: wrap; gap: 8px; }
.kw {
  font-size: 12.5px; padding: 4px 10px; border-radius: 999px;
  border: 1px solid var(--border-strong); background: var(--card-2);
}
.kw i { font-style: normal; color: var(--muted); margin-left: 6px; font-size: 11.5px; }
.kw.hit { color: var(--green); border-color: var(--green); background: var(--green-soft); }
.kw.miss { color: var(--red); border-color: var(--red); background: var(--red-soft); }
.hard-row { display: flex; align-items: center; gap: 10px; font-size: 13.5px; margin: 6px 0; }
.hard-flag { font-size: 12px; padding: 2px 8px; border-radius: 6px; flex: none; }
.hard-flag.ok { color: var(--green); background: var(--green-soft); }
.hard-flag.no { color: var(--red); background: var(--red-soft); }
.hard-flag.unk { color: var(--amber); background: var(--amber-soft); }
.hard-flag.opt { color: var(--muted); background: rgba(255, 255, 255, .06); }
.advice { margin-left: 18px; font-size: 13.5px; line-height: 1.9; }

/* 优化建议 */
.sug {
  border: 1px solid var(--border); border-radius: 12px; padding: 14px; margin-bottom: 12px;
  background: var(--card-2);
}
.sug.done { opacity: .62; }
.sug-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
.sug-orig { font-size: 13px; color: var(--muted); }
.sug-main { margin: 6px 0; }
.sug-reason { font-size: 13px; color: var(--muted); }
.diff, .ask {
  margin-top: 10px; border-top: 1px dashed var(--border-strong); padding-top: 10px;
}
.diff-line { font-size: 13.5px; padding: 6px 10px; border-radius: 8px; margin-bottom: 6px; }
.diff-line span {
  display: inline-block; width: 38px; font-size: 12px; color: var(--muted); margin-right: 6px;
}
.diff-line.before { background: var(--red-soft); }
.diff-line.after { background: var(--green-soft); }
.diff-confirm { font-size: 13px; color: var(--amber); margin: 6px 0 10px; }
.ask label { margin-top: 0; }
.ask-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-top: 8px; }
.hint { font-size: 12.5px; color: var(--muted); }
.manual-tip { font-size: 13px; color: var(--muted); margin-top: 8px; }
</style>
