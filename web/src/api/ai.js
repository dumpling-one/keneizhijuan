import request from '@/utils/request'

// 获取 AI 服务配置
export function getAIConfig() {
  return request({ url: '/ai/config', method: 'get' })
}

// 更新 AI 服务配置（仅课程组长）
export function updateAIConfig(data) {
  return request({ url: '/ai/config', method: 'put', data })
}

// 测试当前 API Key 与模型连接（仅课程组长）
export function testAIConfig() {
  return request({ url: '/ai/config/test', method: 'post' })
}
