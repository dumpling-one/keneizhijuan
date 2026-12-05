import request from '@/utils/request'

// 错题列表（按课程汇总各类型试卷的错题）
export function getWrongList(params) {
  return request({ url: '/wrong/list', method: 'get', params })
}

// AI 解析单道错题（耗时较长，单独放宽超时）
export function analyzeWrongQuestion(data) {
  return request({ url: '/wrong/analyze', method: 'post', data, timeout: 180000 })
}
