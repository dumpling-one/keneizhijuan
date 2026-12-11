import request from '@/utils/request'

// 首页看板统计
export function getDashboard() {
  return request({ url: '/stats/dashboard', method: 'get' })
}

// 近 N 天作答趋势
export function getTrend(params) {
  return request({ url: '/stats/trend', method: 'get', params })
}

// 班级学情
export function getClassStats(params) {
  return request({ url: '/stats/class', method: 'get', params })
}

// 首页统计卡片下钻名单（不及格 / 未解锁终结）
export function getInsight(params) {
  return request({ url: '/stats/insight', method: 'get', params })
}

// 学生学情
export function getStudentStats(id, params) {
  return request({ url: `/stats/student/${id}`, method: 'get', params })
}

// 排名
export function getRanking(params) {
  return request({ url: '/stats/ranking', method: 'get', params })
}

// 终结性考试解锁权限
export function getFinalExamPermission(params) {
  return request({ url: '/permission/final-exam', method: 'get', params })
}
