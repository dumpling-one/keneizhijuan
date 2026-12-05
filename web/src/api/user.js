import request from '@/utils/request'

// 登录
export function login(data) {
  return request({ url: '/user/login', method: 'post', data })
}

// 修改密码
export function changePassword(data) {
  return request({ url: '/user/change-password', method: 'post', data })
}

// 上传头像
export function uploadAvatar(file) {
  const form = new FormData()
  form.append('file', file)
  return request({
    url: '/user/avatar',
    method: 'post',
    data: form,
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

// 教师/课程组长直接重置学生密码
export function resetStudentPassword(data) {
  return request({ url: '/user/reset-password', method: 'post', data })
}

// 课程组长重置教师密码
export function resetTeacherPassword(data) {
  return request({ url: '/user/reset-teacher-password', method: 'post', data })
}

// 当前用户信息
export function getUserInfo() {
  return request({ url: '/user/info', method: 'get' })
}

// 用户列表
export function getUserList(params) {
  return request({ url: '/user/list', method: 'get', params })
}

// 学生班级列表
export function getStudentClasses(params) {
  return request({ url: '/user/classes', method: 'get', params })
}

// 新增用户
export function addUser(data) {
  return request({ url: '/user/add', method: 'post', data })
}

// 批量导入
export function batchImport(data) {
  return request({ url: '/user/batch-import', method: 'post', data })
}

// Excel 批量导入
export function importUsersExcel(file, role) {
  const form = new FormData()
  form.append('file', file)
  if (role) form.append('role', role)
  return request({
    url: '/user/import-excel',
    method: 'post',
    data: form,
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

// 下载导入模板
export function downloadUserTemplate() {
  return request({ url: '/user/template', method: 'get', responseType: 'blob' })
}

// 编辑用户
export function updateUser(id, data) {
  return request({ url: `/user/${id}`, method: 'put', data })
}

// 删除用户
export function deleteUser(id) {
  return request({ url: `/user/${id}`, method: 'delete' })
}
