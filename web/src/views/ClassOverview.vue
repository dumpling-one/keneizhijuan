<template>
  <div class="class-overview">
    <PageHeader title="班级概览" desc="查看班级学生的成绩分布与学习进度" />

    <el-card shadow="never" class="main-card">
      <!-- 筛选 -->
      <div class="filter-bar">
        <span class="filter-label">课程大类：</span>
        <el-select v-model="bigCategory" placeholder="请选择大类" style="width: 160px" @change="handleBigCategoryChange">
          <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
        </el-select>
        <span class="filter-label" style="margin-left: 8px">课程小类/授课教师：</span>
        <el-select v-model="courseId" placeholder="请选择课程/教师" style="width: 300px" @change="handleCourseChange">
          <el-option v-for="c in semesterCourses" :key="c.id" :label="courseLabel(c)" :value="c.id" />
        </el-select>
        <span class="filter-label" style="margin-left: 8px">学期：</span>
        <el-select v-model="semester" placeholder="全部学期" style="width: 170px" @change="handleSemesterChange">
          <el-option label="全部学期" value="" />
          <el-option v-for="s in semesters" :key="s" :label="s" :value="s" />
        </el-select>
        <span class="filter-label" style="margin-left: 8px">班级：</span>
        <el-select v-model="className" placeholder="全部班级" style="width: 170px" @change="loadData">
          <el-option label="全部班级" value="" />
          <el-option v-for="c in classes" :key="c" :label="c" :value="c" />
        </el-select>
      </div>

      <template v-if="courseId">
        <!-- 课程概览横幅 -->
        <div class="overview-hero">
          <div class="hero-info">
            <div class="hero-title">{{ currentCourse?.course_name || '班级学情' }}</div>
            <div class="hero-sub">
              <span v-if="currentCourse?.teacher_name">授课教师：{{ currentCourse.teacher_name }}</span>
              <span v-if="currentCourse?.semester">学期：{{ currentCourse.semester }}</span>
              <span>{{ className || '全部班级' }}</span>
            </div>
          </div>
          <div class="hero-badge">班级学情分析</div>
        </div>

        <!-- 关键指标 -->
        <div class="kpi-grid">
          <div class="kpi-card kpi-blue">
            <div class="kpi-icon"><el-icon><User /></el-icon></div>
            <div class="kpi-body">
              <div class="kpi-value">{{ kpi.studentCount }}</div>
              <div class="kpi-label">班级人数</div>
            </div>
          </div>
          <div class="kpi-card kpi-cyan">
            <div class="kpi-icon"><el-icon><TrendCharts /></el-icon></div>
            <div class="kpi-body">
              <div class="kpi-value">{{ kpi.avgPre }}</div>
              <div class="kpi-label">摸底平均分</div>
            </div>
          </div>
          <div class="kpi-card kpi-purple">
            <div class="kpi-icon"><el-icon><Medal /></el-icon></div>
            <div class="kpi-body">
              <div class="kpi-value">{{ kpi.avgFinal }}</div>
              <div class="kpi-label">终结平均分</div>
            </div>
          </div>
          <div class="kpi-card kpi-green">
            <div class="kpi-icon"><el-icon><Unlock /></el-icon></div>
            <div class="kpi-body">
              <div class="kpi-value">{{ kpi.unlockRate }}%</div>
              <div class="kpi-label">终结已解锁 {{ kpi.unlock }}/{{ kpi.studentCount }}</div>
            </div>
          </div>
        </div>

        <!-- 薄弱知识点柱状图 -->
        <div class="chart-section">
          <div class="section-title">
            <div class="title-left">
              <span class="title-bar" />
              <span>班级薄弱知识点 TOP 10</span>
            </div>
            <div v-if="weakPoints.length" class="weak-summary">
              <span class="sum-chip">薄弱知识点 {{ weakPoints.length }} 个</span>
              <span class="sum-chip warn">累计错误 {{ totalWrong }} 次</span>
              <span class="sum-chip">最高 {{ maxWeakCount }} 次</span>
            </div>
            <span v-else class="tip">柱状越高代表薄弱程度越高</span>
          </div>
          <el-empty
            v-if="!weakPoints.length"
            description="该课程暂无答题数据，学生作答后这里会展示薄弱知识点"
            :image-size="90"
          />
          <div v-else class="bar-chart">
            <div class="bar-row" v-for="(p, idx) in weakPoints" :key="p.name">
              <div class="bar-label">
                <span class="rank" :class="'rank-' + (idx + 1)">{{ idx + 1 }}</span>
                <div class="label-col">
                  <span class="label-text" :title="p.name">{{ p.name }}</span>
                  <span v-if="p.studentCount" class="label-sub">涉及 {{ p.studentCount }} 人答错</span>
                </div>
              </div>
              <div class="bar-track">
                <div
                  class="bar-fill"
                  :style="{ width: p.percent + '%', background: getBarGradient(idx) }"
                >
                  <span class="bar-gloss" />
                </div>
              </div>
              <div class="bar-value">
                <span class="num">{{ p.value }}</span><span class="unit">次</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 学生学情表格 -->
        <div class="student-section">
          <div class="section-title">
            <div class="title-left">
              <span class="title-bar" />
              <span>班级学生学情</span>
            </div>
          </div>
          <el-table
            :data="students"
            border
            stripe
            v-loading="loading"
            class="student-table"
          >
            <el-table-column label="序号" type="index" width="90" align="center" />
            <el-table-column prop="name" label="姓名" min-width="110" align="center">
              <template #default="{ row }">
                <el-link type="primary" @click="$router.push(`/student/${row.id}`)">{{ row.name }}</el-link>
              </template>
            </el-table-column>
            <el-table-column label="班级" min-width="130" align="center">
              <template #default="{ row }">{{ row.class_name || '未分班' }}</template>
            </el-table-column>
            <el-table-column prop="pre_test_score" label="摸底分" min-width="100" align="center">
              <template #default="{ row }">
                <span :class="scoreClass(row.pre_test_score)">{{ row.pre_test_score ?? '--' }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="final_test_score" label="终结分" min-width="100" align="center">
              <template #default="{ row }">
                <span :class="scoreClass(row.final_test_score)">{{ row.final_test_score ?? '--' }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="practice_count" label="补练次数" min-width="100" align="center">
              <template #default="{ row }">{{ row.practice_count ?? 0 }} 次</template>
            </el-table-column>
            <el-table-column prop="daily_practice_count" label="考前练习次数" min-width="120" align="center">
              <template #default="{ row }">{{ row.daily_practice_count ?? 0 }} 次</template>
            </el-table-column>
            <el-table-column prop="last_practice_score" label="最近补练分" min-width="110" align="center">
              <template #default="{ row }">{{ row.last_practice_score ?? '--' }}</template>
            </el-table-column>
            <el-table-column prop="answer_duration_seconds" label="作答时间" min-width="110" align="center">
              <template #default="{ row }">{{ formatDuration(row.answer_duration_seconds) }}</template>
            </el-table-column>
            <el-table-column label="是否解锁终结" min-width="120" align="center">
              <template #default="{ row }">
                <el-tag v-if="row.is_final_exam_unlock === 1" size="small" type="success" effect="light" round>已解锁</el-tag>
                <el-tag v-else size="small" type="danger" effect="light" round>未解锁</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="90" fixed="right" align="center">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click="$router.push(`/student/${row.id}`)">详情</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </template>
      <el-empty v-else description="请先选择课程" />
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { User, TrendCharts, Medal, Unlock } from '@element-plus/icons-vue'
import { getCourseList } from '@/api/course'
import { getClassStats } from '@/api/stats'
import { getStudentClasses } from '@/api/user'
import PageHeader from '@/components/PageHeader.vue'

const courses = ref([])
const bigCategory = ref('')
const courseId = ref(null)
const semester = ref('')
const classes = ref([])
const className = ref('')
const weakPoints = ref([])

const maxWeakCount = computed(() =>
  weakPoints.value.reduce((m, p) => Math.max(m, Number(p.value) || 0), 0)
)
const totalWrong = computed(() =>
  weakPoints.value.reduce((s, p) => s + (Number(p.value) || 0), 0)
)
const students = ref([])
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

// 选择学期后只展示该学期下的课程/授课教师
const semesterCourses = computed(() =>
  categoryCourses.value.filter(c => !semester.value || c.semester === semester.value)
)

function courseLabel(c) {
  return c.teacher_name ? `${c.course_name} · ${c.teacher_name}` : c.course_name
}

const currentCourse = computed(() => courses.value.find(c => c.id === courseId.value) || null)

// 作答耗时：秒 → 分钟展示
function formatDuration(seconds) {
  if (seconds == null || seconds === '') return '—'
  const n = Number(seconds)
  if (!Number.isFinite(n) || n <= 0) return '—'
  const mins = Math.max(1, Math.round(n / 60))
  return `${mins} 分钟`
}

// 顶部关键指标
const kpi = computed(() => {
  const arr = students.value
  const pre = arr.map(s => s.pre_test_score).filter(v => v != null).map(Number)
  const fin = arr.map(s => s.final_test_score).filter(v => v != null).map(Number)
  const avg = list => (list.length ? (list.reduce((a, b) => a + b, 0) / list.length).toFixed(1) : '--')
  const unlock = arr.filter(s => s.is_final_exam_unlock === 1).length
  return {
    studentCount: arr.length,
    avgPre: avg(pre),
    avgFinal: avg(fin),
    unlock,
    unlockRate: arr.length ? Math.round((unlock / arr.length) * 100) : 0
  }
})

// 薄弱程度从高到低：红 → 橙 → 蓝 → 绿 的渐变
const barGradients = [
  'linear-gradient(90deg, #ff9a9e 0%, #f5576c 100%)',
  'linear-gradient(90deg, #ffb96b 0%, #f0932b 100%)',
  'linear-gradient(90deg, #ffd86f 0%, #f5b942 100%)',
  'linear-gradient(90deg, #7cc6ff 0%, #4a9df8 100%)',
  'linear-gradient(90deg, #8fd8ff 0%, #45b3f0 100%)',
  'linear-gradient(90deg, #a8e6b8 0%, #4bc86f 100%)',
  'linear-gradient(90deg, #b7c8ff 0%, #7b8ff5 100%)',
  'linear-gradient(90deg, #b0ecff 0%, #5bc8e8 100%)',
  'linear-gradient(90deg, #d3b8ff 0%, #9b6ff0 100%)',
  'linear-gradient(90deg, #c9d6e8 0%, #8fa6c2 100%)'
]

function getBarGradient(idx) {
  return barGradients[idx] || barGradients[barGradients.length - 1]
}

function scoreClass(s) {
  if (s == null) return ''
  if (s < 60) return 'score-danger'
  if (s < 80) return 'score-warning'
  return 'score-good'
}

async function loadCourses() {
  const res = await getCourseList().catch(() => [])
  courses.value = Array.isArray(res) ? res : (res?.list || [])
  if (courses.value.length) {
    bigCategory.value = categories.value[0]
    semester.value = ''
    courseId.value = categoryCourses.value[0]?.id || null
    await loadClasses()
    loadData()
  }
}

async function handleBigCategoryChange() {
  semester.value = ''
  courseId.value = categoryCourses.value[0]?.id || null
  className.value = ''
  await loadClasses()
  loadData()
}

async function handleSemesterChange() {
  const matched = semesterCourses.value
  if (!matched.some(c => c.id === courseId.value)) {
    courseId.value = matched[0]?.id || null
  }
  className.value = ''
  if (!courseId.value) {
    classes.value = []
    students.value = []
    weakPoints.value = []
    return
  }
  await loadClasses()
  loadData()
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

async function handleCourseChange() {
  className.value = ''
  await loadClasses()
  loadData()
}

async function loadData() {
  if (!courseId.value) return
  loading.value = true
  try {
    const stats = await getClassStats({
      course_id: courseId.value,
      class_name: className.value || undefined
    }).catch(() => ({}))

    // 薄弱知识点
    const raw = stats?.weak_knowledge_points || []
    const max = Math.max(...raw.map(p => p.error_count || 0), 1)
    weakPoints.value = raw.slice(0, 10).map(p => ({
      name: p.name,
      value: p.error_count || 0,
      studentCount: p.student_count || 0,
      percent: Math.round(((p.error_count || 0) / max) * 100)
    }))

    // 学生学情列表（直接使用后端聚合字段，避免前端用 practice_scores 重复计算导致与后端不一致）
    students.value = (stats?.students || []).map(s => ({
      ...s,
      practice_count: s.practice_count ?? 0,
      last_practice_score: s.last_practice_score ?? null
    }))
  } finally {
    loading.value = false
  }
}

onMounted(loadCourses)
</script>

<style scoped>
.main-card {
  border-radius: 18px;
  border: none;
  box-shadow: 0 8px 28px rgba(43, 120, 228, 0.06);
}

.filter-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 14px 16px;
  margin-bottom: 18px;
  border-radius: 14px;
  background: linear-gradient(90deg, #f7fbff, #eef6ff);
  border: 1px solid #e6f0fc;
}

.filter-label {
  font-size: 13px;
  color: #5b7fa6;
  font-weight: 600;
}

/* 课程概览横幅 */
.overview-hero {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 26px;
  margin-bottom: 18px;
  border-radius: 16px;
  color: #fff;
  overflow: hidden;
  background: var(--brand-gradient);
  box-shadow: 0 12px 30px rgba(31, 99, 201, 0.22);
}

.overview-hero::after {
  content: '';
  position: absolute;
  right: -50px;
  top: -70px;
  width: 230px;
  height: 230px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
}

.hero-info {
  position: relative;
  z-index: 1;
}

.hero-title {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 1px;
}

.hero-sub {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 12.5px;
  opacity: 0.9;
}

.hero-badge {
  position: relative;
  z-index: 1;
  padding: 6px 15px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  border: 1px solid rgba(255, 255, 255, 0.35);
  font-size: 12.5px;
  white-space: nowrap;
  backdrop-filter: blur(4px);
}

/* 关键指标 */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
  margin-bottom: 18px;
}

.kpi-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  border-radius: 12px;
  background: #fff;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-xs);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.kpi-card:hover {
  transform: translateY(-2px);
  border-color: #d8e1ec;
  box-shadow: var(--shadow-sm);
}

.kpi-icon {
  width: 42px;
  height: 42px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 21px;
  flex-shrink: 0;
}

.kpi-value {
  font-size: 24px;
  font-weight: 700;
  color: var(--ink-900);
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.kpi-label {
  font-size: 12px;
  color: var(--ink-500);
  margin-top: 4px;
}

.kpi-blue .kpi-icon { background: #eaf1fb; color: #1d5ba0; }
.kpi-cyan .kpi-icon { background: #e7f4f8; color: #0e7490; }
.kpi-purple .kpi-icon { background: #f0ecfc; color: #7c3aed; }
.kpi-green .kpi-icon { background: #e9f5ee; color: #15803d; }

/* 薄弱知识点可视化 */
.chart-section {
  position: relative;
  overflow: hidden;
  padding: 22px 24px;
  margin-bottom: 22px;
  border-radius: 16px;
  background: #ffffff;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-xs);
}

.chart-section::before,
.chart-section::after {
  display: none;
}

.section-title {
  position: relative;
  z-index: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 15px;
  font-weight: 700;
  color: #1c3d63;
  margin-bottom: 18px;
}

.title-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.title-bar {
  width: 4px;
  height: 16px;
  border-radius: 2px;
  background: linear-gradient(180deg, #3d7bbd, #1d5ba0);
}

.section-title .tip {
  font-size: 12px;
  color: #8aa4c0;
  font-weight: normal;
}

.weak-summary {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sum-chip {
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  color: #1d5ba0;
  background: #eaf3ff;
  border: 1px solid #d7e8fd;
}

.sum-chip.warn {
  color: #d9683c;
  background: #fff2ec;
  border-color: #ffd9c9;
}

.bar-chart {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bar-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 9px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.58);
  border: 1px solid transparent;
  transition: background 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease, transform 0.22s ease;
}

.bar-row:hover {
  background: #ffffff;
  border-color: #d9eafc;
  box-shadow: 0 8px 18px rgba(31, 92, 158, 0.09);
  transform: translateX(2px);
}

.bar-label {
  width: 210px;
  min-width: 210px;
  display: flex;
  align-items: center;
  gap: 10px;
}

.rank {
  width: 24px;
  height: 24px;
  line-height: 24px;
  text-align: center;
  border-radius: 50%;
  font-size: 12px;
  font-weight: 700;
  background: #eef3fa;
  color: #607a96;
  flex-shrink: 0;
  box-shadow: inset 0 0 0 1px #e0e9f4;
}

.rank-1 {
  background: linear-gradient(135deg, #ffcf5c, #f5a623);
  color: #fff;
  box-shadow: 0 4px 10px rgba(245, 166, 35, 0.42);
}

.rank-2 {
  background: linear-gradient(135deg, #cbd8e8, #94a7bf);
  color: #fff;
  box-shadow: 0 4px 10px rgba(148, 167, 191, 0.42);
}

.rank-3 {
  background: linear-gradient(135deg, #e8b18a, #c97b4a);
  color: #fff;
  box-shadow: 0 4px 10px rgba(201, 123, 74, 0.38);
}

.label-text {
  font-size: 13px;
  font-weight: 600;
  color: #1c3d63;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.label-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.label-sub {
  font-size: 11px;
  color: #8aa4c0;
  font-weight: 500;
  line-height: 1.2;
}

.bar-track {
  flex: 1;
  height: 12px;
  border-radius: 999px;
  background: #e9f0f9;
  box-shadow: inset 0 1px 3px rgba(24, 73, 145, 0.08);
  overflow: hidden;
}

.bar-fill {
  position: relative;
  height: 100%;
  min-width: 8px;
  border-radius: 999px;
  overflow: hidden;
  transform-origin: left center;
  animation: bar-grow 0.9s cubic-bezier(0.22, 0.61, 0.36, 1) both;
  box-shadow: 0 2px 8px rgba(43, 120, 228, 0.2);
}

.bar-gloss {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.42), rgba(255, 255, 255, 0) 58%);
  pointer-events: none;
}

@keyframes bar-grow {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

.bar-value {
  width: 70px;
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 2px;
  text-align: right;
}

.bar-value .num {
  font-size: 15px;
  font-weight: 800;
  color: #1c3d63;
}

.bar-value .unit {
  font-size: 11px;
  font-weight: 500;
  color: #8aa4c0;
}

@media (max-width: 820px) {
  .bar-label {
    width: 140px;
    min-width: 140px;
  }
  .weak-summary {
    display: none;
  }
}

.score-danger { color: #f56c6c; font-weight: 600; }
.score-warning { color: #e6a23c; font-weight: 600; }
.score-good { color: #67c23a; font-weight: 600; }

.student-section {
  margin-top: 6px;
}

.student-table {
  border-radius: 14px;
  overflow: hidden;
}

/* 所有单元格与表头统一居中，避免内容左右错位 */
.student-table :deep(.el-table th.el-table__cell),
.student-table :deep(.el-table td.el-table__cell) {
  text-align: center;
}

/* 汇总行文字不换行，避免"平均分"被拆成两行 */
.student-table :deep(.el-table__footer-wrapper .cell) {
  white-space: nowrap;
}

.student-table :deep(.el-table__header th) {
  background: linear-gradient(90deg, #eef6ff, #f8fbff) !important;
  color: #31506e !important;
  font-weight: 600;
}

.student-table :deep(.el-table__row:hover > td) {
  background: #f7fbff !important;
}

@media (max-width: 1100px) {
  .kpi-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 700px) {
  .kpi-grid {
    grid-template-columns: 1fr;
  }

  .overview-hero {
    flex-direction: column;
    align-items: flex-start;
  }

  .bar-label {
    width: 140px;
    min-width: 140px;
  }
}
</style>
