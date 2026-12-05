import request from '@/utils/request'

// 上传资源（form-data）
export function uploadResource(formData) {
  return request({
    url: '/resource/upload',
    method: 'post',
    data: formData,
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

// 资源列表
export function getResourceList(params) {
  return request({ url: '/resource/list', method: 'get', params })
}

// 切换上下架
export function toggleResource(id) {
  return request({ url: `/resource/${id}/toggle`, method: 'put' })
}

// 手动修改分类
export function updateResourceCategory(id, category) {
  return request({ url: `/resource/${id}/category`, method: 'put', data: { category } })
}

// 重新识别分类与解析状态
export function reparseResource(id) {
  return request({ url: `/resource/${id}/reparse`, method: 'post', timeout: 60000 })
}

// 删除资源
export function deleteResource(id) {
  return request({ url: `/resource/${id}`, method: 'delete' })
}

// 按原始文件名下载资源
export function downloadResource(id) {
  return request({ url: `/resource/${id}/download`, method: 'get', responseType: 'blob' })
}
