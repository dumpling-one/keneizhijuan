import request from '@/utils/request'

// 创建试卷
export function createPaper(data) {
  return request({ url: '/paper/create', method: 'post', data })
}

// 手动创建试卷（可上传试卷文件）
export function uploadManualPaper(formData) {
  return request({
    url: '/paper/upload-manual',
    method: 'post',
    data: formData,
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

// 新增题目
export function addQuestion(paperId, data) {
  return request({ url: `/paper/${paperId}/questions`, method: 'post', data })
}

// 修改题目
export function updateQuestion(paperId, questionId, data) {
  return request({ url: `/paper/${paperId}/questions/${questionId}`, method: 'put', data })
}

// 删除题目
export function deleteQuestion(paperId, questionId) {
  return request({ url: `/paper/${paperId}/questions/${questionId}`, method: 'delete' })
}

// 试卷列表
export function getPaperList(params) {
  return request({ url: '/paper/list', method: 'get', params })
}

// 试卷详情
export function getPaperDetail(id) {
  return request({ url: `/paper/${id}`, method: 'get' })
}

// 生成考前练习（依据课程资料；无资料时依据课程简介，不计入考试成绩）
export function generateDailyPractice(data) {
  return request({ url: '/paper/daily-practice', method: 'post', data })
}

// 发布试卷
export function publishPaper(id, data) {
  return request({ url: `/paper/${id}/publish`, method: 'put', data })
}

// 修改考试时间（开始时间 / 截止时间 / 作答时长），不改变发布状态
export function updatePaperSchedule(id, data) {
  return request({ url: `/paper/${id}/schedule`, method: 'put', data })
}

// 撤回试卷
export function unpublishPaper(id) {
  return request({ url: `/paper/${id}/unpublish`, method: 'put' })
}

// 删除试卷
export function deletePaper(id) {
  return request({ url: `/paper/${id}`, method: 'delete' })
}

// AI 一键生成：按范围 + 各题型数量/分值编题（返回题目预览，不落库）
export function generateCustomPaper(data) {
  return request({ url: '/paper/generate-custom', method: 'post', data })
}

// 手动创建：上传试卷文件 → AI 自动整理提取题目（返回题目预览，不落库）
export function uploadAndParsePaper(formData) {
  return request({
    url: '/paper/upload-parse',
    method: 'post',
    data: formData,
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

// 预览/修改确认后批量保存题目
export function bulkSaveQuestions(paperId, questions) {
  return request({ url: `/paper/${paperId}/questions/bulk`, method: 'post', data: { questions } })
}
