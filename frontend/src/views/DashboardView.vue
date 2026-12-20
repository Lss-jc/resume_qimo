<script setup>
// 工作台（数据看板）：金木研主题 Hero + 统计卡片 + 简历进化度 + 快捷入口 + 最近简历
import { ref, computed, onMounted } from 'vue'
import api from '../api'
import { useUserStore } from '../stores/user'

const store = useUserStore()
const stats = ref(null)
const greeting = ref('')

const STATUS_TEXT = { draft: '草稿', optimized: '已优化', final: '已定稿' }

// 核心板块：用素材图作封面，悬停时卡片升起、封面缓动放大
const MODULES = [
  {
    no: 'MODULE 01', kicker: 'AI DRAFT', title: 'AI 生成初稿',
    desc: '填写目标岗位与经历要点，智能体自动成文，30 秒拿到一份结构完整的简历初稿。',
    img: '/img/art_card_dark.jpg', pos: 'center 22%', to: '/resumes/edit',
  },
  {
    no: 'MODULE 02', kicker: 'OPTIMIZE', title: '优化建议引擎',
    desc: '量化不足、弱动词、关键词缺失逐条指出，一键采纳并融合成终稿。',
    img: '/img/art_white_kaneki.jpg', pos: 'center 26%', to: '/resumes',
  },
  {
    no: 'MODULE 03', kicker: 'AI ADVISOR', title: 'AI 顾问答疑',
    desc: '怎么写自我介绍、没有经验怎么办？简历难题随时问，对话历史自动存档。',
    img: '/img/ai_avatar.jpg', pos: 'center 50%', to: '/assistant',
  },
  {
    no: 'MODULE 04', kicker: 'GHOUL ID', title: '个人中心',
    desc: '上传自定义头像、管理账号资料，查看属于你的简历进化档案。',
    img: '/img/art_hands.jpg', pos: 'center 18%', to: '/profile',
  },
]

async function load() {
  stats.value = await api.get('/stats')
}

// 简历进化度 = 已定稿简历占比
const power = computed(() => {
  if (!stats.value?.resumeTotal) return 0
  return Math.round((stats.value.finalCount / stats.value.resumeTotal) * 100)
})

onMounted(() => {
  load()
  const h = new Date().getHours()
  greeting.value = (h < 6 ? '夜深了' : h < 12 ? '早上好' : h < 18 ? '下午好' : '晚上好') + '，' + (store.info?.username || '')
})
</script>

