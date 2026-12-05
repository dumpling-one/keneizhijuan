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
          <el-table-column prop="submit_time" label="提交时间" width="180">
            <template #default="{ row }">{{ formatDateTime(row.submit_time) }}</template>
          </el-table-column>
        </el-table>
      </el-card>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { getAnswerRecords } from '@/api/answer'
import { formatDateTime } from '@/utils/datetime'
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
</style>
