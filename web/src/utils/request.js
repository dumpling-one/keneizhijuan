import axios from 'axios'
import { ElMessage } from 'element-plus'
import router from '@/router'

const request = axios.create({
  // 本地开发走 vite 代理；部署到 Vercel 时通过 VITE_API_BASE_URL 指向 Render 后端
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  // AI 生成/批阅/文件解析等接口耗时较长，统一放宽到 3 分钟，避免前端误判为超时报错
  timeout: 180000
})

// 请求拦截器：自动携带 token
request.interceptors.request.use(
  config => {
    const token = sessionStorage.getItem('token')
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`
    }
    return config
  },
  error => Promise.reject(error)
)

// 响应拦截器：统一错误处理
request.interceptors.response.use(
  response => {
    // 文件下载等特殊场景直接返回
    if (response.config.responseType === 'blob') {
      return response
    }

    const res = response.data

    // 约定：后端返回 { code, data, msg } 结构
    if (res && typeof res.code !== 'undefined') {
      if (res.code === 0 || res.code === 200) {
        return res.data
      }
      // 401 未授权
      if (res.code === 401) {
        handleUnauthorized()
        return Promise.reject(new Error(res.msg || '未授权'))
      }
      ElMessage.error(res.msg || '请求失败')
      return Promise.reject(new Error(res.msg || '请求失败'))
    }

    // 平台网关返回的非标准错误体（如 {"error":"request_timeout"}），没有 code 字段。
    // 若直接放行会被业务层当成正常 data，导致 questions 为空、误报“AI 未能生成题目”。
    if (res && res.error) {
      const msg = res.error === 'request_timeout'
        ? '请求超时，AI 生成可能仍在进行，请适当减少题量或降低编程题数量后重试'
        : (typeof res.error === 'string' ? res.error : '请求失败')
      ElMessage.error(msg)
      return Promise.reject(new Error(msg))
    }

    // 若后端直接返回数据（无 code 包装），兼容处理
    return res
  },
  error => {
    // 超时：给友好中文提示，避免暴露英文 timeout 报错
    if (error.code === 'ECONNABORTED' || /timeout/i.test(error.message || '')) {
      ElMessage.error('请求超时，AI 生成可能仍在进行中，请稍后刷新查看或重试')
      return Promise.reject(error)
    }
    const status = error.response?.status
    if (status === 401) {
      handleUnauthorized()
    } else if (status === 403) {
      ElMessage.error('无权访问')
    } else if (status === 404) {
      ElMessage.error('请求的资源不存在')
    } else if (status >= 500) {
      ElMessage.error('服务器异常，请稍后重试')
    } else {
      ElMessage.error(error.message || '网络异常')
    }
    return Promise.reject(error)
  }
)

function handleUnauthorized() {
  sessionStorage.removeItem('token')
  sessionStorage.removeItem('user')
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  if (router.currentRoute.value.path !== '/login') {
    ElMessage.warning('登录已过期，请重新登录')
    router.push('/login')
  }
}

export default request
