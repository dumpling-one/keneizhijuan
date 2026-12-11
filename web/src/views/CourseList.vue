<template>
  <div class="course-list">
    <PageHeader
      title="课程管理"
      desc="按课程大类与学期维护课程，绑定授课教师与班级"
    />

    <!-- 工具栏 -->
    <el-card shadow="never" class="toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <el-input
            v-model="keyword"
            placeholder="搜索课程名称"
            style="width: 260px"
            clearable
            :prefix-icon="Search"
            @keyup.enter="loadList"
          />
          <el-select v-model="semesterFilter" placeholder="全部学期" clearable style="width: 180px" @change="loadList">
            <el-option v-for="s in semesters" :key="s" :label="s" :value="s" />
          </el-select>
        </div>
        <div class="toolbar-right">
          <el-button :icon="Key" @click="showJoinDialog = true">加入课程</el-button>
          <el-button type="primary" :icon="Plus" @click="openCreateDialog">新建课程</el-button>
        </div>
      </div>
    </el-card>

    <!-- 课程网格 -->
    <div v-loading="loading && list.length > 0">
      <el-row v-if="loading && !list.length" :gutter="16" class="course-skeleton">
        <el-col v-for="i in 3" :key="i" :xs="24" :sm="12" :lg="8" class="course-col">
          <el-card shadow="never" class="course-card">
            <el-skeleton :rows="4" animated />
          </el-card>
        </el-col>
      </el-row>

      <el-row v-else :gutter="16">
        <el-col
          v-for="course in filteredList"
          :key="course.id"
          :xs="24" :sm="12" :lg="8"
          class="course-col"
        >
          <el-card shadow="never" class="course-card">
            <template #header>
              <div class="course-header">
                <div class="course-name" :title="course.course_name">{{ course.course_name }}</div>
                <el-tag size="small" type="info" effect="plain">{{ course.category_name || '未分类' }}</el-tag>
              </div>
            </template>

            <div class="course-info">
              <div class="info-row">
                <el-icon><User /></el-icon>
                <span>{{ course.teacher_name || '未设置教师' }}</span>
              </div>
              <div class="info-row">
                <el-icon><UserFilled /></el-icon>
                <span>{{ course.class_name || '未设置班级' }} · {{ course.student_count ?? 0 }} 名学生</span>
              </div>
              <div class="info-row">
                <el-icon><Key /></el-icon>
                <span>课程码：{{ course.course_code || '—' }}</span>
              </div>
              <div class="intro-text" v-if="course.course_intro">{{ course.course_intro }}</div>
            </div>

            <div class="course-actions">
              <el-button size="small" type="primary" plain :icon="UserFilled" @click="openStudentDialog(course)">
                学生管理
              </el-button>
              <el-button size="small" plain @click="$router.push('/class-overview')">
                班级学情
              </el-button>
              <el-button size="small" plain @click="$router.push('/papers')">
                试卷管理
              </el-button>
              <el-button size="small" type="warning" plain @click="openEditDialog(course)">
                编辑
              </el-button>
            </div>
          </el-card>
        </el-col>
      </el-row>

      <EmptyState
        v-if="!loading && !filteredList.length"
        icon="Collection"
        title="暂无课程"
        desc="创建第一门课程，或调整上方搜索与学期筛选条件"
      />
    </div>

    <!-- 新建/编辑课程 -->
    <!-- 新建/编辑课程 -->
    <el-dialog
      v-model="showCreateDialog"
      :title="editing ? '编辑课程' : '新建课程'"
      width="760px"
      class="course-dialog"
      :close-on-click-modal="false"
    >
      <div class="dialog-subtitle">
        <el-icon><Reading /></el-icon>
        <span>{{ editing ? '修改课程信息，课程简介也可以交给 AI 快速优化' : '完善课程信息，AI 可根据课程名称一键生成专业简介' }}</span>
      </div>

      <el-form :model="form" :rules="formRules" ref="formRef" label-position="top" class="course-form">
        <el-row :gutter="18">
          <el-col :span="12">
            <el-form-item label="课程大类" prop="category_name">
              <el-select
                v-model="form.category_name"
                placeholder="如 Java / Python / C语言"
                filterable
                allow-create
                default-first-option
                style="width: 100%"
              >
                <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="小类名称" prop="course_name">
              <el-input
                v-model="form.course_name"
                placeholder="请输入课程名称（10 个字符以内）"
                maxlength="10"
                show-word-limit
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="18">
          <el-col :span="12">
            <el-form-item label="班级" prop="class_name">
              <el-input v-model="form.class_name" placeholder="如 Java1班 / 2024级1班" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="学期" prop="semester">
              <el-input v-model="form.semester" placeholder="如 2025-2026-1" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item v-if="isLeader" label="授课教师" prop="teacher_id">
          <el-select v-model="form.teacher_id" placeholder="请选择授课教师" style="width: 100%" filterable>
            <el-option
              v-for="t in teachers"
              :key="t.id"
              :label="`${t.name}（${t.account}）`"
              :value="t.id"
            />
          </el-select>
          <div v-if="!teachers.length" class="form-tip">
            暂无教师账号，请先在「用户管理」中导入教师
          </div>
        </el-form-item>

        <el-form-item label="课程简介" class="intro-item">
          <div class="intro-editor">
            <el-input
              v-model="form.course_intro"
              type="textarea"
              :rows="6"
              maxlength="600"
              show-word-limit
              resize="vertical"
              placeholder="可自由填写；也可以点击下方 AI 按钮，根据课程名称自动生成，或把你写的一句话润色成完整简介"
            />
            <div class="ai-bar">
              <div class="ai-actions">
                <el-button
                  type="primary"
                  round
                  :loading="aiIntroLoading === 'generate'"
                  :disabled="!!aiIntroLoading"
                  @click="handleAiIntro('generate')"
                >
                  <el-icon class="btn-icon"><MagicStick /></el-icon>AI 生成简介
                </el-button>
                <el-button
                  type="warning"
                  plain
                  round
                  :loading="aiIntroLoading === 'polish'"
                  :disabled="!!aiIntroLoading"
                  @click="handleAiIntro('polish')"
                >
                  <el-icon class="btn-icon"><EditPen /></el-icon>AI 润色
                </el-button>
                <el-button
                  text
                  :disabled="!form.course_intro || !!aiIntroLoading"
                  @click="form.course_intro = ''"
                >
                  清空
                </el-button>
                <span v-if="aiIntroLoading" class="ai-status">
                  <el-icon class="is-loading"><Loading /></el-icon>
                  AI {{ aiIntroLoading === 'polish' ? '正在润色' : '正在生成' }}，请稍候…
                </span>
              </div>
              <div class="ai-hint">
                AI 生成：根据课程名称自动撰写专业简介；AI 润色：先在框内写一句话，AI 会结合课程名称润色成完整简介
              </div>
            </div>
          </div>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button
          v-if="editing"
          type="danger"
          plain
          style="margin-right: auto"
          :loading="deleting"
          @click="handleDeleteCourse"
        >
          删除此课程
        </el-button>
        <el-button @click="showCreateDialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">确认</el-button>
      </template>
    </el-dialog>

    <!-- 加入课程 -->
    <el-dialog v-model="showJoinDialog" title="加入课程" width="400px">
      <el-form label-width="90px">
        <el-form-item label="课程码">
          <el-input v-model="joinCode" placeholder="请输入课程码" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showJoinDialog = false">取消</el-button>
        <el-button type="success" :loading="joining" @click="handleJoin">加入</el-button>
      </template>
    </el-dialog>

    <!-- 学生管理 -->
    <el-dialog
      v-model="showStudentDialog"
      width="760px"
      class="student-dialog"
      :show-close="false"
      destroy-on-close
      @closed="handleStudentDialogClosed"
    >
      <template #header>
        <div class="stu-head">
          <div class="stu-head-left">
            <div class="stu-head-icon"><el-icon><UserFilled /></el-icon></div>
            <div>
              <div class="stu-head-title">学生管理</div>
              <div class="stu-head-sub">{{ studentCourse?.course_name }} · {{ studentList.length }} 名学生</div>
            </div>
          </div>
          <button type="button" class="stu-close" @click="showStudentDialog = false">
            <el-icon><Close /></el-icon>
          </button>
        </div>
      </template>

      <div class="stu-toolbar">
        <div class="stu-tools-left">
          <el-select
            v-model="classFilter"
            placeholder="全部班级"
            clearable
            style="width: 180px"
            @change="handleClassFilterChange"
          >
            <el-option v-for="c in classOptions" :key="c" :label="c" :value="c" />
          </el-select>
          <span v-if="selectedIds.length" class="stu-selected">已选 {{ selectedIds.length }} 人</span>
        </div>
        <div class="stu-tools-right">
          <el-button type="primary" plain :icon="Plus" @click="openAddStudent">添加学生</el-button>
          <el-button
            type="danger"
            :icon="Remove"
            :disabled="!selectedIds.length"
            :loading="removing"
            @click="handleRemoveStudents"
          >踢出课程</el-button>
        </div>
      </div>

      <div class="stu-table-wrap" v-loading="studentsLoading">
        <el-table
          ref="studentTableRef"
          :data="filteredStudents"
          row-key="id"
          max-height="360"
          @selection-change="handleStudentSelection"
        >
          <el-table-column type="selection" width="48" />
          <el-table-column label="学生" min-width="190">
            <template #default="{ row }">
              <div class="stu-cell">
                <div class="stu-avatar">{{ (row.name || '?').charAt(0) }}</div>
                <div class="stu-info">
                  <div class="stu-name">{{ row.name }}</div>
                  <div class="stu-account">{{ row.account }}</div>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="班级" min-width="140">
            <template #default="{ row }">
              <el-tag size="small" effect="plain" :type="row.class_name ? '' : 'info'">
                {{ row.class_name || '未分班' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="加入时间" width="130">
            <template #default="{ row }">
              <span class="stu-time">{{ formatJoinTime(row.join_time) }}</span>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="该课程暂无学生" :image-size="76" />
          </template>
        </el-table>
      </div>

      <div class="stu-foot">
        <span>共 {{ filteredStudents.length }} 人{{ classFilter ? ` · ${classFilter}` : '' }}</span>
        <span>支持按班级筛选，勾选后可批量踢出</span>
      </div>
    </el-dialog>

    <!-- 添加学生 -->
    <el-dialog
      v-model="showAddStudent"
      title="添加学生"
      width="440px"
      append-to-body
      class="add-student-dialog"
      :close-on-click-modal="false"
      @closed="addAccount = ''"
    >
      <div class="add-stu-tip">
        <div class="add-stu-tip-title">直接加入课程</div>
        <div class="add-stu-tip-text">
          输入学生的学号（登录账号），确认后该学生将直接加入本课程，无需学生手动操作。
        </div>
      </div>
      <el-input
        v-model="addAccount"
        size="large"
        placeholder="请输入学生学号 / 账号"
        clearable
        @keyup.enter="handleAddStudent"
      >
        <template #prefix><el-icon><User /></el-icon></template>
      </el-input>
      <template #footer>
        <el-button @click="showAddStudent = false">取消</el-button>
        <el-button type="primary" :loading="adding" @click="handleAddStudent">确定添加</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search, Plus, Key, User, UserFilled, MagicStick, EditPen, Reading, Loading, Close, Remove } from '@element-plus/icons-vue'
import {
  getCourseList, createCourse, updateCourse, deleteCourse, joinCourse, generateCourseIntro,
  getCourseStudents, addCourseStudent, removeCourseStudents
} from '@/api/course'
import { getUserList } from '@/api/user'
import { useUserStore } from '@/stores/user'
import PageHeader from '@/components/PageHeader.vue'
import EmptyState from '@/components/EmptyState.vue'

const userStore = useUserStore()
const isLeader = computed(() => userStore.user?.role === 'leader')
const teachers = ref([])

const keyword = ref('')
const semesterFilter = ref('')
const list = ref([])
const loading = ref(false)

const showCreateDialog = ref(false)
const editing = ref(null)
const saving = ref(false)
const deleting = ref(false)
const formRef = ref(null)
const aiIntroLoading = ref('')
const form = reactive({ category_name: '', course_name: '', class_name: '', semester: '', course_intro: '', teacher_id: null })
const formRules = computed(() => ({
  category_name: [{ required: true, message: '请选择或输入课程大类', trigger: 'change' }],
  course_name: [
    { required: true, message: '请输入课程名称', trigger: 'blur' },
    {
      validator: (rule, value, callback) => {
        if (value && [...value].length > 10) {
          callback(new Error('课程名称不能超过 10 个字符'))
        } else {
          callback()
        }
      },
      trigger: ['blur', 'change']
    }
  ],
  semester: [{ required: true, message: '请输入学期', trigger: 'blur' }],
  ...(isLeader.value
    ? { teacher_id: [{ required: true, message: '请选择授课教师', trigger: 'change' }] }
    : {})
}))

const showJoinDialog = ref(false)
const joinCode = ref('')
const joining = ref(false)

// ===== 学生管理 =====
const showStudentDialog = ref(false)
const studentCourse = ref(null)
const studentList = ref([])
const studentsLoading = ref(false)
const selectedIds = ref([])
const classFilter = ref('')
const removing = ref(false)
const studentTableRef = ref(null)

const showAddStudent = ref(false)
const addAccount = ref('')
const adding = ref(false)

const semesters = computed(() => {
  const set = new Set(list.value.map(c => c.semester).filter(Boolean))
  return Array.from(set)
})

const categories = computed(() => {
  const set = new Set(list.value.map(c => c.category_name).filter(Boolean))
  return Array.from(set)
})

const filteredList = computed(() => {
  let arr = list.value
  if (keyword.value) {
    const k = keyword.value.trim().toLowerCase()
    arr = arr.filter(c =>
      String(c.course_name || '').toLowerCase().includes(k) ||
      String(c.category_name || '').toLowerCase().includes(k) ||
      String(c.teacher_name || '').toLowerCase().includes(k)
    )
  }
  if (semesterFilter.value) {
    arr = arr.filter(c => c.semester === semesterFilter.value)
  }
  return arr
})

const classOptions = computed(() => {
  const set = new Set()
  studentList.value.forEach(s => {
    set.add(String(s.class_name || '').trim() || '未分班')
  })
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'))
})

const filteredStudents = computed(() => {
  if (!classFilter.value) return studentList.value
  return studentList.value.filter(s => (String(s.class_name || '').trim() || '未分班') === classFilter.value)
})

async function loadList() {
  loading.value = true
  try {
    const res = await getCourseList()
    list.value = Array.isArray(res) ? res : (res?.list || [])
  } finally {
    loading.value = false
  }
}

async function loadTeachers() {
  if (!isLeader.value) return
  const res = await getUserList({ role: 'teacher' }).catch(() => [])
  teachers.value = Array.isArray(res) ? res : (res?.list || [])
}

function openCreateDialog() {
  editing.value = null
  form.category_name = ''
  form.course_name = ''
  form.class_name = ''
  form.semester = ''
  form.course_intro = ''
  form.teacher_id = null
  showCreateDialog.value = true
  formRef.value?.clearValidate()
}

function openEditDialog(course) {
  editing.value = course
  form.category_name = course.category_name || '未分类'
  form.course_name = course.course_name
  form.class_name = course.class_name || ''
  form.semester = course.semester
  form.course_intro = course.course_intro || ''
  form.teacher_id = course.teacher_id
  showCreateDialog.value = true
  formRef.value?.clearValidate()
}

// AI 生成 / 润色课程简介
async function handleAiIntro(mode) {
  const name = String(form.course_name || '').trim()
  if (!name) {
    ElMessage.warning('请先填写课程名称')
    return
  }
  if (mode === 'polish' && !String(form.course_intro || '').trim()) {
    ElMessage.warning('请先在课程简介里写一句话，AI 会据此润色成完整简介')
    return
  }
  aiIntroLoading.value = mode
  try {
    const res = await generateCourseIntro({
      course_name: name,
      category_name: form.category_name,
      draft: form.course_intro,
      mode
    })
    if (res?.intro) {
      form.course_intro = res.intro
      ElMessage.success(mode === 'polish' ? 'AI 润色完成' : 'AI 简介已生成')
    }
  } catch (_) {
    // 错误提示已由 request 拦截器统一处理
  } finally {
    aiIntroLoading.value = ''
  }
}

async function handleSave() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    if (editing.value) {
      await updateCourse(editing.value.id, { ...form })
      ElMessage.success('修改成功')
    } else {
      await createCourse({ ...form })
      ElMessage.success('创建成功')
    }
    showCreateDialog.value = false
    loadList()
  } finally {
    saving.value = false
  }
}

