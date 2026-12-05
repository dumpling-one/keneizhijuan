/**
 * 统一生成文件访问地址
 *
 * 数据库里 file_path / avatar 存的是对象存储的 key（如 resources/1234_ab.pdf），
 * 也可能是历史遗留的 "/uploads/xxx"。两种情况都交给这里处理：
 *   - 配了 VITE_SUPABASE_URL 时走对象存储公开地址；
 *   - 没配时回退到后端 /uploads 静态目录（本地开发）。
 */
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
const BUCKET = import.meta.env.VITE_SUPABASE_BUCKET || 'uploads'

export function fileUrl(pathOrUrl) {
  if (!pathOrUrl) return ''
  const raw = String(pathOrUrl)
  if (/^https?:\/\//i.test(raw)) return raw

  let key = raw.replace(/\\/g, '/')
  if (key.startsWith('/uploads/')) key = key.slice('/uploads/'.length)
  else if (key.startsWith('uploads/')) key = key.slice('uploads/'.length)
  key = key.replace(/^\/+/, '')

  if (!SUPABASE_URL) return `/uploads/${key}`
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${key}`
}
