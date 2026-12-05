<template>
  <div class="user-manage">
    <!-- 顶部横幅 -->
    <div class="page-hero">
      <div class="hero-main">
        <h2>用户管理</h2>
        <p>统一维护教师与学生账号，支持批量导入、班级筛选与账号安全重置</p>
      </div>
      <div class="hero-pills">
        <div class="hero-pill">
          <span class="pill-num">{{ teacherTotal + studentTotal }}</span>
          <span class="pill-label">账号总数</span>
        </div>
        <div class="hero-pill">
          <span class="pill-num">{{ classCount }}</span>
          <span class="pill-label">覆盖班级</span>
        </div>
      </div>
    </div>

    <!-- 指标卡 -->
    <div class="stat-grid" v-loading="statsLoading">
      <div class="stat-card">
        <div class="stat-icon blue"><el-icon><UserFilled /></el-icon></div>
        <div class="stat-meta">
          <div class="stat-num">{{ teacherTotal }}</div>
          <div class="stat-label">教师账号</div>
        </div>
        <div class="stat-bars"><i style="height: 42%" /><i style="height: 68%" /><i style="height: 52%" /><i style="height: 84%" /></div>
      </div>

      <div class="stat-card">
        <div class="stat-icon indigo"><el-icon><User /></el-icon></div>
        <div class="stat-meta">
          <div class="stat-num">{{ studentTotal }}</div>
          <div class="stat-label">学生账号</div>
        </div>
        <div class="stat-bars"><i style="height: 56%" /><i style="height: 40%" /><i style="height: 76%" /><i style="height: 92%" /></div>
      </div>

      <div class="stat-card">
        <div class="stat-icon steel"><el-icon><School /></el-icon></div>
        <div class="stat-meta">
          <div class="stat-num">{{ classCount }}</div>
          <div class="stat-label">教学班级</div>
        </div>
        <div class="stat-bars"><i style="height: 48%" /><i style="height: 72%" /><i style="height: 58%" /><i style="height: 80%" /></div>
      </div>

      <div class="stat-card">
        <div class="stat-icon amber"><el-icon><Warning /></el-icon></div>
        <div class="stat-meta">
          <div class="stat-num">{{ unassigned }}</div>
          <div class="stat-label">未分班学生</div>
        </div>
        <div class="stat-bars"><i style="height: 80%" /><i style="height: 52%" /><i style="height: 66%" /><i style="height: 38%" /></div>
      </div>
    </div>

    <!-- 班级覆盖 -->
    <div class="class-strip">
      <div class="strip-left">
        <div class="strip-title"><el-icon><School /></el-icon>班级覆盖</div>
        <div class="strip-sub">共 {{ classCount }} 个班级 · 未分班 {{ unassigned }} 人</div>
      </div>
      <div class="class-chips">
        <span v-for="c in topClasses" :key="c.name" class="class-chip">
          <span class="chip-name">{{ c.name }}</span>
          <span class="chip-count">{{ c.count }}</span>
        </span>
        <span v-if="!topClasses.length" class="chip-empty">暂无班级数据</span>
      </div>
    </div>

    <!-- 人员列表 -->
    <el-card shadow="never" class="main-card">
      <el-tabs v-model="activeTab">
        <el-tab-pane label="教师信息管理" name="teacher">
          <UserTable role="teacher" @change="loadStats" />
        </el-tab-pane>
        <el-tab-pane label="学生信息管理" name="student">
          <UserTable role="student" @change="loadStats" />
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { User, UserFilled, School, Warning } from '@element-plus/icons-vue'
import { getUserList, getStudentClasses } from '@/api/user'
import UserTable from './_partials/UserTable.vue'

const route = useRoute()
const activeTab = ref(route.query.tab === 'student' ? 'student' : 'teacher')

const statsLoading = ref(false)
const teacherTotal = ref(0)
const studentTotal = ref(0)
const studentList = ref([])
const classes = ref([])

const classCount = computed(() => classes.value.length)

const unassigned = computed(() =>
  studentList.value.filter(s => !s.class_name).length
)

const topClasses = computed(() => {
  const map = new Map()
  studentList.value.forEach(s => {
    if (!s.class_name) return
    map.set(s.class_name, (map.get(s.class_name) || 0) + 1)
  })
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
})