async function handleDeleteCourse() {
  if (!editing.value) return
  const course = editing.value
  const ok = await ElMessageBox.confirm(
    `确定删除课程「${course.course_name}」吗？该课程下的资源、试卷、试题、学生成绩、答疑等全部数据都会一并删除，且无法恢复。`,
    '删除课程',
    { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }
  ).catch(() => false)
  if (!ok) return
  deleting.value = true
  try {
    await deleteCourse(course.id)
    ElMessage.success('课程及全部关联数据已删除')
    showCreateDialog.value = false
    editing.value = null
    loadList()
  } finally {
    deleting.value = false
  }
}

async function handleJoin() {
  if (!joinCode.value) {
    ElMessage.warning('请输入课程码')
    return
  }
  joining.value = true
  try {
    await joinCourse({ course_code: joinCode.value })
    ElMessage.success('加入成功')
    showJoinDialog.value = false
    joinCode.value = ''
    loadList()
  } finally {
    joining.value = false
  }
}

// ===== 学生管理 =====
async function openStudentDialog(course) {
  studentCourse.value = course
  studentList.value = []
  selectedIds.value = []
  classFilter.value = ''
  showStudentDialog.value = true
  await loadCourseStudents()
}

async function loadCourseStudents() {
  if (!studentCourse.value) return
  studentsLoading.value = true
  try {
    const res = await getCourseStudents(studentCourse.value.id)
    studentList.value = Array.isArray(res) ? res : []
  } catch {
    studentList.value = []
  } finally {
    studentsLoading.value = false
  }
}

