import request from '@/utils/request'

// 开启复盘：提交答卷 ID，返回首轮追问与未命中要点
export function startReviewer(recordId) {
  return request({ url: '/reviewer/start', method: 'post', data: { record_id: recordId } })
}

// 提交一轮回答：返回掌握度判断、追问或小结
export function submitReviewerTurn(conversationId, message) {
  return request({ url: '/reviewer/turn', method: 'post', data: { conversation_id: conversationId, message } })
}

// 复盘会话详情（学生本人 / 教师 / 组长）
export function getReviewerSession(conversationId) {
  return request({ url: `/reviewer/${conversationId}`, method: 'get' })
}
