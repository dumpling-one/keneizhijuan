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
          <div class="summary-progress">
            <i :style="{ width: earnedPercent + '%' }"></i>
          </div>
        </el-card>
      </el-col>
      <el-col :xs="24" :sm="8">
        <el-card shadow="never" class="summary-card">
          <div class="summary-label">考前练习次数</div>
          <div class="summary-value">{{ data.practice_count }}</div>
          <div class="summary-hint">每一次练习都在靠近新徽章</div>
        </el-card>
      </el-col>
      <el-col :xs="24" :sm="8">
        <el-card shadow="never" class="summary-card">
          <div class="summary-label">练习最高分</div>
          <div class="summary-value">{{ data.best_score }}</div>
          <div class="summary-hint">90 分可获「优秀练习生」，100 分获「满分学霸」</div>
        </el-card>
      </el-col>
    </el-row>

    <div v-loading="loading" class="badge-groups">
      <section v-for="group in groups" :key="group.key" class="badge-group">
        <div class="group-head">
          <span class="group-dot" :class="group.key"></span>
          <span class="group-name">{{ group.name }}</span>
          <span class="group-count">{{ group.earnedCount }} / {{ group.items.length }}</span>
          <span class="group-desc">{{ group.desc }}</span>
        </div>
        <el-row :gutter="16">
          <el-col
            v-for="badge in group.items"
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
              <div v-if="!badge.earned && progressOf(badge)" class="badge-progress">
                <div class="bar">
                  <i :style="{ width: progressOf(badge).percent + '%', background: badge.color }"></i>
                </div>
                <span class="bar-text">{{ progressOf(badge).label }}</span>
              </div>
            </el-card>
          </el-col>
        </el-row>
      </section>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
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

// 徽章分档：按成长阶段分组展示，避免徽章墙一眼看去层次不清
const TIERS = [
  {
    key: 'start',
    name: '练习起步',
    desc: '坚持完成考前练习即可点亮',
    codes: ['first_practice', 'practice_3', 'practice_10']
  },
  {
    key: 'high',
    name: '高分进阶',
    desc: '单次练习冲击高分才能点亮',
    codes: ['practice_excellent', 'practice_perfect']
  },
  {
    key: 'mile',
    name: '考试里程碑',
    desc: '达标与终结考试的关键节点',
    codes: ['pre_test_pass', 'final_unlock', 'final_pass']
  }
]

const earnedPercent = computed(() =>
  data.value.total_count
    ? Math.round(data.value.earned_count / data.value.total_count * 100)
    : 0
)

const groups = computed(() =>
  TIERS.map(tier => {
    const items = tier.codes
      .map(code => data.value.badges.find(b => b.code === code))
      .filter(Boolean)
    return {
      ...tier,
      items,
      earnedCount: items.filter(b => b.earned).length
    }
  }).filter(g => g.items.length)
)

// 未获得徽章的进度提示：次数类与分数类给出量化进度，其余只做说明
function progressOf(badge) {
  const count = Number(data.value.practice_count) || 0
  const best = Number(data.value.best_score) || 0
  const make = (cur, target, unit) => ({
    percent: Math.min(100, Math.round(cur / target * 100)),
    label: `已完成 ${Math.min(cur, target)} / ${target}${unit}`
  })
  switch (badge.code) {
    case 'first_practice': return make(count, 1, ' 次')
    case 'practice_3': return make(count, 3, ' 次')
    case 'practice_10': return make(count, 10, ' 次')
    case 'practice_excellent':
      return { percent: Math.min(100, Math.round(best / 90 * 100)), label: `当前最高 ${best} / 90 分` }
    case 'practice_perfect':
      return { percent: Math.min(100, Math.round(best / 100 * 100)), label: `当前最高 ${best} / 100 分` }
    default: return null
  }
}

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

.summary-progress {
  height: 8px;
  margin-top: 12px;
  border-radius: 6px;
  background: rgba(63, 142, 240, 0.13);
  overflow: hidden;
}

.summary-progress i {
  display: block;
  height: 100%;
  border-radius: 6px;
  background: linear-gradient(90deg, #8fc0f9, #3f8ef0);
  transition: width 0.6s ease;
}

.summary-hint {
  margin-top: 8px;
  font-size: 11px;
  color: #a3b6c9;
  line-height: 1.6;
}

.badge-groups {
  min-height: 200px;
}

.badge-group {
  margin-bottom: 22px;
}

.group-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.group-dot {
  width: 6px;
  height: 16px;
  border-radius: 4px;
  background: linear-gradient(180deg, #6fb1f8, #3f8ef0);
}

.group-dot.high {
  background: linear-gradient(180deg, #f7c46c, #e6a23c);
}

.group-dot.mile {
  background: linear-gradient(180deg, #6ee0c6, #17a689);
}

.group-name {
  font-size: 15px;
  font-weight: 600;
  color: #1c3d63;
}

.group-count {
  font-size: 12px;
  color: #3f8ef0;
  background: #eaf3fe;
  border-radius: 10px;
  padding: 1px 8px;
}

.group-desc {
  font-size: 12px;
  color: #a3b6c9;
}

.badge-progress {
  margin-top: 10px;
  text-align: left;
}

.badge-progress .bar {
  height: 6px;
  border-radius: 4px;
  background: #e8eef6;
  overflow: hidden;
}

.badge-progress .bar i {
  display: block;
  height: 100%;
  border-radius: 4px;
  opacity: 0.55;
  transition: width 0.6s ease;
}

.badge-progress .bar-text {
  display: block;
  margin-top: 6px;
  font-size: 11px;
  color: #9aacbd;
  text-align: center;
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
