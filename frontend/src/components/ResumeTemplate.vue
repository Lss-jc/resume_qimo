<script setup>
// A4 简历模板组件：把结构化 profile 渲染成可直接投递的纸质简历
// 三套模板共用同一份数据，切换模板不需要改内容
import { computed } from 'vue'
import { normalizeProfile } from '../utils/profile'

const props = defineProps({
  profile: { type: Object, default: () => ({}) },
  template: { type: String, default: 'classic' },
})

const p = computed(() => normalizeProfile(props.profile))
const contact = computed(() =>
  [p.value.basics.phone, p.value.basics.email, p.value.basics.city, p.value.basics.website].filter(Boolean)
)
const tpl = computed(() => (['classic', 'modern', 'compact'].includes(props.template) ? props.template : 'classic'))
</script>

<template>
  <div class="rt-paper" :class="`rt-${tpl}`">
    <!-- ================= 经典单栏 ================= -->
    <template v-if="tpl === 'classic'">
      <header class="rt-head">
        <h1>{{ p.basics.name || '姓名' }}</h1>
        <div class="rt-contact" v-if="contact.length">{{ contact.join('  |  ') }}</div>
        <div class="rt-job" v-if="p.basics.targetJob">求职意向：{{ p.basics.targetJob }}</div>
      </header>

      <section v-if="p.education.length">
        <h2>教育背景</h2>
        <div class="rt-item" v-for="(e, i) in p.education" :key="'edu' + i">
          <div class="rt-row"><b>{{ e.school }}</b><span>{{ e.period }}</span></div>
          <div class="rt-sub" v-if="e.major || e.degree">{{ [e.major, e.degree].filter(Boolean).join(' · ') }}</div>
          <div class="rt-detail" v-if="e.detail">{{ e.detail }}</div>
        </div>
      </section>

      <section v-if="p.experience.length">
        <h2>工作 / 实习经历</h2>
        <div class="rt-item" v-for="(e, i) in p.experience" :key="'exp' + i">
          <div class="rt-row"><b>{{ e.org }}</b><span>{{ e.period }}</span></div>
          <div class="rt-sub" v-if="e.role">{{ e.role }}</div>
          <ul v-if="e.bullets.length">
            <li v-for="(b, bi) in e.bullets" :key="bi">{{ b }}</li>
          </ul>
        </div>
      </section>

      <section v-if="p.projects.length">
        <h2>项目经历</h2>
        <div class="rt-item" v-for="(e, i) in p.projects" :key="'pro' + i">
          <div class="rt-row"><b>{{ e.name }}</b><span>{{ e.period }}</span></div>
          <div class="rt-sub" v-if="e.role">{{ e.role }}</div>
          <ul v-if="e.bullets.length">
            <li v-for="(b, bi) in e.bullets" :key="bi">{{ b }}</li>
          </ul>
        </div>
      </section>

      <section v-if="p.skills.length">
        <h2>专业技能</h2>
        <p class="rt-text">{{ p.skills.join('、') }}</p>
      </section>

      <section v-if="p.certificates.length">
        <h2>证书 / 获奖</h2>
        <ul>
          <li v-for="(c, i) in p.certificates" :key="'cer' + i">{{ c }}</li>
        </ul>
      </section>

      <section v-if="p.selfEval">
        <h2>自我评价</h2>
        <p class="rt-text">{{ p.selfEval }}</p>
      </section>
    </template>

    <!-- ================= 现代双栏 ================= -->
    <template v-else-if="tpl === 'modern'">
      <div class="rt-m-side">
        <h1>{{ p.basics.name || '姓名' }}</h1>
        <div class="rt-m-job" v-if="p.basics.targetJob">{{ p.basics.targetJob }}</div>

        <h3 v-if="contact.length">联系方式</h3>
        <ul class="rt-m-contact">
          <li v-for="(c, i) in contact" :key="i">{{ c }}</li>
        </ul>

        <template v-if="p.skills.length">
          <h3>专业技能</h3>
          <ul class="rt-m-skills">
            <li v-for="(s, i) in p.skills" :key="i">{{ s }}</li>
          </ul>
        </template>

        <template v-if="p.certificates.length">
          <h3>证书 / 获奖</h3>
          <ul class="rt-m-skills">
            <li v-for="(c, i) in p.certificates" :key="i">{{ c }}</li>
          </ul>
        </template>
      </div>

      <div class="rt-m-main">
        <section v-if="p.education.length">
          <h2>教育背景</h2>
          <div class="rt-item" v-for="(e, i) in p.education" :key="'edu' + i">
            <div class="rt-row"><b>{{ e.school }}</b><span>{{ e.period }}</span></div>
            <div class="rt-sub" v-if="e.major || e.degree">{{ [e.major, e.degree].filter(Boolean).join(' · ') }}</div>
            <div class="rt-detail" v-if="e.detail">{{ e.detail }}</div>
          </div>
        </section>

        <section v-if="p.experience.length">
          <h2>工作 / 实习经历</h2>
          <div class="rt-item" v-for="(e, i) in p.experience" :key="'exp' + i">
            <div class="rt-row"><b>{{ e.org }}</b><span>{{ e.period }}</span></div>
            <div class="rt-sub" v-if="e.role">{{ e.role }}</div>
            <ul v-if="e.bullets.length">
              <li v-for="(b, bi) in e.bullets" :key="bi">{{ b }}</li>
            </ul>
          </div>
        </section>

        <section v-if="p.projects.length">
          <h2>项目经历</h2>
          <div class="rt-item" v-for="(e, i) in p.projects" :key="'pro' + i">
            <div class="rt-row"><b>{{ e.name }}</b><span>{{ e.period }}</span></div>
            <div class="rt-sub" v-if="e.role">{{ e.role }}</div>
            <ul v-if="e.bullets.length">
              <li v-for="(b, bi) in e.bullets" :key="bi">{{ b }}</li>
            </ul>
          </div>
        </section>

        <section v-if="p.selfEval">
          <h2>自我评价</h2>
          <p class="rt-text">{{ p.selfEval }}</p>
        </section>
      </div>
    </template>

    <!-- ================= 紧凑社招 ================= -->
    <template v-else>
      <header class="rt-c-head">
        <h1>{{ p.basics.name || '姓名' }}</h1>
        <div class="rt-c-meta">
          <span v-if="p.basics.targetJob">{{ p.basics.targetJob }}</span>
          <span v-for="(c, i) in contact" :key="i">{{ c }}</span>
        </div>
      </header>

      <section v-if="p.education.length">
        <h2>教育背景</h2>
        <div class="rt-c-line" v-for="(e, i) in p.education" :key="'edu' + i">
          <b>{{ e.school }}</b>
          <span>{{ [e.major, e.degree].filter(Boolean).join(' · ') }}</span>
          <span class="rt-c-period">{{ e.period }}</span>
          <div class="rt-detail" v-if="e.detail">{{ e.detail }}</div>
        </div>
      </section>

      <section v-if="p.experience.length">
        <h2>工作 / 实习经历</h2>
        <div class="rt-item" v-for="(e, i) in p.experience" :key="'exp' + i">
          <div class="rt-row"><b>{{ e.org }}</b><em v-if="e.role">{{ e.role }}</em><span>{{ e.period }}</span></div>
          <ul v-if="e.bullets.length">
            <li v-for="(b, bi) in e.bullets" :key="bi">{{ b }}</li>
          </ul>
        </div>
      </section>

      <section v-if="p.projects.length">
        <h2>项目经历</h2>
        <div class="rt-item" v-for="(e, i) in p.projects" :key="'pro' + i">
          <div class="rt-row"><b>{{ e.name }}</b><em v-if="e.role">{{ e.role }}</em><span>{{ e.period }}</span></div>
          <ul v-if="e.bullets.length">
            <li v-for="(b, bi) in e.bullets" :key="bi">{{ b }}</li>
          </ul>
        </div>
      </section>

      <section v-if="p.skills.length">
        <h2>专业技能</h2>
        <p class="rt-text">{{ p.skills.join('、') }}</p>
      </section>

      <section v-if="p.certificates.length">
        <h2>证书 / 获奖</h2>
        <p class="rt-text">{{ p.certificates.join('；') }}</p>
      </section>

      <section v-if="p.selfEval">
        <h2>自我评价</h2>
        <p class="rt-text">{{ p.selfEval }}</p>
      </section>
    </template>
  </div>
