import request from '@/utils/request'

// 创建课程
export function createCourse(data) {
  return request({ url: '/course/create', method: 'post', data })
}

// 课程列表
export function getCourseList() {
  return request({ url: '/course/list', method: 'get' })
}

// 课程详情
export function getCourseDetail(id) {
  return request({ url: `/course/${id}`, method: 'get' })
}

// 编辑课程
export function updateCourse(id, data) {
  return request({ url: `/course/${id}`, method: 'put', data })
}

// 删除课程（连同课程下所有关联数据）
export function deleteCourse(id) {
  return request({ url: `/course/${id}`, method: 'delete' })
}

// 加入课程
export function joinCourse(data) {
  return request({ url: '/course/join', method: 'post', data })
}

// AI 生成 / 润色课程简介（mode: 'generate' | 'polish'）
export function generateCourseIntro(data) {
  return request({ url: '/course/ai-intro', method: 'post', data, timeout: 120000 })
}

// 课程学生列表
export function getCourseStudents(id) {
  return request({ url: `/course/${id}/students`, method: 'get' })
}

// 按学号添加学生到课程
export function addCourseStudent(id, data) {
  return request({ url: `/course/${id}/students`, method: 'post', data })
}

// 批量踢出课程
export function removeCourseStudents(id, studentIds) {
  return request({ url: `/course/${id}/students`, method: 'delete', data: { student_ids: studentIds } })
}