function handleStudentSelection(rows) {
  selectedIds.value = rows.map(r => r.id)
}

function handleClassFilterChange() {
  studentTableRef.value?.clearSelection()
  selectedIds.value = []
}

function handleStudentDialogClosed() {
  studentCourse.value = null
  studentList.value = []
  selectedIds.value = []
  classFilter.value = ''
}

function openAddStudent() {
  addAccount.value = ''
  showAddStudent.value = true
}

async function handleAddStudent() {
  const account = addAccount.value.trim()
  if (!account) {
    ElMessage.warning('请输入学生学号')
    return
  }
  if (!studentCourse.value) return
  adding.value = true
  try {
    const res = await addCourseStudent(studentCourse.value.id, { account })
    ElMessage.success(`已添加 ${res?.name || '学生'}，该学生现在可访问本课程`)
    showAddStudent.value = false
    addAccount.value = ''
    await loadCourseStudents()
    loadList()
  } finally {
    adding.value = false
  }
}

async function handleRemoveStudents() {
  if (!selectedIds.value.length || !studentCourse.value) return
  const count = selectedIds.value.length
  const ok = await ElMessageBox.confirm(
    `确定将选中的 ${count} 名学生踢出「${studentCourse.value.course_name}」吗？踢出后学生将无法继续访问该课程。`,
    '踢出课程',
    { type: 'warning', confirmButtonText: '确认踢出', cancelButtonText: '取消' }
  ).catch(() => false)
  if (!ok) return

  removing.value = true
  try {
    const res = await removeCourseStudents(studentCourse.value.id, selectedIds.value)
    ElMessage.success(`已踢出 ${res?.removed ?? count} 名学生`)
    selectedIds.value = []
    await loadCourseStudents()
    loadList()
  } finally {
    removing.value = false
  }
}

function formatJoinTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

onMounted(() => {
  loadList()
  loadTeachers()
})
</script>

<style scoped>
.toolbar-card {
  border-radius: 12px;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-xs);
  margin-bottom: 16px;
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.toolbar-left, .toolbar-right {
  display: flex;
  gap: 8px;
}

.course-col {
  display: flex;
}

.course-card {
  width: 100%;
  height: 100%;
  min-height: 236px;
  margin-bottom: 16px;
  border-radius: 12px;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-xs);
  display: flex;
  flex-direction: column;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.course-card :deep(.el-card__header) {
  padding: 14px 16px;
  background: #fff;
  border-bottom: 1px solid var(--line-soft);
}

.course-card :deep(.el-card__body) {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 16px;
}

.course-info {
  flex: 1;
}

.course-card:hover {
  transform: translateY(-2px);
  border-color: #cbd7e6;
  box-shadow: var(--shadow-sm);
}

.course-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.course-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink-900);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

.course-info {
  font-size: 12.5px;
  color: #5b6b7f;
}

.info-row {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 6px;
}

.info-row .el-icon {
  color: var(--ink-400);
  flex-shrink: 0;
}

.intro-text {
  margin-top: 8px;
  font-size: 12px;
  color: var(--ink-500);
  line-height: 1.6;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.course-actions {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--line-soft);
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.form-tip {
  font-size: 12px;
  color: #e6a23c;
  line-height: 1.6;
  margin-top: 4px;
}

.dialog-subtitle {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  margin-bottom: 18px;
  border-radius: 10px;
  background: linear-gradient(90deg, #eef6ff, #f8fcff);
  color: #4a6d95;
  font-size: 13px;
  line-height: 1.5;
}

.dialog-subtitle .el-icon {
  color: #1d5ba0;
  font-size: 16px;
  flex-shrink: 0;
}

.course-form :deep(.el-form-item) {
  margin-bottom: 16px;
}

.course-form :deep(.el-form-item__label) {
  font-weight: 500;
  color: #42566e;
  padding-bottom: 6px;
}

.intro-item :deep(.el-form-item__content) {
  display: block;
}

.intro-editor {
  width: 100%;
  padding: 14px;
  border-radius: 14px;
  background: #f8fbff;
  border: 1px solid #e3eefb;
}

.ai-bar {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ai-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.ai-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: #1d5ba0;
}

.ai-hint {
  font-size: 12px;
  color: #8aa4c0;
  line-height: 1.6;
}

.btn-icon {
  margin-right: 4px;
}
</style>

<style>
/* 弹窗被 teleport 到 body，需使用全局样式定制外观 */
.course-dialog {
  border-radius: 18px;
  overflow: hidden;
  max-width: 92vw;
}

.course-dialog .el-dialog__header {
  padding: 20px 24px 14px;
  margin-right: 0;
  border-bottom: 1px solid #eef4fc;
}

.course-dialog .el-dialog__title {
  font-size: 17px;
  font-weight: 600;
  color: #1c3d63;
  letter-spacing: 1px;
}

.course-dialog .el-dialog__body {
  padding: 18px 24px 6px;
}

.course-dialog .el-dialog__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding: 14px 24px 20px;
  border-top: 1px solid #f1f6fd;
}

/* ===== 学生管理弹窗 ===== */
.student-dialog {
  border-radius: 20px;
  overflow: hidden;
  max-width: 94vw;
}

.student-dialog .el-dialog__header {
  padding: 0;
  margin: 0;
}

.student-dialog .el-dialog__body {
  padding: 0;
}

.stu-head {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 21px 24px;
  overflow: hidden;
  background:
    radial-gradient(90% 120% at 100% 0%, rgba(125, 211, 252, 0.2), transparent 60%),
    linear-gradient(135deg, #0e2b4f, #174a86 58%, #1f5ea6);
}

.stu-head::after {
  content: '';
  position: absolute;
  right: -46px;
  top: -70px;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(125, 211, 252, 0.22), transparent 70%);
  pointer-events: none;
}

.stu-head-left {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 13px;
}

.stu-head-icon {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 19px;
  color: #dbeafe;
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.16);
}