</template>

<style scoped>
/* 纸张：始终白底黑字，不受站点暗黑主题影响 */
.rt-paper {
  width: 210mm;
  min-height: 297mm;
  margin: 0 auto;
  background: #fff;
  color: #1c1c1e;
  padding: 16mm 18mm;
  font-size: 10.5pt;
  line-height: 1.62;
  font-family: "Microsoft YaHei", "PingFang SC", "Helvetica Neue", Arial, sans-serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.rt-paper h1 { font-size: 22pt; font-weight: 700; letter-spacing: 3px; color: #111; }
.rt-paper h2 {
  font-size: 11.5pt; font-weight: 700; color: #111;
  margin: 14px 0 6px; padding-bottom: 3px; border-bottom: 1.5px solid #2b2b2e;
}
.rt-paper ul { margin: 3px 0 0 16px; padding: 0; }
.rt-paper li { margin: 2px 0; }
.rt-row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.rt-row b { font-size: 10.5pt; }
.rt-row span { color: #555; font-size: 9.5pt; white-space: nowrap; }
.rt-row em { font-style: normal; color: #444; font-size: 10pt; margin-left: 6px; }
.rt-sub { color: #444; font-size: 10pt; }
.rt-detail { color: #444; font-size: 10pt; margin-top: 2px; }
.rt-text { margin: 2px 0; text-align: justify; }
.rt-item { margin-bottom: 8px; }

/* ---------- 经典单栏 ---------- */
.rt-classic .rt-head { text-align: center; margin-bottom: 6px; }
.rt-classic .rt-contact { color: #444; font-size: 10pt; margin-top: 4px; }
.rt-classic .rt-job { color: #2b2b2e; font-size: 10.5pt; margin-top: 3px; font-weight: 600; }

/* ---------- 现代双栏 ---------- */
.rt-modern { display: grid; grid-template-columns: 62mm 1fr; padding: 0; }
.rt-modern .rt-m-side {
  background: #f3f3f4; padding: 16mm 9mm 16mm 12mm; border-right: 1px solid #e3e3e6;
}
.rt-modern .rt-m-side h1 { font-size: 20pt; letter-spacing: 2px; }
.rt-modern .rt-m-job { color: #b3122a; font-weight: 600; margin-top: 4px; font-size: 10.5pt; }
.rt-modern .rt-m-side h3 {
  font-size: 10pt; font-weight: 700; margin: 16px 0 5px; padding-bottom: 3px;
  border-bottom: 1px solid #c9c9ce; color: #2b2b2e;
}
.rt-modern .rt-m-contact, .rt-modern .rt-m-skills { list-style: none; margin: 0; padding: 0; }
.rt-modern .rt-m-contact li, .rt-modern .rt-m-skills li {
  font-size: 9.5pt; color: #3a3a3d; margin: 3px 0; word-break: break-all;
}
.rt-modern .rt-m-skills li::before { content: "▪ "; color: #b3122a; }
.rt-modern .rt-m-main { padding: 16mm 14mm 16mm 10mm; }
.rt-modern .rt-m-main h2 {
  border-bottom: none; border-left: 3px solid #b3122a; padding-left: 8px; margin-top: 2px;
}
.rt-modern .rt-m-main section + section { margin-top: 12px; }

/* ---------- 紧凑社招 ---------- */
.rt-compact { font-size: 9.8pt; line-height: 1.5; padding: 12mm 15mm; }
.rt-compact h1 { font-size: 19pt; letter-spacing: 2px; }
.rt-compact .rt-c-head {
  display: flex; align-items: baseline; gap: 14px; flex-wrap: wrap;
  border-bottom: 2px solid #2b2b2e; padding-bottom: 6px; margin-bottom: 4px;
}
.rt-compact .rt-c-meta { display: flex; gap: 10px; flex-wrap: wrap; color: #444; font-size: 9.5pt; }
.rt-compact .rt-c-meta span + span::before { content: "| "; color: #b9b9be; }
.rt-compact h2 { font-size: 10.5pt; margin: 10px 0 4px; border-bottom: 1px solid #d5d5d9; }
.rt-compact .rt-c-line { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; }
.rt-compact .rt-c-line span { color: #444; font-size: 9.5pt; }
.rt-compact .rt-c-period { margin-left: auto; color: #666 !important; }
.rt-compact .rt-item { margin-bottom: 6px; }

/* ---------- 打印：A4 满幅、白底、去掉页面装饰 ---------- */
@media print {
  .rt-paper {
    width: auto; min-height: 0; margin: 0; padding: 12mm 14mm;
    box-shadow: none !important; border: none !important;
  }
  .rt-modern { padding: 0; }
  .rt-modern .rt-m-side { padding: 12mm 8mm 12mm 10mm; }
  .rt-modern .rt-m-main { padding: 12mm 12mm 12mm 9mm; }
  .rt-compact { padding: 10mm 14mm; }
}

/* ---------- 窄屏预览：整体缩放，不破坏版式 ---------- */
@media screen and (max-width: 900px) {
  .rt-paper { width: 100%; min-height: auto; padding: 18px 16px; }
  .rt-modern { grid-template-columns: 1fr; }
  .rt-modern .rt-m-side { border-right: none; border-bottom: 1px solid #e3e3e6; padding: 18px 16px; }
  .rt-modern .rt-m-main { padding: 16px; }
}
</style>
