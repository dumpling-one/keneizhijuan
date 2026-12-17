import request from '@/utils/request'

// 提交答题（AI 批阅耗时较长，单独放宽超时，避免批阅成功但前端提前报错）
export function submitAnswer(data) {
  return request({ url: '/answer/submit', method: 'post', data, timeout: 180000 })
}

// 答题记录
export function getAnswerRecords(params) {
  return request({ url: '/answer/records', method: 'get', params })
}

// 单份答卷详情（含要点批阅结果）
export function getAnswerRecord(id) {
  return request({ url: `/answer/record/${id}`, method: 'get' })
}
