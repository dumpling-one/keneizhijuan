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

// 保存要点核对结果（教师逐条改分）
export function saveReviewPoints(recordId, points) {
  return request({ url: `/review/record/${recordId}/points`, method: 'put', data: { points } })
}

// 核验成绩：成绩生效，计入统计与徽章、考试资格
export function confirmReview(recordId) {
  return request({ url: `/review/record/${recordId}/confirm`, method: 'post' })
}

// 批量核验成绩：一次让多份答卷生效
export function confirmReviewBatch(recordIds) {
  return request({ url: '/review/records/confirm-batch', method: 'post', data: { record_ids: recordIds } })
}

// 让 AI 重新生成要点批阅结果
export function regenerateReviewPoints(recordId) {
  return request({ url: `/review/record/${recordId}/ai-review`, method: 'post' })
}

// 查看该答卷下的学生 AI 考官复盘记录
export function getReviewerSessions(recordId) {
  return request({ url: `/review/record/${recordId}/reviewer-sessions`, method: 'get' })
}
