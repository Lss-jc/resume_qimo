<script setup>
// 应用骨架：桌面侧边栏 + 顶栏 + 移动端底部 Tab 栏（一键跳转）
// 未登录（登录页）时隐藏所有导航外壳，展示整屏画廊式登录页
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from './stores/user'
import UserAvatar from './components/UserAvatar.vue'
import SiteFooter from './components/SiteFooter.vue'
import SnowTrail from './components/SnowTrail.vue'

const route = useRoute()
const router = useRouter()
const store = useUserStore()

const NAV = [
  { name: 'dashboard', path: '/dashboard', label: '工作台', icon: 'grid' },
  { name: 'list', path: '/resumes', label: '我的简历', icon: 'doc' },
  { name: 'assistant', path: '/assistant', label: 'AI 助手', icon: 'chat' },
  { name: 'profile', path: '/profile', label: '个人中心', icon: 'user' },
]

// 依据路由名称判断激活：编辑/预览页归属"我的简历"高亮
const activeName = computed(() => {
  const n = route.name
  if (n === 'edit' || n === 'preview') return 'list'
  return n
})

const pageTitle = computed(() => {
  const n = route.name
  return { dashboard: '工作台', list: '我的简历', edit: '编辑简历', preview: '成品预览', assistant: 'AI 助手', profile: '个人中心' }[n] || ''
})

function isActive(item) { return activeName.value === item.name }
function onLogout() { store.logout(); router.push('/login') }
</script>

<template>
  <div class="gh-backdrop" aria-hidden="true"></div>
  <!-- 鼠标轨迹：雪花粒子（全局） -->
  <SnowTrail />

  <div class="app-shell" :class="{ 'is-auth': !store.isLoggedIn }">
    <!-- 桌面侧边栏 -->
    <aside class="sidebar no-print" v-if="store.isLoggedIn">
      <div class="brand">
        <img class="brand-logo" src="/img/kaneki_emblem.jpg" alt="品牌标识" />
        <div>
          <span class="brand-name">简历优化建议助手</span>
          <span class="brand-sub">TOKYO GHOUL EDITION</span>
        </div>
      </div>

      <nav class="side-nav">
        <div class="nav-label">NAVIGATION / 导航</div>
        <RouterLink v-for="item in NAV" :key="item.name" :to="item.path" class="side-link" :class="{ active: isActive(item) }">
          <svg v-if="item.icon === 'grid'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
          <svg v-else-if="item.icon === 'doc'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6M9 17h6"/></svg>
          <svg v-else-if="item.icon === 'chat'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
          <svg v-else-if="item.icon === 'user'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="side-quote">
        「与其被世界吞噬，<br />不如让世界记住你的名字。」<br />
        <b>—— 觉醒，从一份简历开始</b>
      </div>

      <div class="side-user">
        <UserAvatar :user="store.info" :size="38" />
        <div class="meta">
          <div class="name">{{ store.info?.username }}</div>
          <div class="role">{{ store.roleLabel }}</div>
        </div>
        <button class="side-logout" @click="onLogout">退出</button>
      </div>
      <div class="side-version">TOKYO GHOUL EDITION · V2.0</div>
    </aside>

    <!-- 主区 -->
    <div class="main">
      <header class="topbar no-print" v-if="store.isLoggedIn">
        <div class="mobile-brand">
          <img class="brand-logo" src="/img/kaneki_emblem.jpg" alt="品牌标识" /> 简历优化建议助手
        </div>
        <div class="page-title">{{ pageTitle }}</div>
        <div class="topbar-right">
          <RouterLink to="/assistant" class="top-quick"><i></i>AI 顾问在线</RouterLink>
          <RouterLink v-if="store.isLoggedIn" to="/profile" style="text-decoration:none; display:flex">
            <UserAvatar :user="store.info" :size="34" />
          </RouterLink>
        </div>
      </header>

      <main class="content" :class="{ 'no-print': !store.isLoggedIn }">
        <RouterView />
      </main>
      <!-- 站点底部导航（多栏页脚） -->
      <SiteFooter v-if="store.isLoggedIn" />
    </div>

    <!-- 移动端底部 Tab（一键跳转） -->
    <nav class="tabbar" v-if="store.isLoggedIn">
      <RouterLink v-for="item in NAV" :key="item.name" :to="item.path" class="tab-item" :class="{ active: isActive(item) }">
        <svg v-if="item.icon === 'grid'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
        <svg v-else-if="item.icon === 'doc'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6M9 17h6"/></svg>
        <svg v-else-if="item.icon === 'chat'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
        <svg v-else-if="item.icon === 'user'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        {{ item.label }}
      </RouterLink>
    </nav>
  </div>
</template>
