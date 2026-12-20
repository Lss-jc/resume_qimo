// 路由：登录页 + 6 个业务页面（工作台 / AI 助手 / 简历列表 / 编辑 / 成品预览 / 个人中心）
import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '../stores/user'
import LoginView from '../views/LoginView.vue'
import DashboardView from '../views/DashboardView.vue'
import AssistantView from '../views/AssistantView.vue'
import ResumeListView from '../views/ResumeListView.vue'
import ResumeEditView from '../views/ResumeEditView.vue'
import ResumePreviewView from '../views/ResumePreviewView.vue'
import ProfileView from '../views/ProfileView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: LoginView },
    { path: '/', redirect: '/dashboard' },
    { path: '/dashboard', name: 'dashboard', component: DashboardView },
    { path: '/assistant', name: 'assistant', component: AssistantView },
    { path: '/resumes', name: 'list', component: ResumeListView },
    { path: '/resumes/edit/:id?', name: 'edit', component: ResumeEditView },
    { path: '/resumes/preview/:id', name: 'preview', component: ResumePreviewView },
    { path: '/profile', name: 'profile', component: ProfileView },
    { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
  ],
})

// 路由守卫：未登录一律先去登录页；已登录再访问登录页直接回工作台
router.beforeEach((to) => {
  const store = useUserStore()
  if (to.name !== 'login' && !store.isLoggedIn) return { name: 'login' }
  if (to.name === 'login' && store.isLoggedIn) return { name: 'dashboard' }
})

export default router
