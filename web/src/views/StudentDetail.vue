<template>
  <div class="student-detail">
    <!-- 返回 -->
    <div class="back-bar">
      <el-button :icon="ArrowLeft" @click="$router.back()">返回</el-button>
    </div>

    <el-row :gutter="16">
      <!-- 左侧：学生信息+成绩概览 -->
      <el-col :xs="24" :md="9">
        <!-- 学生信息卡 -->
        <el-card shadow="never" class="student-card">
          <div class="student-profile">
            <el-avatar :size="64" style="background:#1d5ba0">
              {{ student.name?.charAt(0) || 'U' }}
            </el-avatar>
            <div class="profile-info">
              <div class="profile-name">{{ student.name || '--' }}</div>
              <div class="profile-meta">
                <el-tag size="small" type="info">{{ student.account }}</el-tag>
                <el-tag size="small" type="success">{{ student.course_name || '课程' }}</el-tag>
              </div>
            </div>
          </div>

          <el-divider />

          <div class="permission-row">
            <span class="permission-label">终结性考试</span>
            <el-tag v-if="student.final_unlocked" type="success" size="small">已解锁</el-tag>
            <el-tag v-else type="danger" size="small">未解锁</el-tag>
          </div>
        </el-card>

        <!-- 成绩概览 -->
        <el-card shadow="never" class="score-card">
          <template #header>
            <div class="card-header">成绩概览</div>
          </template>
          <div class="score-grid">
            <div class="score-item">
              <div class="score-value score-danger">{{ student.pretest_score ?? '--' }}</div>
              <div class="score-label">摸底分</div>
            </div>
            <div class="score-item">
              <div class="score-value score-good">{{ student.final_score ?? '--' }}</div>
              <div class="score-label">终结分</div>
            </div>
            <div class="score-item">
              <div class="score-value score-warning">{{ student.practice_count ?? 0 }}</div>
              <div class="score-label">补练次数</div>
            </div>
            <div class="score-item">
              <div class="score-value">{{ student.avg_practice_score ?? '--' }}</div>
              <div class="score-label">平均补练分</div>
            </div>
          </div>
        </el-card>

        <!-- 薄弱知识点 -->
        <el-card shadow="never" class="weak-card">
          <template #header>
            <div class="card-header">薄弱知识点</div>
          </template>
          <div v-if="weakPoints.length" class="weak-list">
            <el-tag
              v-for="p in weakPoints"
              :key="p.name"
              type="danger"
              effect="plain"
              class="weak-tag"
            >
              {{ p.name }}
            </el-tag>
          </div>
          <el-empty v-else :image-size="60" description="暂无薄弱点" />
        </el-card>
      </el-col>

      <!-- 右侧：历史试卷列表 -->
      <el-col :xs="24" :md="15">
        <el-card shadow="never" class="history-card">
          <template #header>
            <div class="card-header">历史试卷记录</div>
          </template>
          <el-table :data="papers" border stripe style="border-radius:8px;overflow:hidden">
            <el-table-column label="序号" type="index" width="60" />
            <el-table-column prop="title" label="试卷名称" min-width="200" />
            <el-table-column label="类型" width="120">
              <template #default="{ row }">
                <el-tag size="small" :type="paperTypeColor(row.paper_type)">{{ paperTypeLabel(row.paper_type) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="score" label="得分" width="100" align="center">
              <template #default="{ row }">
                <span :class="scoreClass(row.score)">{{ row.score ?? '--' }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="submit_time" label="提交时间" width="180">
              <template #default="{ row }">{{ formatDateTime(row.submit_time) }}</template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft } from '@element-plus/icons-vue'
import { getStudentStats } from '@/api/stats'
import { formatDateTime } from '@/utils/datetime'

const route = useRoute()
const studentId = route.params.id

const student = ref({})
const weakPoints = ref([])
const papers = ref([])

function paperTypeLabel(t) {
  return { pre_test: '摸底卷', practice: '补练卷', final_test: '终结卷' }[t] || t
}
function paperTypeColor(t) {
  return { pre_test: 'info', practice: 'warning', final_test: 'danger' }[t] || 'primary'
}
function scoreClass(s) {
  if (s == null) return ''
  if (s < 60) return 'score-danger'
  if (s < 80) return 'score-warning'
  return 'score-good'
}

async function loadData() {
  const stats = await getStudentStats(studentId).catch(() => ({}))
  const base = stats?.student || {}
  const records = Array.isArray(stats?.records) ? stats.records : []
  const preTest = records.find(r => r.paper_type === 'pre_test')
  const finalTest = records.find(r => r.paper_type === 'final_test')
  const practice = records.filter(r => r.paper_type === 'practice')
  const practiceScores = practice.map(p => Number(p.score)).filter(n => !isNaN(n))

  student.value = {
    ...base,
    pretest_score: preTest?.score ?? null,
    final_score: finalTest?.score ?? null,
    practice_count: practice.length,
    avg_practice_score: practiceScores.length
      ? (practiceScores.reduce((a, b) => a + b, 0) / practiceScores.length).toFixed(1)
      : null,
    final_unlocked: !!preTest && Number(preTest.score) >= 60
  }
  weakPoints.value = stats?.weak_knowledge_points || []
  papers.value = records
}

onMounted(loadData)
</script>

<style scoped>
.back-bar {
  margin-bottom: 14px;
}

.student-card, .score-card, .weak-card, .history-card {
  border-radius: 12px;
  border: none;
  margin-bottom: 16px;
}

.student-profile {
  display: flex;
  gap: 14px;
  align-items: center;
}

.profile-name {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 6px;
}

.profile-meta {
  display: flex;
  gap: 6px;
}

.permission-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.permission-label {
  font-size: 13px;
  color: #606266;
}

.card-header {
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}

.score-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.score-item {
  background: #f5f8ff;
  border-radius: 10px;
  padding: 14px;
  text-align: center;
}

.score-value {
  font-size: 24px;
  font-weight: 700;
  color: #303133;
}

.score-label {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}

.score-danger { color: #f56c6c !important; }
.score-warning { color: #e6a23c !important; }
.score-good { color: #67c23a !important; }

.weak-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.weak-tag {
  border: 1px solid #f56c6c;
}
</style>
