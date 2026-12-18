<template>
  <div class="paper-manage">
    <PageHeader
      title="试卷管理"
      desc="按课程与学期组织试卷，支持手动上传整理与 AI 一键生成"
    />
    <el-card shadow="never" class="main-card">
      <!-- 顶部筛选 -->
      <div class="filter-bar">
        <span class="filter-label">课程大类：</span>
        <el-select v-model="bigCategory" placeholder="请选择大类" style="width: 150px" @change="handleBigCategoryChange">
          <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
        </el-select>
        <span class="filter-label" style="margin-left: 8px">课程小类：</span>
        <el-select v-model="courseId" placeholder="请选择课程" style="width: 300px" @change="loadList">
          <el-option v-for="c in semesterCourses" :key="c.id" :label="courseLabel(c)" :value="c.id">
            <span>{{ c.course_name }}</span>
            <span class="option-extra">{{ c.teacher_name || '未分配教师' }} · {{ c.student_count || 0 }}人</span>
          </el-option>
        </el-select>
        <span class="filter-label" style="margin-left: 8px">学期：</span>
        <el-select v-model="semester" placeholder="全部学期" style="width: 160px" @change="handleSemesterChange">
          <el-option label="全部学期" value="" />
          <el-option v-for="s in semesters" :key="s" :label="s" :value="s" />
        </el-select>
        <el-button class="create-btn" type="primary" :icon="Plus" @click="openCreateDialog">新建试卷</el-button>
      </div>

      <!-- Tab 试卷类型 -->
      <el-tabs v-model="activeType" @tab-change="loadList">
        <el-tab-pane label="摸底模拟卷" name="pre_test">
          <PaperTable :papers="list" :loading="loading" @reload="loadList" @edit-questions="openQuestionEditor" />
        </el-tab-pane>
        <el-tab-pane label="AI 定向补练卷" name="practice">
          <PaperTable :papers="list" :loading="loading" @reload="loadList" @edit-questions="openQuestionEditor" />
        </el-tab-pane>
        <el-tab-pane label="终结性考试卷" name="final_test">
          <PaperTable :papers="list" :loading="loading" @reload="loadList" @edit-questions="openQuestionEditor" />
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <!-- 新建试卷向导 -->
    <CreatePaperFlow
      v-model="showCreateDialog"
      :courses="semesterCourses"
      :active-type="activeType"
      @created="handleCreated"
    />

    <QuestionEditor
      v-model="editorVisible"
      :paper-id="editorPaperId"
      @reload="loadList"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { getCourseList } from '@/api/course'
import { getPaperList } from '@/api/paper'
import PaperTable from './_partials/PaperTable.vue'
import QuestionEditor from './_partials/QuestionEditor.vue'
import CreatePaperFlow from './_partials/CreatePaperFlow.vue'
import { courseLabel } from '@/utils/course'
import PageHeader from '@/components/PageHeader.vue'

const courses = ref([])
const bigCategory = ref('')
const courseId = ref(null)
const semester = ref('')

const categories = computed(() => {
  const set = new Set(courses.value.map(c => c.category_name || '未分类'))
  return Array.from(set)
})

const categoryCourses = computed(() =>
  courses.value.filter(c => (c.category_name || '未分类') === bigCategory.value)
)

const semesters = computed(() => {
  const set = new Set(categoryCourses.value.map(c => c.semester).filter(Boolean))
  return Array.from(set)
})

// 选择学期后仅展示该学期下的课程
const semesterCourses = computed(() =>
  categoryCourses.value.filter(c => !semester.value || c.semester === semester.value)
)
const activeType = ref('pre_test')
const list = ref([])
const loading = ref(false)

const showCreateDialog = ref(false)

const editorVisible = ref(false)
const editorPaperId = ref(null)

function tabTypeLabel(t) {
  return { pre_test: '摸底模拟卷', practice: 'AI定向补练卷', final_test: '终结性考试卷' }[t]
}
function tabTypeColor(t) {
  return { pre_test: 'info', practice: 'warning', final_test: 'danger' }[t] || 'primary'
}

async function loadCourses() {
  const res = await getCourseList().catch(() => [])
  courses.value = Array.isArray(res) ? res : (res?.list || [])
  if (courses.value.length) {
    bigCategory.value = categories.value[0]
    semester.value = ''
    courseId.value = categoryCourses.value[0]?.id || null
  }
}

function handleBigCategoryChange() {
  semester.value = ''
  courseId.value = categoryCourses.value[0]?.id || null
  loadList()
}

function handleSemesterChange() {
  const matched = semesterCourses.value
  if (!matched.some(c => c.id === courseId.value)) {
    courseId.value = matched[0]?.id || null
  }
  loadList()
}

async function loadList() {
  if (!courseId.value) {
    list.value = []
    return
  }  loading.value = true
  try {
    const res = await getPaperList({
      course_id: courseId.value,
      paper_type: activeType.value
    })
    list.value = Array.isArray(res) ? res : (res?.list || [])
  } finally {
    loading.value = false
  }
}

// 新建试卷完成后，自动切到该试卷所属课程与类型，避免因课程筛选不一致而看不到刚建的卷
async function handleCreated(payload) {
  const target = courses.value.find(c => c.id === Number(payload?.course_id))
  if (target) {
    const cat = target.category_name || '未分类'
    if (cat !== bigCategory.value) bigCategory.value = cat
    semester.value = target.semester || ''
    courseId.value = target.id
  }
  if (payload?.paper_type) activeType.value = payload.paper_type
  await loadList()
  if (target) ElMessage.success(`已切换到课程「${target.course_name}」，可在此发布`)
}

function openCreateDialog() {
  // 约束：必须先选择具体学期（"全部学期"视为未选择）
  if (!semester.value) {
    ElMessage.warning('请选择学期')
    return
  }
  showCreateDialog.value = true
}

function openQuestionEditor(row) {
  editorPaperId.value = row.id
  editorVisible.value = true
}

onMounted(async () => {
  await loadCourses()
  loadList()
})
</script>

<style scoped>
.paper-manage {
  padding: 2px 2px 0;
}
.option-extra {
  float: right;
  margin-left: 12px;
  color: #909399;
  font-size: 12px;
}

.page-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin: 2px 2px 14px;
}

.page-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: var(--ink-900);
  letter-spacing: 0.3px;
}

.page-sub {
  margin: 5px 0 0;
  font-size: 13px;
  color: var(--ink-500);
}

.main-card {
  border-radius: var(--radius-md);
  border: 1px solid var(--line);
  box-shadow: var(--shadow-sm);
}

.filter-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 16px;
  padding: 14px 16px;
  margin-bottom: 6px;
  background: linear-gradient(180deg, #f8fbff 0%, #f3f7fc 100%);
  border: 1px solid var(--line-soft);
  border-radius: var(--radius-md);
}

.filter-label {
  font-size: 13.5px;
  color: var(--ink-500);
  font-weight: 600;
}

.create-btn {
  margin-left: auto;
  font-weight: 600;
}
</style>
