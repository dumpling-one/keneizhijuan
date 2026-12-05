import request from '@/utils/request'

// 知识点树（学生端自动合并个人修改）
export function getKnowledgeTree(params) {
  return request({ url: '/knowledge/tree', method: 'get', params })
}

// 基于课程资料 AI 生成知识点结构
export function generateKnowledge(data) {
  return request({ url: '/knowledge/generate', method: 'post', data, timeout: 300000 })
}

// 新增知识点
export function addKnowledge(data) {
  return request({ url: '/knowledge/add', method: 'post', data })
}

// 编辑知识点
export function updateKnowledge(id, data) {
  return request({ url: `/knowledge/${id}`, method: 'put', data })
}

// AI 生成 / 重新生成单个知识点解析
export function generateKnowledgeExplanation(id) {
  return request({ url: `/knowledge/${id}/explanation`, method: 'post', timeout: 180000 })
}

// 删除知识点
export function deleteKnowledge(id) {
  return request({ url: `/knowledge/${id}`, method: 'delete' })
}

// 学生个人修改（解析 / 重点标记）
export function savePersonalKnowledge(id, data) {
  return request({ url: `/knowledge/${id}/personal`, method: 'put', data })
}

// 学生恢复为教师版本
export function resetPersonalKnowledge(id) {
  return request({ url: `/knowledge/${id}/personal`, method: 'delete' })
}