async function loadStats() {
  statsLoading.value = true
  try {
    const [teachers, students, cls] = await Promise.all([
      getUserList({ role: 'teacher' }).catch(() => []),
      getUserList({ role: 'student' }).catch(() => []),
      getStudentClasses().catch(() => [])
    ])
    teacherTotal.value = Array.isArray(teachers) ? teachers.length : (teachers?.list?.length || 0)
    studentList.value = Array.isArray(students) ? students : (students?.list || [])
    studentTotal.value = studentList.value.length
    classes.value = Array.isArray(cls) ? cls : (cls?.list || [])
  } finally {
    statsLoading.value = false
  }
}

onMounted(loadStats)
</script>

<style scoped>
.user-manage {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.page-hero {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 22px 26px;
  border-radius: 16px;
  background: var(--brand-gradient);
  color: #fff;
  box-shadow: 0 12px 30px rgba(16, 47, 87, 0.26);
}

.page-hero::before,
.page-hero::after {
  content: '';
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
}

.page-hero::before {
  top: -70px;
  right: 120px;
  width: 200px;
  height: 200px;
  background: radial-gradient(circle, rgba(147, 197, 253, 0.2), transparent 68%);
}

.page-hero::after {
  left: -60px;
  bottom: -100px;
  width: 220px;
  height: 220px;
  background: radial-gradient(circle, rgba(37, 99, 235, 0.24), transparent 70%);
}

.hero-main {
  position: relative;
  z-index: 1;
}

.hero-main h2 {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  letter-spacing: 0.6px;
}

.hero-main p {
  margin: 7px 0 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.78);
}

.hero-pills {
  position: relative;
  z-index: 1;
  display: flex;
  gap: 12px;
}

.hero-pill {
  min-width: 92px;
  padding: 10px 16px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.22);
  backdrop-filter: blur(6px);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pill-num {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.pill-label {
  font-size: 11.5px;
  color: rgba(255, 255, 255, 0.72);
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: var(--shadow-xs);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 26px rgba(15, 43, 78, 0.08);
}

.stat-icon {
  width: 46px;
  height: 46px;
  border-radius: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 21px;
  flex-shrink: 0;
}

.stat-icon.blue {
  color: #174a86;
  background: linear-gradient(135deg, #e4effc, #cfe2f7);
}

.stat-icon.indigo {
  color: #1d5ba0;
  background: linear-gradient(135deg, #e8f1fb, #d5e6f8);
}

.stat-icon.steel {
  color: #2f6d9e;
  background: linear-gradient(135deg, #eaf3f9, #d9eaf4);
}

.stat-icon.amber {
  color: #b45309;
  background: linear-gradient(135deg, #fdf3e2, #fbe7c8);
}

.stat-meta {
  min-width: 0;
}

.stat-num {
  font-size: 23px;
  font-weight: 700;
  color: var(--ink-900);
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

.stat-label {
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--ink-500);
}

.stat-bars {
  margin-left: auto;
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 32px;
  opacity: 0.55;
}

.stat-bars i {
  display: block;
  width: 5px;
  border-radius: 3px;
  background: linear-gradient(180deg, #5e93c9, #c8dcf0);
}

.class-strip {
  display: flex;
  align-items: center;
  gap: 22px;
  padding: 14px 20px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: var(--shadow-xs);
}

.strip-left {
  flex-shrink: 0;
  min-width: 150px;
  padding-right: 20px;
  border-right: 1px solid var(--line-soft);
}

.strip-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink-900);
}

.strip-title .el-icon {
  color: var(--brand-accent);
}

.strip-sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--ink-400);
}

.class-chips {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.class-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 11px;
  border-radius: 999px;
  background: #f2f7fc;
  border: 1px solid #e1ecf7;
  font-size: 12.5px;
  color: #31567d;
}

.chip-count {
  font-size: 11.5px;
  font-weight: 700;
  color: #174a86;
  background: #fff;
  border-radius: 999px;
  padding: 1px 7px;
}

.chip-empty {
  font-size: 12.5px;
  color: var(--ink-400);
}

.main-card {
  border-radius: 14px;
  border: 1px solid var(--line);
}

@media (max-width: 1100px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .page-hero {
    flex-direction: column;
    align-items: flex-start;
  }

  .stat-grid {
    grid-template-columns: 1fr;
  }

  .class-strip {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }

  .strip-left {
    border-right: none;
    padding-right: 0;
  }
}
</style>
