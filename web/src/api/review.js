import request from '@/utils/request'

// 课程大类 → 课程小类（含授课教师）树
export function getCourseTree() {
  return request({ url: '/review/course-tree', method: 'get' })
}

// 指定课程下的班级列表
export function getReviewClasses(courseId) {
  return request({ url: '/review/classes', method: 'get', params: { course_id: courseId } })
}

// 指定课程（可叠加班级）下的学生列表
export function getReviewStudents(courseId, className) {
  return request({ url: '/review/students', method: 'get', params: { course_id: courseId, class_name: className } })
}

// 学生作答记录列表
export function getReviewRecords(params) {
  return request({ url: '/review/records', method: 'get', params })
}

// 单次作答详情
export function getReviewRecordDetail(recordId) {
  return request({ url: `/review/record/${recordId}`, method: 'get' })
}

// 打回重做
export function redoRecord(recordId) {
  return request({ url: `/review/redo/${recordId}`, method: 'post' })
}

// 人工修正单题得分（同步总分、资格与徽章）
export function adjustQuestionScore(recordId, data) {
  return request({ url: `/review/record/${recordId}/question-score`, method: 'put', data })
}

// 彻底删除试卷（仅 daily_practice / practice）
export function deleteReviewPaper(paperId) {
  return request({ url: `/review/paper/${paperId}`, method: 'delete' })
}