.stu-head-title {
  font-size: 17px;
  font-weight: 600;
  color: #fff;
  letter-spacing: 0.4px;
}

.stu-head-sub {
  margin-top: 3px;
  font-size: 11.5px;
  color: rgba(219, 234, 254, 0.66);
}

.stu-close {
  position: relative;
  z-index: 1;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.72);
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease;
}

.stu-close:hover {
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
}

.stu-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 15px 22px;
  background: #fbfdff;
  border-bottom: 1px solid #eef3f9;
}

.stu-tools-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.stu-selected {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  color: #1d5ba0;
  background: #eef6ff;
  border: 1px solid #dcebfa;
}

.stu-tools-right {
  display: flex;
  gap: 8px;
}

.student-dialog .stu-tools-right .el-button--danger.is-disabled {
  background: #fdf3f3 !important;
  border-color: #f7dada !important;
  color: #e3a3a3 !important;
}

.stu-table-wrap {
  min-height: 120px;
  padding: 4px 16px 0;
}

.student-dialog .el-table {
  --el-table-border-color: #f1f5fa;
}

.student-dialog .el-table th.el-table__cell {
  background: #f7faff !important;
  color: #7089a1;
  font-size: 12px;
  font-weight: 600;
}

.student-dialog .el-table td.el-table__cell {
  padding: 11px 0;
}

