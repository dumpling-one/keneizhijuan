// 考试作答草稿：仅保存在学生本机（localStorage），用于中途退出/关闭后恢复作答
// 键名：exam_draft_<userId>_<paperId>
// 注意：草稿不影响"锁定"逻辑——未彻底提交试卷前，学生仍不能使用站内其他功能。

const PREFIX = 'exam_draft_'

function draftKey(userId, paperId) {
  return `${PREFIX}${userId}_${paperId}`
}

export function saveDraft(userId, paperId, data) {
  if (!userId || !paperId) return
  try {
    localStorage.setItem(draftKey(userId, paperId), JSON.stringify({ ...data, savedAt: Date.now() }))
  } catch (_) {
    /* localStorage 可能已满或被禁用，忽略 */
  }
}

export function loadDraft(userId, paperId) {
  if (!userId || !paperId) return null
  try {
    const raw = localStorage.getItem(draftKey(userId, paperId))
    return raw ? JSON.parse(raw) : null
  } catch (_) {
    return null
  }
}

export function clearDraft(userId, paperId) {
  if (!userId || !paperId) return
  try {
    localStorage.removeItem(draftKey(userId, paperId))
  } catch (_) {}
}

// 扫描当前学生的所有未完成草稿
export function allDrafts(userId) {
  if (!userId) return []
  const out = []
  const prefix = `${PREFIX}${userId}_`
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k && k.startsWith(prefix)) {
      try {
        const data = JSON.parse(localStorage.getItem(k) || 'null')
        if (data) out.push({ paperId: Number(k.slice(prefix.length)), ...data })
      } catch (_) {}
    }
  }
  return out
}

export function hasAnyDraft(userId) {
  return allDrafts(userId).length > 0
}