<template>
  <div v-if="stats">
    <!-- Hero：金木研主视觉 -->
    <section class="hero">
      <div class="hero-media"></div>
      <span class="hero-kanji">東京喰種</span>
      <span class="hero-seal">喰</span>
      <div class="hero-inner">
        <div class="hero-kicker">TOKYO GHOUL EDITION · 喰种级简历工坊</div>
        <h1 class="hero-title">{{ greeting }}<br />觉醒吧，<em>求职者</em>。</h1>
        <p class="hero-desc">
          别让一份平庸的简历把你挡在门外。<b>AI 顾问 · 智能初稿 · 优化建议 · 终稿生成</b>，
          四步完成进化，让每一份简历都露出獠牙。
        </p>
        <div class="hero-actions">
          <RouterLink to="/resumes/edit" class="btn">+ 新建简历</RouterLink>
          <RouterLink to="/assistant" class="btn outline">咨询 AI 助手</RouterLink>
        </div>
        <div class="hero-meta">
          <div><span>{{ stats.resumeTotal }}<i>份</i></span>简历档案</div>
          <div><span>{{ stats.finalCount }}<i>份</i></span>完成进化</div>
          <div><span>{{ stats.adoptedCount }}<i>条</i></span>已采纳建议</div>
        </div>
      </div>
    </section>

    <!-- 统计卡片 -->
    <div class="stat-grid" style="margin-bottom: 16px">
      <div class="card stat-card">
        <div class="icon-chip" style="background:var(--primary-soft); color:#ff5b6b">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>
        </div>
        <div class="num">{{ stats.resumeTotal }}</div>
        <div class="label">简历总数</div>
      </div>
      <div class="card stat-card">
        <div class="icon-chip" style="background:var(--green-soft); color:var(--green)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </div>
        <div class="num">{{ stats.finalCount }}</div>
        <div class="label">已定稿简历</div>
      </div>
      <div class="card stat-card">
        <div class="icon-chip" style="background:var(--amber-soft); color:var(--amber)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.22L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
        </div>
        <div class="num">{{ stats.suggestionTotal }}</div>
        <div class="label">优化建议（采纳 {{ stats.adoptedCount }}）</div>
      </div>
      <div class="card stat-card">
        <div class="icon-chip" style="background:var(--primary-soft); color:#ff5b6b">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
        </div>
        <div class="num">{{ stats.consultCount }}</div>
        <div class="label">AI 咨询次数</div>
      </div>
    </div>

    <!-- 简历进化度 -->
    <div class="card">
      <div class="power-row">
        <div class="power-info">
          <div class="pt">简历进化度 · EVOLUTION</div>
          <div class="pd">已定稿 {{ stats.finalCount }} / {{ stats.resumeTotal }} 份 · 采纳建议 {{ stats.adoptedCount }} / {{ stats.suggestionTotal }} 条</div>
          <div class="power-bar"><div class="power-fill" :style="{ width: (power || 2) + '%' }"></div></div>
        </div>
        <div class="power-val">{{ power }}<span style="font-size:15px">%</span></div>
      </div>
    </div>

    <!-- 核心板块：图片封面卡片（鼠标移入升起，移出回落） -->
    <div class="card modules-card">
      <div class="section-title">
        <span>核心板块 · MODULES</span>
        <span class="modules-hint">HOVER TO RISE</span>
      </div>
      <div class="module-grid">
        <RouterLink v-for="m in MODULES" :key="m.no" :to="m.to" class="module-card">
          <div class="mc-cover">
            <img :src="m.img" :alt="m.title" :style="{ objectPosition: m.pos }" loading="lazy" />
            <span class="mc-badge">{{ m.no }} · {{ m.kicker }}</span>
          </div>
          <div class="mc-body">
            <div class="mc-title">
              <span>{{ m.title }}</span>
              <i aria-hidden="true">↗</i>
            </div>
            <p class="mc-desc">{{ m.desc }}</p>
          </div>
        </RouterLink>
      </div>
    </div>

    <!-- 最近简历 -->
    <div class="card">
      <div class="section-title">
        <span>最近简历</span>
        <RouterLink to="/resumes" class="btn sm ghost" style="text-decoration:none">查看全部</RouterLink>
      </div>
      <div class="empty" v-if="!stats.recent.length">还没有简历，点上方「新建简历」开始</div>
      <div v-for="r in stats.recent" :key="r.id" class="row-item">
        <RouterLink :to="`/resumes/edit/${r.id}`" style="flex:1; min-width:0; text-decoration:none">
          <div style="font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap">{{ r.title }}</div>
          <div style="font-size:12.5px; color:var(--muted)">{{ r.target_job || '未填目标岗位' }} · {{ r.updated_at }}</div>
        </RouterLink>
        <span class="tag" :class="r.status">{{ STATUS_TEXT[r.status] }}</span>
      </div>
    </div>

    <!-- 底部官方 Key Visual 横幅 -->
    <section class="gh-banner">
      <div class="gh-banner-media"></div>
      <div class="gh-banner-text">
        <span class="gb-kicker">TOKYO GHOUL · KEY VISUAL</span>
        <div class="gb-line">「与其被世界吞噬，<br />不如让世界记住你的名字。」</div>
        <div class="gb-sub">喰种级简历工坊 · 让每一份简历都露出獠牙</div>
      </div>
    </section>
  </div>
</template>
