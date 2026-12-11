<template>
  <div class="dashboard">
    <!-- 首页横幅 -->
    <div class="dash-hero">
      <div class="hero-left">
        <span class="hero-eyebrow">{{ isLeader ? 'LEADER WORKSPACE' : 'TEACHER WORKSPACE' }}</span>
        <h2 class="hero-title">{{ greetingLine }}</h2>
        <p class="hero-desc">
          {{ isLeader ? '掌握全局课程与学习数据，让教学决策更有依据' : '关注班级学习进度，及时调整教学节奏' }}
        </p>
      </div>
      <div class="hero-right">
        <div class="hero-date">{{ todayText }}</div>
        <div class="hero-role">{{ isLeader ? '课程组长工作台' : '教师工作台' }}</div>
      </div>
    </div>

    <!-- 统计卡片 -->
    <el-row :gutter="16" class="stat-row">
      <el-col :xs="12" :sm="6" v-for="item in statsCards" :key="item.key">
        <el-card
          class="stat-card"
          :class="{ 'stat-clickable': isLeader && item.click }"
          shadow="hover"
          :body-style="{ padding: '18px' }"
          @click="handleCardClick(item)"
        >
          <div class="stat-inner">
            <div class="stat-info">
              <div class="stat-value">{{ statDisplay(item) }}</div>
              <div class="stat-label">{{ item.label }}</div>
            </div>
            <div class="stat-icon" :style="{ background: item.bg, color: item.color }">
              <el-icon :size="24"><component :is="item.icon" /></el-icon>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 近 7 天作答趋势 -->
    <el-card shadow="never" class="trend-card">
      <template #header>
        <div class="trend-head">
          <div class="trend-title">
            <div class="trend-title-main">近 7 天作答趋势</div>
            <div class="trend-sub">每日提交次数与平均得分率，掌握班级练习节奏</div>
          </div>
          <div class="trend-legend">
            <span class="lg-item"><i class="lg-swatch lg-bar"></i>提交次数</span>
            <span class="lg-item"><i class="lg-swatch lg-line"></i>平均得分率</span>
            <span class="lg-item"><i class="lg-swatch lg-pass"></i>60% 达标线</span>
          </div>
        </div>
      </template>

      <div v-if="!trend.length" class="trend-empty">
        <div class="empty-title">暂无作答数据</div>
        <div class="empty-desc">学生在完成练习或考试后，这里会展示近 7 天的提交趋势</div>
      </div>
      <template v-else>
        <div class="trend-tiles">
          <div class="trend-tile">
            <span class="tile-label">近 7 天累计提交</span>
            <span class="tile-value">{{ Math.round(animTotal) }}<em>次</em></span>
          </div>
          <div class="trend-tile accent">
            <span class="tile-label">平均得分率</span>
            <span class="tile-value">{{ animAvg.toFixed(1) }}<em>%</em></span>
          </div>
          <div class="trend-tile">
            <span class="tile-label">提交高峰</span>
            <span class="tile-value">{{ trendSummary.peakLabel }}<em>{{ trendSummary.peakCount }} 次</em></span>
          </div>
        </div>

        <svg :key="renderKey" class="trend-svg" viewBox="0 0 920 280" role="img" aria-label="近 7 天作答趋势">
          <defs>
            <linearGradient id="trendBarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#7fa9d9" />
              <stop offset="100%" stop-color="#d6e6f7" />
            </linearGradient>
            <linearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="rgba(29, 91, 160, 0.22)" />
              <stop offset="100%" stop-color="rgba(29, 91, 160, 0)" />
            </linearGradient>
          </defs>

          <g>
            <line
              v-for="g in [0, 25, 50, 75, 100]"
              :key="'g' + g"
              :x1="PLOT.left" :x2="CHART_W - PLOT.right"
              :y1="scoreY(g)" :y2="scoreY(g)"
              class="grid"
            />
            <text
              v-for="g in [0, 50, 100]"
              :key="'gy' + g"
              :x="PLOT.left - 10" :y="scoreY(g) + 4"
              class="axis-y"
            >{{ g }}%</text>
            <!-- 60% 达标线：与终结考试解锁规则保持一致 -->
            <line
              :x1="PLOT.left" :x2="CHART_W - PLOT.right"
              :y1="scoreY(60)" :y2="scoreY(60)"
              class="pass-line"
            />
            <text
              :x="CHART_W - PLOT.right" :y="scoreY(60) - 7"
              class="pass-label"
            >60% 达标线</text>
          </g>

          <rect
            v-for="(t, i) in trend"
            :key="'b' + t.date"
            :x="barX(i)" :y="barY(t.submissions)"
            :width="barWidth" :height="barH(t.submissions)"
            rx="7" class="bar"
            :style="{ '--i': i }"
          >
            <title>{{ t.label }} · 提交 {{ t.submissions }} 次</title>
          </rect>
          <text
            v-for="(t, i) in trend"
            :key="'bv' + t.date"
            v-show="Number(t.submissions) > 0"
            :x="centerX(i)" :y="barY(t.submissions) - 9"
            class="bar-value"
            :style="{ animationDelay: 320 + i * 70 + 'ms' }"
          >{{ t.submissions }}</text>

          <path :d="areaPath" class="trend-area" />
          <path :d="linePath" class="trend-line" pathLength="1" />

          <g
            v-for="(t, i) in trend"
            :key="'d' + t.date"
            class="dot-group"
            :style="{ '--i': i }"
          >
            <circle
              v-if="i === trendPeakIndex"
              :cx="centerX(i)" :cy="scoreY(t.avg_rate)"
              r="9" class="dot-pulse"
            />
            <circle :cx="centerX(i)" :cy="scoreY(t.avg_rate)" r="9" class="dot-halo" />
            <circle :cx="centerX(i)" :cy="scoreY(t.avg_rate)" r="4.2" class="trend-dot">
              <title>{{ t.label }} · 平均得分率 {{ t.avg_rate }}%</title>
            </circle>
          </g>

          <text
            v-for="(t, i) in trend"
            :key="'x' + t.date"
            :x="centerX(i)" :y="plotBottom + 22"
            class="axis-x"
          >{{ t.label }}</text>
          <text
            v-for="(t, i) in trend"
            :key="'w' + t.date"
            :x="centerX(i)" :y="plotBottom + 38"
            class="axis-x-sub"
          >{{ weekOf(t.date) }}</text>
        </svg>
      </template>
    </el-card>

    <!-- 统计卡片下钻名单（leader） -->
    <el-dialog
      v-model="insightVisible"
      :title="insightTitle"
      width="1040px"
      top="6vh"
      destroy-on-close
      class="insight-dialog"
    >
      <div class="insight-filters">
        <div class="insight-filter">
          <label>课程</label>
          <el-select v-model="insightFilters.courseId" placeholder="全部课程" clearable @change="onInsightCourseChange" style="width: 100%">
            <el-option
              v-for="c in insightCourseOptions"
              :key="c.id"
              :label="`${c.course_name}${c.teacher_name ? ' · ' + c.teacher_name : ''}${c.semester ? ' · ' + c.semester : ''}`"
              :value="c.id"
            />
          </el-select>
        </div>
        <div class="insight-filter">
          <label>授课教师</label>
          <el-select v-model="insightFilters.teacherId" placeholder="全部教师" clearable @change="onInsightFilterChange" style="width: 100%">
            <el-option v-for="t in insightTeachers" :key="t.id" :label="t.name" :value="t.id" />
          </el-select>
        </div>
        <div class="insight-filter">
          <label>学期</label>
          <el-select v-model="insightFilters.semester" placeholder="全部学期" clearable @change="onInsightFilterChange" style="width: 100%">
            <el-option v-for="s in insightSemesters" :key="s" :label="s" :value="s" />
          </el-select>
        </div>
        <div class="insight-filter">
          <label>班级</label>
          <el-select v-model="insightFilters.className" placeholder="全部班级" clearable @change="loadInsight" style="width: 100%">
            <el-option v-for="c in insightClassOptions" :key="c" :label="c" :value="c" />
          </el-select>
        </div>
        <el-button type="primary" :icon="Search" class="insight-query-btn" @click="loadInsight">查询</el-button>
      </div>

      <div class="insight-summary">
        <span class="summary-count">{{ insightStudentCount }}</span> 名学生
        <span class="summary-dot">·</span>
        共 {{ insightList.length }} 条记录
      </div>

      <el-table
        :data="insightList"
        v-loading="insightLoading"
        stripe
        border
        max-height="440"
        empty-text="暂无符合条件的学生"
      >
        <el-table-column type="index" label="#" width="60" align="center" />
        <el-table-column prop="student_name" label="学生姓名" width="110" />
        <el-table-column prop="account" label="账号" width="140" show-overflow-tooltip />
        <el-table-column prop="class_name" label="班级" width="120" show-overflow-tooltip />
        <el-table-column prop="course_name" label="课程" min-width="160" show-overflow-tooltip />
        <el-table-column prop="teacher_name" label="授课教师" width="110" />
        <el-table-column prop="semester" label="学期" width="130" />
        <template v-if="insightType === 'fail'">
          <el-table-column label="最近摸底成绩" width="130" align="center">
            <template #default="{ row }">
              <span class="fail-score">{{ row.score }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="paper_title" label="试卷" min-width="160" show-overflow-tooltip />
          <el-table-column label="提交时间" width="170">
            <template #default="{ row }">{{ formatTime(row.submit_time) }}</template>
          </el-table-column>
        </template>
        <template v-else>
          <el-table-column label="终结考试状态" width="140" align="center">
            <template #default>
              <el-tag size="small" type="danger" effect="plain">未解锁</el-tag>
            </template>
          </el-table-column>
        </template>
      </el-table>
    </el-dialog>

    <!-- 最近课程 -->
    <el-card shadow="never" class="section-card">
      <template #header>
        <div class="section-header">
          <span class="section-title">全部课程</span>
          <div class="section-header-right">
            <el-select
              v-model="selectedSemesters"
              multiple
              collapse-tags
              collapse-tags-tooltip
              placeholder="按学期筛选（默认全选）"
              style="width: 260px"
            >
              <el-option v-for="s in semesters" :key="s" :label="s" :value="s" />
            </el-select>
            <el-button type="primary" link @click="$router.push('/courses')">查看全部</el-button>
          </div>
        </div>
      </template>

      <el-empty v-if="!courses.length" description="暂无课程" />

      <div v-else>
        <el-row :gutter="16">
          <el-col
            :xs="24" :sm="12" :lg="8"
            v-for="course in filteredCourses" :key="course.id"
          >
            <div class="course-card" @click="$router.push('/class-overview')">
              <div class="course-card-header">
                <div class="course-name">{{ course.course_name }}</div>
                <el-tag size="small" type="info" effect="plain">{{ course.category_name || '未分类' }}</el-tag>
              </div>
              <div class="course-card-body">
                <div class="course-teacher">
                  <el-icon><User /></el-icon>{{ course.teacher_name || '未设置教师' }}
                </div>
                <div class="course-teacher">
                  <el-icon><UserFilled /></el-icon>{{ course.class_name || '未设置班级' }} · {{ course.student_count ?? 0 }} 名学生
                </div>
                <div class="course-teacher course-intro" v-if="course.course_intro">
                  <el-icon><Reading /></el-icon><span>{{ course.course_intro }}</span>
                </div>
              </div>
              <div class="course-card-footer">
                <span class="course-semester">{{ course.semester || '—' }}</span>
                <el-button size="small" type="primary" link>进入学情</el-button>
              </div>
            </div>
          </el-col>
        </el-row>
      </div>
    </el-card>

    <!-- 悬浮新建课程按钮 -->
    <el-button
      class="fab-btn"
      type="primary"
      :icon="Plus"
      circle
      size="large"
      @click="showCreateCourse = true"
    />

    <!-- 新建课程弹窗 -->
    <el-dialog v-model="showCreateCourse" title="新建课程" width="480px">
      <el-form :model="courseForm" :rules="courseRules" ref="courseFormRef" label-width="90px">
        <el-form-item label="大类" prop="category_name">
          <el-input v-model="courseForm.category_name" placeholder="如 Java / Python / C语言" />
        </el-form-item>
        <el-form-item label="小类名称" prop="course_name">
          <el-input v-model="courseForm.course_name" placeholder="请输入课程名称" />
        </el-form-item>
        <el-form-item label="班级">
          <el-input v-model="courseForm.class_name" placeholder="如 Java1班" />
        </el-form-item>
        <el-form-item v-if="isLeader" label="授课教师" prop="teacher_id">
          <el-select v-model="courseForm.teacher_id" placeholder="请选择授课教师" style="width: 100%" filterable>
            <el-option v-for="t in teachers" :key="t.id" :label="`${t.name}（${t.account}）`" :value="t.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="学期" prop="semester">
          <el-input v-model="courseForm.semester" placeholder="如 2025-2026-1" />
        </el-form-item>
        <el-form-item label="课程简介">
          <el-input v-model="courseForm.course_intro" type="textarea" :rows="3" placeholder="请输入课程简介" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreateCourse = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="handleCreateCourse">确认创建</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  DataAnalysis, Warning, Lock, Search, User, UserFilled, Plus, Reading
} from '@element-plus/icons-vue'
import { getDashboard, getInsight, getTrend } from '@/api/stats'
import { getCourseList, createCourse } from '@/api/course'
import { getUserList } from '@/api/user'
import { useUserStore } from '@/stores/user'

