// axios 接口封装：统一带 token、统一错误处理
import axios from 'axios'

const api = axios.create({ baseURL: '/api', timeout: 10000 })

// 请求拦截：自动附上 JWT
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = 'Bearer ' + token
  return config
})

// 响应拦截：剥掉 axios 外壳直接返回 data；401 一律踢回登录页
api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    if (err.response?.status === 401 && localStorage.getItem('token')) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      location.href = '/login'
    }
    return Promise.reject(err.response?.data || { message: '网络异常，请稍后重试' })
  }
)

export default api
