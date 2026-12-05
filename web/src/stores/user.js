import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { login as loginApi } from '@/api/user'

export const useUserStore = defineStore('user', () => {
  // 清理旧版本遗留在 localStorage 的长期登录态，保证重新启动后先进入登录页
  localStorage.removeItem('token')
  localStorage.removeItem('user')

  // 登录态只保存在当前会话中：关闭浏览器/程序后自动失效
  const token = ref(sessionStorage.getItem('token') || '')
  const user = ref(JSON.parse(sessionStorage.getItem('user') || 'null'))

  const isLoggedIn = computed(() => !!token.value)
  const isLeader = computed(() => user.value?.role === 'leader')
  const isTeacher = computed(() => user.value?.role === 'teacher')

  async function login(account, password, role) {
    const res = await loginApi({ account, password, role })
    token.value = res.token
    user.value = res.user
    sessionStorage.setItem('token', res.token)
    sessionStorage.setItem('user', JSON.stringify(res.user))
    return res
  }

  function logout() {
    token.value = ''
    user.value = null
    sessionStorage.removeItem('token')
    sessionStorage.removeItem('user')
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  }

  function updateUser(info) {
    user.value = { ...user.value, ...info }
    sessionStorage.setItem('user', JSON.stringify(user.value))
  }

  return { token, user, isLoggedIn, isLeader, isTeacher, login, logout, updateUser }
})
