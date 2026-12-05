import request from '@/utils/request'

// 我的徽章墙
export function getMyBadges() {
  return request({ url: '/badge/my', method: 'get' })
}