const router = useRouter()

const statsCards = [
  { key: 'join_count', label: '加入课程人数', icon: UserFilled, bg: '#eaf1fb', color: '#1d5ba0', click: 'users' },
  { key: 'fail_count', label: '不及格人数', icon: Warning, bg: '#fdeeee', color: '#dc2626', click: 'fail' },
  { key: 'unlock_count', label: '未解锁终结人数', icon: Lock, bg: '#fbf1e4', color: '#b45309', click: 'unlock' },
  { key: 'final_avg', label: '终结性考试平均分', icon: DataAnalysis, bg: '#e9f5ee', color: '#15803d', click: 'class' }
]

const userStore = useUserStore()
const isLeader = computed(() => userStore.user?.role === 'leader')

// 按时段问候：6-8 早上 / 8-11 上午 / 11-13 中午 / 13-17 下午 / 17-20 晚上 / 其余 深夜
const greetingLine = computed(() => {
  const h = new Date().getHours()
  const name = userStore.user?.name || ''
  if (h >= 6 && h < 8) return `早上好，${name}`
  if (h >= 8 && h < 11) return `上午好，${name}`
  if (h >= 11 && h < 13) return `中午好，${name}`
  if (h >= 13 && h < 17) return `下午好，${name}`
  if (h >= 17 && h < 20) return `晚上好，${name}`
  return `半夜了，${name}，您该休息了`
})

