import request from '@/utils/request'

// 发送提问给智学小卷（调用 DeepSeek 答疑智能体，自动创建或续接会话）
export function sendChat(data) {
  return request({ url: '/chat/send', method: 'post', data, timeout: 60000 })
}

// 7 天内的会话记忆列表
export function getConversations(params) {
  return request({ url: '/chat/conversations', method: 'get', params })
}

// 新建会话
export function createConversation(data) {
  return request({ url: '/chat/conversations', method: 'post', data })
}

// 获取会话消息
export function getConversationMessages(id) {
  return request({ url: `/chat/conversations/${id}/messages`, method: 'get' })
}

// 删除会话（主动清除记忆）
export function deleteConversation(id) {
  return request({ url: `/chat/conversations/${id}`, method: 'delete' })
}

// 兼容旧接口：当前课程最近会话的消息
export function getChatHistory(params) {
  return request({ url: '/chat/history', method: 'get', params })
}