.stu-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.stu-avatar {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #174a86, #3b82c4);
  box-shadow: 0 2px 6px rgba(23, 74, 134, 0.18);
}

.stu-name {
  font-size: 13px;
  font-weight: 600;
  color: #22384e;
}

.stu-account {
  margin-top: 2px;
  font-size: 10.5px;
  color: #9aabbb;
  font-family: Consolas, Monaco, monospace;
}

.stu-time {
  font-size: 11.5px;
  color: #8ba0b4;
}

.stu-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 24px 16px;
  font-size: 11px;
  color: #9aabbb;
}

/* ===== 添加学生弹窗 ===== */
.add-student-dialog {
  border-radius: 18px;
  overflow: hidden;
}

.add-student-dialog .el-dialog__body {
  padding: 16px 22px 4px;
}

.add-stu-tip {
  margin-bottom: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid #dfeefe;
  background: linear-gradient(135deg, #eef6ff, #f9fcff);
}

.add-stu-tip-title {
  font-size: 13px;
  font-weight: 600;
  color: #1f4e7f;
}

.add-stu-tip-text {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.6;
  color: #7892aa;
}

@media (max-width: 820px) {
  .stu-toolbar {
    align-items: flex-start;
  }

  .stu-tools-right {
    width: 100%;
    justify-content: flex-end;
  }

  .stu-foot {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }
}
</style>
