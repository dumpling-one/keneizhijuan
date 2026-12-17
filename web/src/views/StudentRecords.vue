﻿<template>
  <div class="student-records">
    <div class="page-head">
      <div>
        <h2>我的成绩</h2>
        <p v-if="course">{{ course.course_name }} · {{ course.teacher_name || '未设置教师' }}</p>
        <p v-else>还没有选择课程</p>
      </div>
      <el-button :icon="Refresh" :loading="loading" @click="handleRefresh">刷新</el-button>
    </div>

    <el-empty v-if="!course" description="请先加入或选择一门课程">
      <el-button type="primary" @click="$router.push('/student/courses')">去我的课程</el-button>
      <el-button style="margin-left: 8px" @click="handleRefresh">刷新课程</el-button>
    </el-empty>

    <template v-else>
      <el-row :gutter="16" class="summary-row">
        <el-col :xs="24" :sm="8">
          <el-card shadow="never" class="summary-card">
            <div class="summary-label">答题次数</div>
            <div class="summary-value">{{ records.length }}</div>
          </el-card>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-card shadow="never" class="summary-card">
            <div class="summary-label">最高分</div>
            <div class="summary-value">{{ maxScore }}</div>
          </el-card>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-card shadow="never" class="summary-card">
            <div class="summary-label">通过次数</div>
            <div class="summary-value">{{ passCount }}</div>
          </el-card>
        </el-col>
      </el-row>

      <el-card shadow="never" class="table-card">
        <el-table :data="records" v-loading="loading" empty-text="暂无答题记录">
          <el-table-column prop="title" label="试卷" min-width="200" />
          <el-table-column label="类型" width="110">
            <template #default="{ row }">{{ paperTypeText(row.paper_type) }}</template>
          </el-table-column>
          <el-table-column prop="score" label="得分" width="90" />
          <el-table-column label="结果" width="100">
            <template #default="{ row }">
              <el-tag size="small" :type="row.is_pass ? 'success' : 'danger'">
                {{ row.is_pass ? '通过' : '未通过' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="批阅状态" width="116" align="center">
            <template #default="{ row }">
              <el-tooltip
                :content="row.review_status === 'confirmed' ? '老师已核验，成绩已生效并计入排名' : '等待老师核验，暂不计入排名与统计'"
                placement="top"
              >
                <el-tag size="small" round effect="plain" :type="row.review_status === 'confirmed' ? 'success' : 'warning'">
                  {{ row.review_status === 'confirmed' ? '已生效' : '待核验' }}
                </el-tag>
              </el-tooltip>
            </template>
          </el-table-column>
          <el-table-column prop="submit_time" label="提交时间" width="180">
            <template #default="{ row }">{{ formatDateTime(row.submit_time) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="170" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openRecord(row)">查看要点</el-button>
              <el-button
                link
                type="warning"
                @click="openReviewer(row)"
              >AI 考官复盘</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-card>
    </template>

    <!-- 答卷要点详情 -->
    <el-dialog v-model="detailVisible" width="720px" top="8vh" destroy-on-close>
      <template #header>
        <div class="rec-dialog-head">
          <div class="rec-dialog-title">{{ detail?.title || '答卷详情' }}</div>
          <div class="rec-dialog-meta" v-if="detail">
            <span class="rec-score">{{ detail.score }} 分</span>
            <el-tag size="small" :type="detail.is_pass ? 'success' : 'danger'">
              {{ detail.is_pass ? '通过' : '未通过' }}
            </el-tag>
            <span class="rec-type">{{ paperTypeText(detail.paper_type) }}</span>
            <el-tag size="small" round effect="plain" :type="detail.review_status === 'confirmed' ? 'success' : 'warning'">
              {{ detail.review_status === 'confirmed' ? '成绩已生效' : '待老师核验' }}
            </el-tag>
          </div>
        </div>
      </template>

      <div v-loading="detailLoading" class="rec-body">
        <div v-if="points.length" class="rec-points">
          <div class="rp-head">
            <span>评分要点</span>
            <span class="rp-sum">命中 {{ hitCount }} / {{ points.length }} 条</span>
          </div>
          <div v-for="(p, i) in points" :key="i" :class="['rp-row', p.status]">
            <span class="rp-dot"></span>
            <div class="rp-main">
              <div class="rp-text">{{ p.point }}</div>
              <div class="rp-meta">
                <span class="rp-status">{{ statusLabel(p.status) }}</span>
                <span v-if="p.status !== 'hit' && p.error_type"> · 错因：{{ p.error_type }}</span>
                <span v-if="p.comment"> · {{ p.comment }}</span>
              </div>
            </div>
            <span class="rp-score">{{ p.got_score }}/{{ p.full_score }}</span>
          </div>
          <div class="rp-tip">要点由 AI 依据评分标准逐条判断，老师核验后成绩生效并计入正式排名</div>
        </div>
        <el-empty v-else description="本次答卷暂无要点批阅结果" :image-size="70" />
      </div>

      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
        <el-button type="warning" plain @click="startReviewerFromDetail">
          进入 AI 考官复盘
        </el-button>
      </template>
    </el-dialog>

    <ReviewerChat
      v-model="reviewerVisible"
      :record-id="reviewerRecord?.id"
      :paper-title="reviewerRecord?.title || ''"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { getAnswerRecords, getAnswerRecord } from '@/api/answer'
import { formatDateTime } from '@/utils/datetime'
import ReviewerChat from '@/components/ReviewerChat.vue'
import {
  studentCourseId, studentCourses, currentStudentCourse, loadStudentCourses
} from '@/utils/studentCourse'

const course = computed(() => currentStudentCourse())
const records = ref([])
const loading = ref(false)

const maxScore = computed(() => {
  if (!records.value.length) return 0
  return Math.max(...records.value.map(r => Number(r.score) || 0))
})
const passCount = computed(() => records.value.filter(r => r.is_pass).length)

function paperTypeText(type) {
  return { pre_test: '摸底卷', practice: '定向补练', final_test: '终结考试', daily_practice: '考前练习' }[type] || type
}
function statusLabel(status) {
  return status === 'hit' ? '已命中' : status === 'partial' ? '部分命中' : '未命中'
}

async function loadRecords() {
  if (!studentCourseId.value) {
    records.value = []
    return
  }
  loading.value = true
  try {
    const list = await getAnswerRecords({ course_id: studentCourseId.value })
    records.value = Array.isArray(list) ? list : []
  } finally {
    loading.value = false
  }
}

// ===== 答卷要点详情 =====
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref(null)

const points = computed(() => {
  try {
    const feedback = JSON.parse(detail.value?.ai_feedback || '{}')
    return Array.isArray(feedback.points) ? feedback.points : []
  } catch (_) {
    return []
  }
})
const hitCount = computed(() => points.value.filter(p => p.status === 'hit').length)
const hasMissed = computed(() => points.value.some(p => p.status !== 'hit'))

function parseRecordPoints(row) {
  try {
    const feedback = JSON.parse(row?.ai_feedback || '{}')
    return Array.isArray(feedback.points) ? feedback.points : []
  } catch (_) {
    return []
  }
}
function rowHasMiss(row) {
  return parseRecordPoints(row).some(p => p.status !== 'hit')
}

async function openRecord(row) {
  detailVisible.value = true
  detailLoading.value = true
  detail.value = row
  try {
    const full = await getAnswerRecord(row.id)
    if (full) detail.value = { ...row, ...full }
  } catch (e) {
    ElMessage.error('加载答卷详情失败')
  } finally {
    detailLoading.value = false
  }
}

// ===== AI 考官复盘 =====
const reviewerVisible = ref(false)
const reviewerRecord = ref(null)

function openReviewer(row) {
  reviewerRecord.value = row
  reviewerVisible.value = true
}

function startReviewerFromDetail() {
  reviewerRecord.value = detail.value
  detailVisible.value = false
  reviewerVisible.value = true
}

watch(
  [studentCourseId, () => studentCourses.value.length],
  () => {
    if (studentCourseId.value) loadRecords()
  },
  { immediate: true }
)

// 重新同步课程，避免刚加入课程时仍提示未加入
async function handleRefresh() {
  await loadStudentCourses()
  await loadRecords()
}

onMounted(loadStudentCourses)
</script>

<style scoped>
.page-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  margin-bottom: 16px;
}

.page-head h2 {
  margin: 0;
  font-size: 22px;
  color: #1c3d63;
}

.page-head p {
  margin: 6px 0 0;
  font-size: 13px;
  color: #7a90a8;
}

.summary-row {
  margin-bottom: 16px;
}

.summary-card {
  border: none;
  border-radius: 14px;
  background: linear-gradient(135deg, #ffffff, #f2f8ff);
}

.summary-label {
  font-size: 13px;
  color: #7a90a8;
}

.summary-value {
  font-size: 28px;
  font-weight: 700;
  color: #3f8ef0;
  margin-top: 6px;
}

.table-card {
  border: none;
  border-radius: 14px;
}

.rec-dialog-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.rec-dialog-title {
  font-size: 17px;
  font-weight: 700;
  color: #1c3d63;
}
.rec-dialog-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12.5px;
  color: #8197b0;
}
.rec-score {
  font-size: 26px;
  font-weight: 800;
  color: #3f8ef0;
}
.rec-body {
  max-height: 58vh;
  overflow-y: auto;
}
.rec-points {
  padding: 14px 16px;
  border-radius: 12px;
  background: #f7fafd;
  border: 1px solid #e3ecf5;
}
.rp-head {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  font-weight: 700;
  color: #1c3d63;
  margin-bottom: 10px;
}
.rp-sum {
  font-size: 12px;
  font-weight: 500;
  color: #8ba3bd;
}
.rp-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 8px;
  background: #fff;
  border-left: 3px solid #ccd8e5;
}
.rp-row + .rp-row {
  margin-top: 8px;
}
.rp-row.hit { border-left-color: #67c23a; }
.rp-row.partial { border-left-color: #e6a23c; }
.rp-row.miss { border-left-color: #f56c6c; }
.rp-dot {
  width: 7px;
  height: 7px;
  margin-top: 7px;
  border-radius: 50%;
  background: #c7d3e0;
  flex: none;
}
.rp-row.hit .rp-dot { background: #67c23a; }
.rp-row.partial .rp-dot { background: #e6a23c; }
.rp-row.miss .rp-dot { background: #f56c6c; }
.rp-main { flex: 1; min-width: 0; }
.rp-text {
  font-size: 13.5px;
  color: #22354a;
  line-height: 1.6;
}
.rp-meta {
  margin-top: 4px;
  font-size: 12px;
  color: #8ba3bd;
  line-height: 1.6;
}
.rp-status { color: #55708c; }
.rp-score {
  flex: none;
  font-size: 12.5px;
  font-weight: 600;
  color: #2f6fd0;
}
.rp-tip {
  margin-top: 12px;
  font-size: 12px;
  color: #9aabbb;
  text-align: center;
}
</style>
