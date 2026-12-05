<template>
  <div class="ranking">
    <div class="rank-hero">
      <div>
        <h2>学生排名</h2>
        <p>按考试记录查看学生成绩排名与整体平均分</p>
      </div>
      <div class="hero-chip">{{ list.length }} 条成绩记录</div>
    </div>

    <el-card shadow="never" class="main-card">
      <!-- 筛选 -->
      <div class="filter-bar">
        <span class="filter-label">课程大类：</span>
        <el-select v-model="bigCategory" placeholder="请选择大类" style="width: 150px" @change="handleBigCategoryChange">
          <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
        </el-select>

        <span class="filter-label">课程小类/授课教师：</span>
        <el-select v-model="courseId" placeholder="请选择课程/教师" style="width: 260px" @change="handleCourseChange">
          <el-option v-for="c in semesterCourses" :key="c.id" :label="courseLabel(c)" :value="c.id" />
        </el-select>

        <span class="filter-label">学期：</span>
        <el-select v-model="semester" placeholder="全部学期" style="width: 160px" @change="handleSemesterChange">
          <el-option label="全部学期" value="" />
          <el-option v-for="s in semesters" :key="s" :label="s" :value="s" />
        </el-select>

        <span class="filter-label">班级：</span>
        <el-select v-model="className" placeholder="全部班级" style="width: 160px" @change="loadRanking">
          <el-option label="全部班级" value="" />
          <el-option v-for="c in classes" :key="c" :label="c" :value="c" />
        </el-select>

        <span class="filter-label">试卷类型：</span>
        <el-select v-model="paperType" placeholder="全部类型" style="width: 180px" clearable @change="loadRanking">
          <el-option label="摸底模拟卷" value="pre_test" />
          <el-option label="AI 补练卷" value="practice" />
          <el-option label="终结性考试卷" value="final_test" />
        </el-select>

        <el-button type="primary" :icon="Search" @click="loadRanking">查询</el-button>
      </div>

      <el-table
        :data="list"
        border
        stripe
        show-summary
        :summary-method="summaryMethod"
        v-loading="loading"
        class="rank-table"
      >
        <el-table-column label="排名" width="90" align="center">
          <template #default="{ $index }">
            <div v-if="$index < 3" class="top-rank" :class="'rank-' + ($index + 1)">
              {{ $index + 1 }}
            </div>
            <span v-else>{{ $index + 1 }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="student_name" label="姓名" min-width="160" align="center">
          <template #default="{ row }">
            <el-link type="primary" @click="$router.push(`/student/${row.student_id}`)">{{ row.student_name || row.name || '--' }}</el-link>
          </template>
        </el-table-column>
        <el-table-column prop="score" label="分数" width="120" align="center">
          <template #default="{ row }">
            <span class="score-value">{{ row.score ?? '--' }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="paper_title" label="试卷名称" min-width="240" align="center" show-overflow-tooltip>
          <template #default="{ row }">
            <el-tag size="small" :type="paperTypeColor(row.paper_type)" style="margin-right:6px">
              {{ paperTypeLabel(row.paper_type) }}
            </el-tag>
            {{ row.paper_title || row.title || '--' }}
          </template>
        </el-table-column>
        <el-table-column prop="submit_time" label="提交时间" width="180" align="center">
          <template #default="{ row }">{{ formatDateTime(row.submit_time) }}</template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { getCourseList } from '@/api/course'
import { courseLabel } from '@/utils/course'
import { getRanking } from '@/api/stats'
import { getStudentClasses } from '@/api/user'
import { formatDateTime } from '@/utils/datetime'

const courses = ref([])
const bigCategory = ref('')
const courseId = ref(null)
const semester = ref('')
const className = ref('')
const classes = ref([])
const paperType = ref('')
const list = ref([])
const loading = ref(false)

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

const semesterCourses = computed(() =>
  categoryCourses.value.filter(c => !semester.value || c.semester === semester.value)
)

function paperTypeLabel(t) {
  return { daily_practice: '考前练习', practice: '补练卷', pre_test: '摸底卷', final_test: '终结卷' }[t] || ''
}
function paperTypeColor(t) {
  return { daily_practice: 'success', practice: 'warning', pre_test: 'info', final_test: 'danger' }[t] || ''
}

// 底部汇总行：计算当前列表所有学生成绩的平均分
function summaryMethod({ columns, data }) {
  const scores = data
    .map(r => Number(r.score))
    .filter(v => Number.isFinite(v))
  const avg = scores.length
    ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)
    : '—'
  return columns.map(col => {
    if (col.label === '排名') return '平均分'
    if (col.property === 'score') return avg
    return ''
  })
}

async function loadCourses() {
  const res = await getCourseList().catch(() => [])
  courses.value = Array.isArray(res) ? res : (res?.list || [])
  if (courses.value.length) {
    bigCategory.value = categories.value[0]
    semester.value = ''
    courseId.value = categoryCourses.value[0]?.id || null
    await loadClasses()
    loadRanking()
  }
}

async function loadClasses() {
  if (!courseId.value) {
    classes.value = []
    return
  }
  const res = await getStudentClasses({ course_id: courseId.value }).catch(() => [])
  classes.value = Array.isArray(res) ? res : []
  if (className.value && !classes.value.includes(className.value)) {
    className.value = ''
  }
}

async function handleBigCategoryChange() {
  semester.value = ''
  courseId.value = categoryCourses.value[0]?.id || null
  className.value = ''
  await loadClasses()
  loadRanking()
}

async function handleCourseChange() {
  className.value = ''
  await loadClasses()
  loadRanking()
}

async function handleSemesterChange() {
  const matched = semesterCourses.value
  if (!matched.some(c => c.id === courseId.value)) {
    courseId.value = matched[0]?.id || null
  }
  className.value = ''
  if (!courseId.value) {
    classes.value = []
    list.value = []
    return
  }
  await loadClasses()
  loadRanking()
}

async function loadRanking() {
  if (!courseId.value) {
    list.value = []
    return
  }
  loading.value = true
  try {
    const res = await getRanking({
      course_id: courseId.value,
      paper_type: paperType.value || undefined,
      class_name: className.value || undefined
    })
    list.value = Array.isArray(res) ? res : (res?.list || [])
  } finally {
    loading.value = false
  }
}

onMounted(loadCourses)
</script>

<style scoped>
.rank-hero {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22px 26px;
  margin-bottom: 18px;
  border-radius: 16px;
  color: #fff;
  background: var(--brand-gradient);
  box-shadow: 0 12px 30px rgba(31, 99, 201, 0.22);
}

.rank-hero::after {
  content: '';
  position: absolute;
  right: -50px;
  top: -80px;
  width: 230px;
  height: 230px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
}

.rank-hero > div {
  position: relative;
  z-index: 1;
}

.rank-hero h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 1px;
}

