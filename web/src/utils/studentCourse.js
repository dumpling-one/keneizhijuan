import { ref } from 'vue'
import { getCourseList } from '@/api/course'

const STORAGE_KEY = 'student_current_course_id'

export const studentCourses = ref([])
export const studentCourseId = ref(null)
export const loadingStudentCourses = ref(false)

export const currentStudentCourse = () => {
  return studentCourses.value.find(c => c.id === studentCourseId.value) || null
}

export function setStudentCourse(id) {
  const course = studentCourses.value.find(c => c.id === id)
  if (!course) return
  studentCourseId.value = id
  localStorage.setItem(STORAGE_KEY, String(id))
}

export async function loadStudentCourses() {
  loadingStudentCourses.value = true
  try {
    const list = await getCourseList()
    studentCourses.value = Array.isArray(list) ? list : []
    const saved = Number(localStorage.getItem(STORAGE_KEY))
    const valid = studentCourses.value.some(c => c.id === saved)
      ? saved
      : (studentCourses.value[0]?.id || null)
    studentCourseId.value = valid
    if (valid) localStorage.setItem(STORAGE_KEY, String(valid))
    return studentCourses.value
  } finally {
    loadingStudentCourses.value = false
  }
}
