/**
 * 统一时间展示：兼容后端返回的 Date / ISO 字符串 / MySQL DATETIME，
 * 统一格式化为 YYYY-MM-DD HH:mm，避免直接渲染出现 2026-12-04T06:05:07.000Z 之类乱码。
 */
export function formatDateTime(value, empty = '—') {
  if (!value) return empty
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return typeof value === 'string' ? value : empty
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
