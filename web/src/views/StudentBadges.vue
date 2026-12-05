<template>
  <div class="student-badges">
    <div class="page-head">
      <div>
        <h2>徽章中心</h2>
        <p>通过考前练习和阶段考试收集徽章，记录你的学习成长。</p>
      </div>
      <el-button type="primary" :icon="MagicStick" @click="$router.push('/student/exams')">去做考前练习</el-button>
    </div>

    <el-row :gutter="16" class="summary-row">
      <el-col :xs="24" :sm="8">
        <el-card shadow="never" class="summary-card">
          <div class="summary-label">已获得徽章</div>
          <div class="summary-value">{{ data.earned_count }}<span class="summary-total"> / {{ data.total_count }}</span></div>
        </el-card>
      </el-col>
      <el-col :xs="24" :sm="8">
        <el-card shadow="never" class="summary-card">
          <div class="summary-label">考前练习次数</div>
          <div class="summary-value">{{ data.practice_count }}</div>
        </el-card>
      </el-col>
      <el-col :xs="24" :sm="8">
        <el-card shadow="never" class="summary-card">
          <div class="summary-label">练习最高分</div>
          <div class="summary-value">{{ data.best_score }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16" v-loading="loading">
      <el-col
        v-for="badge in data.badges"
        :key="badge.code"
        :xs="24" :sm="12" :md="8" :lg="6"
      >
        <el-card shadow="hover" :class="['badge-card', badge.earned ? 'earned' : 'locked']">
          <div
            class="badge-icon"
            :style="badge.earned ? { background: badge.color } : {}"
          >
            <span v-if="badge.earned">{{ badge.icon }}</span>
            <el-icon v-else><Lock /></el-icon>
          </div>
          <div class="badge-name">{{ badge.name }}</div>
          <div class="badge-desc">{{ badge.description }}</div>
          <div class="badge-footer">
            <el-tag v-if="badge.earned" size="small" type="success" effect="light">已获得</el-tag>
            <el-tag v-else size="small" type="info" effect="plain">未获得</el-tag>
            <span v-if="badge.earned" class="earn-time">{{ formatTime(badge.earn_time) }}</span>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { Lock, MagicStick } from '@element-plus/icons-vue'
import { getMyBadges } from '@/api/badge'

const loading = ref(false)
const data = ref({
  badges: [],
  earned_count: 0,
  total_count: 0,
  practice_count: 0,
  best_score: 0
})

function formatTime(time) {
  if (!time) return ''
  const d = new Date(time)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function loadBadges() {
  loading.value = true
  try {
    const res = await getMyBadges()
    data.value = { ...data.value, ...res }
  } finally {
    loading.value = false
  }
}

onMounted(loadBadges)
</script>

<style scoped>
.student-badges {
  max-width: 1180px;
  margin: 0 auto;
}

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
  margin-bottom: 18px;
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

.summary-total {
  font-size: 14px;
  color: #8aa2ba;
  font-weight: 400;
}

.badge-card {
  border: none;
  border-radius: 16px;
  margin-bottom: 16px;
  text-align: center;
  min-height: 205px;
}

.badge-card.earned {
  background: linear-gradient(160deg, #fffdf5, #ffffff);
  box-shadow: 0 8px 20px rgba(212, 160, 23, 0.12);
}

.badge-card.locked {
  background: #f7f9fc;
}

.badge-icon {
  width: 58px;
  height: 58px;
  margin: 4px auto 12px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  font-weight: 700;
  color: #fff;
  background: #c3ccd8;
  box-shadow: 0 6px 14px rgba(63, 142, 240, 0.15);
}

.badge-card.locked .badge-icon {
  color: #8a97a8;
  box-shadow: none;
}

.badge-name {
  font-size: 16px;
  font-weight: 600;
  color: #1c3d63;
}

.badge-card.locked .badge-name {
  color: #8a97a8;
}

.badge-desc {
  margin-top: 8px;
  font-size: 12px;
  color: #8aa2ba;
  line-height: 1.6;
  min-height: 38px;
}

.badge-footer {
  margin-top: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.earn-time {
  font-size: 11px;
  color: #a8b8c8;
}
</style>
