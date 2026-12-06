import request from '@/utils/request'

// 设备与操作监控（仅课程组长 leader）

// 在线用户列表（最近 5 分钟活跃）
export function getOnlineUsers() {
  return request({ url: '/admin/activity', method: 'get' })
}

// 操作日志（可按 user_id 过滤，分页）
export function getOperationLogs(params) {
  return request({ url: '/admin/logs', method: 'get', params })
}

// 撤回预览：某用户创建了哪些可被撤回的数据
export function getRollbackPreview(userId) {
  return request({ url: '/admin/rollback/preview', method: 'get', params: { user_id: userId } })
}

// 执行一键撤回（仅撤回该用户的"新建"类数据）
export function doRollback(userId) {
  return request({ url: '/admin/rollback', method: 'post', data: { user_id: userId } })
}