.rank-hero p {
  margin: 6px 0 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.82);
}

.hero-chip {
  padding: 7px 15px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  border: 1px solid rgba(255, 255, 255, 0.35);
  font-size: 12px;
  letter-spacing: 1px;
}

.main-card {
  border-radius: 16px;
  border: 1px solid #eef3fa;
  box-shadow: 0 6px 20px rgba(31, 92, 158, 0.06);
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  padding: 14px 16px;
  border-radius: 12px;
  background: linear-gradient(120deg, #f5faff, #fbfdff);
  border: 1px solid #eaf2fb;
  flex-wrap: wrap;
}

.filter-label {
  font-size: 13px;
  color: #5b7288;
  font-weight: 600;
}

/* 表格整体居中 */
.rank-table :deep(th.el-table__cell),
.rank-table :deep(td.el-table__cell) {
  text-align: center;
}

.rank-table :deep(.cell) {
  text-align: center;
}

.rank-table :deep(.el-table__footer-wrapper td) {
  background: linear-gradient(90deg, #eef6ff, #f7fbff) !important;
  font-weight: 700;
  color: #17324d;
  white-space: nowrap;
}

.rank-table :deep(.el-table__footer-wrapper .cell) {
  text-align: center;
}

.top-rank {
  width: 28px;
  height: 28px;
  line-height: 28px;
  border-radius: 50%;
  color: #fff;
  font-weight: 700;
  margin: 0 auto;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.15);
}
.rank-1 { background: linear-gradient(135deg, #ffd700, #ffb347); }
.rank-2 { background: linear-gradient(135deg, #c0c0c0, #a0a0a0); }
.rank-3 { background: linear-gradient(135deg, #cd7f32, #a0522d); }

.score-value {
  font-weight: 700;
  font-size: 15px;
  color: #1d5ba0;
}
</style>
