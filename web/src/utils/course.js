/**
 * 统一的课程显示名称：大类 / 小类 - 授课教师（班级）
 */
export function courseLabel(course, withCategory = false) {
  if (!course) return ''
  const name = course.course_name || ''
  const teacher = course.teacher_name ? ` - ${course.teacher_name}` : ''
  const cls = course.class_name ? `（${course.class_name}）` : ''
  const prefix = withCategory && course.category_name ? `${course.category_name} / ` : ''
  return `${prefix}${name}${teacher}${cls}`
}
