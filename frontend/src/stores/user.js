// 用户状态（Pinia）：登录态 + 当前用户信息（含自定义头像）
import { defineStore } from 'pinia'

export const useUserStore = defineStore('user', {
  state: () => ({
    token: localStorage.getItem('token'),
    info: JSON.parse(localStorage.getItem('user') || 'null'),
  }),
  getters: {
    isLoggedIn: (s) => !!s.token,
    roleLabel: (s) => (s.info?.role === 'worker' ? '社会工作者' : s.info ? '学生' : ''),
  },
  actions: {
    setSession(token, user) {
      this.token = token
      this.info = user
      localStorage.setItem('token', token)
      localStorage.setItem('user', JSON.stringify(user))
    },
    // 更新头像（个人中心上传成功后调用）
    patchUser(patch) {
      this.info = { ...this.info, ...patch }
      localStorage.setItem('user', JSON.stringify(this.info))
    },
    logout() {
      this.token = null
      this.info = null
      localStorage.removeItem('token')
      localStorage.removeItem('user')
    },
  },
})