const todayText = computed(() => {
  const d = new Date()
  const week = '日一二三四五六'[d.getDay()]
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 · 星期${week}`
})

// ===== 近 7 天作答趋势 =====
const CHART_W = 920
const CHART_H = 280
const PLOT = { left: 46, right: 18, top: 26, bottom: 46 }
const plotBottom = CHART_H - PLOT.bottom
const plotWidth = CHART_W - PLOT.left - PLOT.right
const plotHeight = plotBottom - PLOT.top

const trend = ref([])
const trendMax = computed(() => Math.max(1, ...trend.value.map(t => Number(t.submissions) || 0)))

// 每个日期占一条等宽带，柱体居中，折线点位取带中心
const bandWidth = computed(() => plotWidth / Math.max(trend.value.length, 1))
const barWidth = computed(() => Math.min(44, Math.round(bandWidth.value * 0.46)))

function centerX(i) {
  return PLOT.left + bandWidth.value * (i + 0.5)
}
function barX(i) {
  return centerX(i) - barWidth.value / 2
}
// 柱体只占绘图区 78% 高度，给顶部数值留出空间，避免和折线挤在一起
function barH(n) {
  return Math.round(((Number(n) || 0) / trendMax.value) * plotHeight * 0.78)
}
function barY(n) {
  return plotBottom - barH(n)
}
function scoreY(rate) {
  return plotBottom - (Number(rate) || 0) / 100 * plotHeight
}

// 平滑曲线：Catmull-Rom 转三次贝塞尔，比折线更柔和
function smoothPath(pts) {
  if (pts.length < 2) return pts.length ? `M ${pts[0].x} ${pts[0].y}` : ''
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] || p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return d
}

const trendPoints = computed(() =>
  trend.value.map((t, i) => ({ x: centerX(i), y: scoreY(t.avg_rate) }))
)
const linePath = computed(() => smoothPath(trendPoints.value))
const areaPath = computed(() => {
  const pts = trendPoints.value
  if (!pts.length) return ''
  const first = pts[0]
  const last = pts[pts.length - 1]
  return `${smoothPath(pts)} L ${last.x.toFixed(1)} ${plotBottom} L ${first.x.toFixed(1)} ${plotBottom} Z`
})

// 顶部概览：累计提交、按提交次数加权的平均得分率、提交高峰
const trendSummary = computed(() => {
  const total = trend.value.reduce((s, t) => s + (Number(t.submissions) || 0), 0)
  const weighted = trend.value.reduce(
    (s, t) => s + (Number(t.avg_rate) || 0) * (Number(t.submissions) || 0), 0
  )
  const avgRate = total ? Math.round(weighted / total * 10) / 10 : 0
  let peak = trend.value[0] || null
  trend.value.forEach(t => {
    if ((Number(t.submissions) || 0) > (Number(peak?.submissions) || 0)) peak = t
  })
  const peakCount = Number(peak?.submissions) || 0
  return {
    total,
    avgRate,
    peakLabel: peakCount > 0 ? peak.label : '—',
    peakCount
  }
})

// 提交高峰所在的柱，用呼吸光圈强调
const trendPeakIndex = computed(() => {
  let idx = 0
  let max = -1
  trend.value.forEach((t, i) => {
    const n = Number(t.submissions) || 0
    if (n > max) {
      max = n
      idx = i
    }
  })
  return max > 0 ? idx : -1
})

// 概览数值滚动：切换筛选或刷新时重新播放
const animTotal = ref(0)
const animAvg = ref(0)
const renderKey = ref(0)
let animToken = 0

function animateValue(target, to, token) {
  const from = Number(target.value) || 0
  const start = performance.now()
  const duration = 650
  const tick = now => {
    if (token !== animToken) return
    const p = Math.min(1, (now - start) / duration)
    const eased = 1 - Math.pow(1 - p, 3)
    target.value = Math.round((from + (to - from) * eased) * 10) / 10
    if (p < 1) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

watch(
  trendSummary,
  s => {
    renderKey.value += 1
    animToken += 1
    animateValue(animTotal, s.total, animToken)
    animateValue(animAvg, s.avgRate, animToken)
  },
  { immediate: true }
)

function weekOf(date) {
  if (!date) return ''
  const d = new Date(`${date}T00:00:00`)
  if (Number.isNaN(d.getTime())) return ''
  return '周' + '日一二三四五六'[d.getDay()]
}

const dashboardData = ref({})
const courses = ref([])
const teachers = ref([])
const loading = ref(false)
const selectedSemesters = ref([])

// 所有学期（去重）
const semesters = computed(() => {
  const set = new Set(courses.value.map(c => c.semester).filter(Boolean))
  return Array.from(set)
})

// 按学期筛选后的课程
const filteredCourses = computed(() => {
  if (!selectedSemesters.value.length) return courses.value
  return courses.value.filter(c => selectedSemesters.value.includes(c.semester))
})

const showCreateCourse = ref(false)
const creating = ref(false)
const courseFormRef = ref(null)
const courseForm = reactive({ category_name: '', course_name: '', class_name: '', semester: '', course_intro: '', teacher_id: null })

// ===== 统计卡片下钻 =====
const insightVisible = ref(false)
const insightType = ref('fail')
const insightLoading = ref(false)
const insightList = ref([])
const insightStudentCount = ref(0)
const insightFilters = reactive({ courseId: null, teacherId: null, semester: '', className: '' })

const insightTitle = computed(() =>
  insightType.value === 'fail' ? '不及格学生名单' : '未解锁终结考试学生名单'
)

const insightTeachers = computed(() => {
  const map = new Map()
  courses.value.forEach(c => {
    if (c.teacher_id) map.set(c.teacher_id, c.teacher_name || '未设置教师')
  })
  return Array.from(map, ([id, name]) => ({ id, name }))
})

const insightSemesters = computed(() => {
  const set = new Set(courses.value.map(c => c.semester).filter(Boolean))
  return Array.from(set)
})

const insightCourseOptions = computed(() =>
  courses.value.filter(c =>
    (!insightFilters.teacherId || c.teacher_id === insightFilters.teacherId) &&
    (!insightFilters.semester || c.semester === insightFilters.semester)
  )
)

const insightClassOptions = computed(() => {
  const set = new Set()
  const source = insightFilters.courseId
    ? courses.value.filter(c => c.id === insightFilters.courseId)
    : insightCourseOptions.value
  source.forEach(c => {
    String(c.student_class_names || '').split(',').forEach(name => {
      const v = name.trim()
      if (v) set.add(v)
    })
  })
  return Array.from(set)
})

function statDisplay(item) {
  const value = dashboardData.value[item.key]
  if (value === undefined || value === null || value === '') return '--'
  if (item.key === 'final_avg') {
    const n = Number(value)
    return Number.isFinite(n) && n > 0 ? n.toFixed(1) : '--'
  }
  return value
}

function handleCardClick(item) {
  if (!isLeader.value || !item.click) return
  if (item.click === 'users') {
    router.push({ path: '/users', query: { tab: 'student' } })
    return
  }
  if (item.click === 'class') {
    router.push('/class-overview')
    return
  }
  openInsight(item.click)
}

function openInsight(type) {
  insightType.value = type
  insightFilters.courseId = null
  insightFilters.teacherId = null
  insightFilters.semester = ''
  insightFilters.className = ''
  insightVisible.value = true
  loadInsight()
}

function onInsightCourseChange() {
  if (insightFilters.className && !insightClassOptions.value.includes(insightFilters.className)) {
    insightFilters.className = ''
  }
  loadInsight()
}

function onInsightFilterChange() {
  if (insightFilters.courseId && !insightCourseOptions.value.some(c => c.id === insightFilters.courseId)) {
    insightFilters.courseId = null
  }
  if (insightFilters.className && !insightClassOptions.value.includes(insightFilters.className)) {
    insightFilters.className = ''
  }
  loadInsight()
}

async function loadInsight() {
  insightLoading.value = true
  try {
    const res = await getInsight({
      type: insightType.value,
      course_id: insightFilters.courseId || undefined,
      teacher_id: insightFilters.teacherId || undefined,
      semester: insightFilters.semester || undefined,
      class_name: insightFilters.className || undefined
    }).catch(() => ({}))
    insightList.value = res?.list || []
    insightStudentCount.value = res?.student_count || 0
  } finally {
    insightLoading.value = false
  }
}

function formatTime(t) {
  if (!t) return '—'
  const d = new Date(t)
  if (isNaN(d.getTime())) return t
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const courseRules = computed(() => ({
  category_name: [{ required: true, message: '请输入课程大类', trigger: 'blur' }],
  course_name: [{ required: true, message: '请输入课程名称', trigger: 'blur' }],
  semester: [{ required: true, message: '请输入学期', trigger: 'blur' }],
  ...(isLeader.value
    ? { teacher_id: [{ required: true, message: '请选择授课教师', trigger: 'change' }] }
    : {})
}))

async function loadTeachers() {
  if (!isLeader.value) return
  const res = await getUserList({ role: 'teacher' }).catch(() => [])
  teachers.value = Array.isArray(res) ? res : (res?.list || [])
}

async function loadData() {
  loading.value = true
  try {
    const [dash, list, trendData] = await Promise.all([
      getDashboard().catch(() => ({})),
      getCourseList().catch(() => []),
      getTrend({ days: 7 }).catch(() => [])
    ])
    dashboardData.value = dash || {}
    courses.value = Array.isArray(list) ? list : (list?.list || [])
    trend.value = Array.isArray(trendData) ? trendData : []
    // 学期默认全选（仅首次加载时）
    if (!selectedSemesters.value.length) {
      selectedSemesters.value = semesters.value.slice()
    }
  } finally {
    loading.value = false
  }
}

async function handleCreateCourse() {
  const valid = await courseFormRef.value.validate().catch(() => false)
  if (!valid) return
  creating.value = true
  try {
    await createCourse({ ...courseForm })
    ElMessage.success('课程创建成功')
    showCreateCourse.value = false
    courseForm.category_name = ''
    courseForm.course_name = ''
    courseForm.class_name = ''
    courseForm.semester = ''
    courseForm.course_intro = ''
    courseForm.teacher_id = null
    loadData()
  } finally {
    creating.value = false
  }
}

onMounted(() => {
  loadData()
  loadTeachers()
})
</script>

<style scoped>
/* 首页横幅 */
.dash-hero {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 24px 28px;
  margin-bottom: 18px;
  border-radius: 16px;
  color: #fff;
  background: var(--brand-gradient);
  box-shadow: 0 12px 30px rgba(31, 99, 201, 0.22);
}

.dash-hero::before {
  content: '';
  position: absolute;
  right: -60px;
  top: -90px;
  width: 260px;
  height: 260px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.18), transparent 70%);
}

.dash-hero::after {
  content: '';
  position: absolute;
  left: 30%;
  bottom: -120px;
  width: 240px;
  height: 240px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.05);
}

.hero-left,
.hero-right {
  position: relative;
  z-index: 1;
}

.hero-eyebrow {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 4px;
  font-size: 10.5px;
  letter-spacing: 2px;
  color: rgba(255, 255, 255, 0.86);
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.24);
}

.hero-title {
  margin: 12px 0 6px;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.3px;
}

.hero-desc {
  margin: 0;
  font-size: 12.5px;
  color: rgba(255, 255, 255, 0.85);
}

.hero-right {
  text-align: right;
}

.hero-date {
  font-size: 13.5px;
  font-weight: 600;
  color: #fff;
}

.hero-role {
  margin-top: 6px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.72);
}

.stat-row {
  margin-bottom: 18px;
}

.stat-card {
  position: relative;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: #ffffff;
  box-shadow: var(--shadow-xs);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.stat-card::before {
  display: none;
}

.stat-card:hover {
  transform: translateY(-2px);
  border-color: #d8e1ec;
  box-shadow: var(--shadow-sm);
}

.stat-inner {
  position: relative;
  padding-right: 50px;
  min-height: 46px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.stat-value {
  font-size: 26px;
  font-weight: 700;
  color: var(--ink-900);
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: 12px;
  color: var(--ink-500);
  margin-top: 4px;
  white-space: nowrap;
}

.stat-icon {
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 42px;
  height: 42px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: none;
}

.section-card {
  border-radius: 12px;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-xs);
}

.section-card :deep(.el-card__header) {
  background: #ffffff;
  border-bottom: 1px solid var(--line-soft);
  padding: 14px 18px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.section-header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
  color: var(--ink-900);
}

.section-title::before {
  content: '';
  width: 3px;
  height: 14px;
  border-radius: 2px;
  background: var(--brand-accent);
}

.dash-category {
  margin-bottom: 22px;
}

.dash-category-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #17324d;
  margin-bottom: 12px;
}

.course-card {
  position: relative;
  overflow: hidden;
  background: #fff;
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 16px;
  cursor: pointer;
  border: 1px solid var(--line);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.course-card::before {
  display: none;
}

.course-card:hover {
  border-color: #cbd7e6;
  transform: translateY(-2px);
  box-shadow: var(--shadow-sm);
}

.course-card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.course-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink-900);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.course-card-body {
  font-size: 12.5px;
  line-height: 1.7;
  color: #5b6b7f;
}

.course-teacher, .course-students {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-bottom: 5px;
}

.course-teacher .el-icon {
  margin-top: 4px;
  color: var(--ink-400);
  flex-shrink: 0;
}

.course-teacher.course-intro span {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  color: var(--ink-500);
}

.course-card-footer {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--line-soft);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.course-semester {
  font-size: 12px;
  color: var(--ink-400);
}

.fab-btn {
  position: fixed;
  right: 30px;
  bottom: 30px;
  width: 50px;
  height: 50px;
  font-size: 21px;
  background: var(--brand-accent);
  border: none;
  box-shadow: 0 6px 18px rgba(37, 99, 235, 0.3);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.fab-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 24px rgba(37, 99, 235, 0.36);
}

.stat-clickable {
  cursor: pointer;
  transition: transform 0.18s, box-shadow 0.18s;
}

.stat-clickable:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-sm);
}

/* 统计卡片下钻弹窗 */
.insight-filters {
  display: grid;
  grid-template-columns: repeat(4, 1fr) auto;
  gap: 12px;
  align-items: end;
}

.insight-filter label {
  display: block;
  font-size: 13px;
  color: #606266;
  margin-bottom: 6px;
  font-weight: 500;
}

.insight-query-btn {
  height: 32px;
}

.insight-summary {
  margin: 16px 0 10px;
  font-size: 13px;
  color: #909399;
}

.summary-count {
  font-size: 18px;
  font-weight: 700;
  color: #f56c6c;
}

.summary-dot {
  margin: 0 6px;
}

.fail-score {
  font-weight: 700;
  color: #f56c6c;
}

/* 近 7 天作答趋势 */
.trend-card {
  margin-bottom: 18px;
  border: 1px solid var(--line);
  border-radius: 16px;
  overflow: hidden;
}

.trend-card :deep(.el-card__header) {
  padding: 16px 20px;
  border-bottom: 1px solid var(--line-soft);
  background: linear-gradient(180deg, #fbfdff, #ffffff);
}

.trend-card :deep(.el-card__body) {
  padding: 16px 20px 20px;
}

.trend-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.trend-title-main {
  font-size: 16px;
  font-weight: 700;
  color: var(--ink-900);
  letter-spacing: 0.2px;
}

.trend-sub {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--ink-400);
}

.trend-legend {
  display: flex;
  gap: 16px;
  font-size: 12px;
  color: var(--ink-500);
}

.lg-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.lg-swatch {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 4px;
}

.lg-bar {
  background: linear-gradient(180deg, #7fa9d9, #d6e6f7);
}

.lg-pass {
  position: relative;
  background: transparent;
}

.lg-pass::before {
  content: '';
  position: absolute;
  left: 0;
  top: 5px;
  width: 12px;
  height: 0;
  border-top: 2px dashed #e0a44a;
}

.lg-line {
  position: relative;
  background: transparent;
}

.lg-line::before {
  content: '';
  position: absolute;
  left: 0;
  top: 5px;
  width: 12px;
  height: 2.5px;
  border-radius: 2px;
  background: var(--brand-accent);
}

.lg-line::after {
  content: '';
  position: absolute;
  left: 3.5px;
  top: 1.5px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #fff;
  border: 2px solid var(--brand-accent);
  box-sizing: border-box;
}

/* 顶部概览小卡 */
.trend-tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 6px;
}

.trend-tile {
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--line-soft);
  background: linear-gradient(180deg, #fafcfe, #ffffff);
}

.trend-tile.accent {
  border-color: #cfe0f2;
  background: linear-gradient(135deg, #f3f8fd, #ffffff);
}

.tile-label {
  display: block;
  font-size: 12px;
  color: var(--ink-400);
}

.tile-value {
  display: flex;
  align-items: baseline;
  gap: 4px;
  margin-top: 6px;
  font-size: 22px;
  font-weight: 700;
  color: var(--ink-900);
  line-height: 1.1;
}

.trend-tile.accent .tile-value {
  color: var(--brand-accent);
}

.tile-value em {
  font-size: 12px;
  font-weight: 500;
  font-style: normal;
  color: var(--ink-400);
}

.trend-svg {
  display: block;
  width: 100%;
  height: auto;
  margin-top: 4px;
  overflow: visible;
}

.trend-svg .grid {
  stroke: var(--line-soft);
  stroke-width: 1;
  stroke-dasharray: 4 6;
}

.trend-svg .axis-x,
.trend-svg .axis-y,
.trend-svg .axis-x-sub,
.trend-svg .bar-value {
  font-size: 11px;
  fill: var(--ink-400);
}

.trend-svg .axis-x {
  font-size: 11.5px;
  font-weight: 600;
  fill: var(--ink-500);
  text-anchor: middle;
}

.trend-svg .axis-y {
  font-size: 10.5px;
  text-anchor: end;
  fill: #b6c2d1;
}

.trend-svg .axis-x-sub {
  font-size: 10.5px;
  fill: #b9c5d3;
  text-anchor: middle;
}

.trend-svg .bar-value {
  font-size: 11px;
  font-weight: 600;
  fill: #93a5b8;
  text-anchor: middle;
}

.trend-svg .pass-line {
  stroke: #e0a44a;
  stroke-width: 1.4;
  stroke-dasharray: 7 6;
  opacity: 0.7;
  animation: pass-in 0.6s ease 0.9s both;
}

.trend-svg .pass-label {
  font-size: 10.5px;
  fill: #c8871f;
  text-anchor: end;
  animation: pass-in 0.6s ease 0.9s both;
}

@keyframes pass-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.bar {
  fill: url(#trendBarGrad);
  transition: fill 0.18s ease;
  transform-box: fill-box;
  transform-origin: bottom center;
  animation: bar-grow 0.75s cubic-bezier(0.22, 0.9, 0.3, 1) both;
  animation-delay: calc(var(--i, 0) * 65ms);
}

@keyframes bar-grow {
  from {
    transform: scaleY(0.02);
    opacity: 0.25;
  }
  to {
    transform: scaleY(1);
    opacity: 1;
  }
}

.bar:hover {
  fill: #6f9dcf;
}

.trend-area {
  fill: url(#trendAreaGrad);
  opacity: 0;
  animation: area-in 0.8s ease 0.85s forwards;
}

@keyframes area-in {
  to {
    opacity: 1;
  }
}

.trend-line {
  fill: none;
  stroke: var(--brand-accent);
  stroke-width: 2.6;
  stroke-linejoin: round;
  stroke-linecap: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: draw-line 1.05s cubic-bezier(0.4, 0, 0.2, 1) 0.15s forwards;
}

@keyframes draw-line {
  to {
    stroke-dashoffset: 0;
  }
}

.bar-value {
  opacity: 0;
  animation: value-in 0.45s ease both;
}

@keyframes value-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.dot-group {
  transform-box: fill-box;
  transform-origin: center;
  animation: dot-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  animation-delay: calc(0.55s + var(--i, 0) * 70ms);
}

@keyframes dot-pop {
  from {
    transform: scale(0);
    opacity: 0;
  }
  to {
    transform: scale(1);
    opacity: 1;
  }
}

.dot-halo {
  fill: rgba(29, 91, 160, 0.1);
}

.trend-dot {
  fill: #fff;
  stroke: var(--brand-accent);
  stroke-width: 2.4;
  transition: stroke-width 0.18s ease, fill 0.18s ease;
}

.dot-group:hover .trend-dot {
  stroke-width: 3.4;
}

/* 提交高峰处的呼吸光圈 */
.dot-pulse {
  fill: none;
  stroke: rgba(29, 91, 160, 0.45);
  stroke-width: 2;
  transform-box: fill-box;
  transform-origin: center;
  opacity: 0;
  animation: dot-pulse 2.2s ease-out 1.6s infinite;
}

@keyframes dot-pulse {
  0% {
    transform: scale(0.7);
    opacity: 0.7;
  }
  70% {
    transform: scale(2.4);
    opacity: 0;
  }
  100% {
    transform: scale(2.4);
    opacity: 0;
  }
}

.trend-card {
  animation: card-in 0.5s ease both;
}

@keyframes card-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* 尊重系统「减少动态效果」偏好 */
@media (prefers-reduced-motion: reduce) {
  .trend-card,
  .bar,
  .bar-value,
  .trend-area,
  .dot-group,
  .dot-pulse {
    animation: none !important;
  }

  .trend-line {
    animation: none !important;
    stroke-dasharray: none;
    stroke-dashoffset: 0;
  }

  .trend-area,
  .bar-value {
    opacity: 1;
  }

  .dot-pulse {
    display: none;
  }
}

.trend-empty {
  margin: 8px 0 4px;
  padding: 40px 20px;
  border: 1px dashed var(--line);
  border-radius: 12px;
  background: linear-gradient(180deg, #fbfcfe, #ffffff);
  text-align: center;
}

.trend-empty .empty-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink-500);
}

.trend-empty .empty-desc {
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--ink-400);
}

@media (max-width: 720px) {
  .trend-head {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .trend-tiles {
    grid-template-columns: 1fr;
  }
}
</style>
