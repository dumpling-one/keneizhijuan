<template>
  <div class="wrong-page">
    <!-- 顶部概览 -->
    <div class="hero">
      <div class="hero-main">
        <div class="hero-icon">
          <el-icon><Notebook /></el-icon>
        </div>
        <div class="hero-text">
          <h2>错题整理</h2>
          <p>把每一道错题讲透 · AI 逐项解析，真正弄懂为止</p>
        </div>
      </div>
      <div class="hero-stats">
        <div class="stat">
          <span class="num">{{ stats.total }}</span>
          <span class="label">错题总数</span>
        </div>
        <div class="stat">
          <span class="num">{{ stats.papers }}</span>
          <span class="label">涉及试卷</span>
        </div>
        <div class="stat">
          <span class="num">{{ stats.analyzed }}</span>
          <span class="label">已解析</span>
        </div>
      </div>
    </div>

    <!-- 来源筛选 -->
    <div class="filter-bar">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="filter-chip"
        :class="{ active: filter === t.key }"
        @click="filter = t.key"
      >
        <span>{{ t.label }}</span>
        <span class="chip-count">{{ t.count }}</span>
      </button>
    </div>

    <div v-loading="loading" class="content-body">
      <el-empty
        v-if="!loading && !filteredGroups.length"
        :description="groups.length ? '该来源下暂无错题' : '太棒了！当前课程暂时没有错题'"
        :image-size="110"
      />

      <div v-else class="paper-list">
        <section v-for="g in filteredGroups" :key="g.record_id" class="paper-card">
          <header class="paper-head">
            <div class="paper-head-left">
              <el-tag :type="paperMeta(g.paper_type).type" effect="light" round>
                {{ paperMeta(g.paper_type).label }}
              </el-tag>
              <span class="paper-title">{{ g.paper_title }}</span>
              <span class="paper-meta">
                {{ g.questions.length }} 道错题 · 提交于 {{ formatDateTime(g.submit_time) }}
              </span>
            </div>
            <span class="paper-score">得分 <b>{{ g.record_score }}</b></span>
          </header>

          <div class="q-list">
            <article v-for="(q, idx) in g.questions" :key="q.id" class="q-card">
              <div class="q-body">
                <div class="q-head">
                  <span class="q-index">{{ idx + 1 }}</span>
                  <el-tag size="small" effect="plain" :type="qTypeMeta(q.question_type).type">
                    {{ qTypeMeta(q.question_type).label }}
                  </el-tag>
                  <span class="q-score">得分 {{ q.score }}/{{ q.max_score }}</span>
                </div>

                <div class="q-title">{{ q.title }}</div>

                <div v-if="q.options.length" class="q-options">
                  <div
                    v-for="o in q.options"
                    :key="o.key"
                    class="q-option"
                    :class="optionClass(q, o.key)"
                  >
                    <span class="opt-key">{{ o.key }}</span>
                    <span class="opt-text">{{ o.text }}</span>
                    <span v-if="isCorrectKey(q, o.key)" class="opt-flag correct">正确</span>
                    <span v-else-if="isStudentKey(q, o.key)" class="opt-flag wrong">你的选择</span>
                  </div>
                </div>

                <div v-if="q.question_type !== 'code'" class="answer-row">
                  <span class="your">你的答案：<b :class="{ wrong: isAnswerWrong(q) }">{{ displayChoice(q.student_answer) }}</b></span>
                  <span class="right">正确答案：<b>{{ displayChoice(q.answer) }}</b></span>
                </div>

                <div v-else class="code-compare">
                  <div class="code-block">
                    <div class="code-caption">你的作答</div>
                    <pre>{{ q.student_answer || '（未作答）' }}</pre>
                  </div>
                  <div class="code-block answer">
                    <div class="code-caption">参考答案</div>
                    <pre>{{ q.answer || '（无标准答案）' }}</pre>
                  </div>
                </div>
              </div>

              <aside class="q-side">
                <el-button
                  type="primary"
                  round
                  :loading="analyzingKey === qKey(g, q)"
                  :disabled="!!analysisMap[qKey(g, q)]"
                  @click="handleAnalyze(g, q)"
                >
                  <el-icon class="btn-icon"><MagicStick /></el-icon>
                  {{ analysisMap[qKey(g, q)] ? '已解析' : 'AI 解析' }}
                </el-button>
              </aside>

              <transition name="expand">
                <div v-if="analysisMap[qKey(g, q)]" class="analysis-panel">
                  <div class="analysis-head">
                    <el-icon><MagicStick /></el-icon>
                    <span>AI 错题解析</span>
                    <el-tag v-if="analysisMap[qKey(g, q)].fallback" size="small" type="warning" effect="light">AI 暂不可用，展示简析</el-tag>
                  </div>

                  <p v-if="analysisMap[qKey(g, q)].summary" class="analysis-summary">
                    {{ analysisMap[qKey(g, q)].summary }}
                  </p>

                  <div v-if="analysisMap[qKey(g, q)].options.length" class="analysis-block">
                    <div class="block-title">选项解析</div>
                    <div
                      v-for="o in analysisMap[qKey(g, q)].options"
                      :key="o.key"
                      class="option-analysis"
                      :class="{ correct: o.is_correct }"
                    >
                      <span class="oa-key">{{ o.key }}</span>
                      <span class="oa-reason">{{ o.reason }}</span>
                    </div>
                  </div>

                  <div v-if="analysisMap[qKey(g, q)].approach.length" class="analysis-block">
                    <div class="block-title">解题思路</div>
                    <ol class="approach-list">
                      <li v-for="(s, i) in analysisMap[qKey(g, q)].approach" :key="i">{{ s }}</li>
                    </ol>
                  </div>

                  <div v-if="analysisMap[qKey(g, q)].reference" class="analysis-block">
                    <div class="block-title">参考答案要点</div>
                    <pre class="reference-block">{{ analysisMap[qKey(g, q)].reference }}</pre>
                  </div>

                  <div v-if="analysisMap[qKey(g, q)].pitfalls.length" class="analysis-block">
                    <div class="block-title">易错点</div>
                    <div class="tag-list">
                      <el-tag v-for="(p, i) in analysisMap[qKey(g, q)].pitfalls" :key="i" type="warning" effect="light" round>
                        {{ p }}
                      </el-tag>
                    </div>
                  </div>

                  <div v-if="analysisMap[qKey(g, q)].knowledge_points.length" class="analysis-block">
                    <div class="block-title">涉及知识点</div>
                    <div class="tag-list">
                      <el-tag v-for="(k, i) in analysisMap[qKey(g, q)].knowledge_points" :key="i" type="primary" effect="plain" round>
                        {{ k }}
                      </el-tag>
                    </div>
                  </div>
                </div>
              </transition>
            </article>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Notebook, MagicStick } from '@element-plus/icons-vue'
import { studentCourseId, loadStudentCourses } from '@/utils/studentCourse'
import { getWrongList, analyzeWrongQuestion } from '@/api/wrong'
import { formatDateTime } from '@/utils/datetime'

const loading = ref(false)
const groups = ref([])
const counts = ref({})
const filter = ref('all')
const analyzingKey = ref('')
const analysisMap = ref({})

const tabs = computed(() => [
  { key: 'all', label: '全部错题', count: counts.value.all || 0 },
  { key: 'daily_practice', label: '考前练习', count: counts.value.daily_practice || 0 },
  { key: 'pre_test', label: '摸底模拟', count: counts.value.pre_test || 0 },
  { key: 'practice', label: '定向补练', count: counts.value.practice || 0 },
  { key: 'final_test', label: '终结性考试', count: counts.value.final_test || 0 }
])

const filteredGroups = computed(() =>
  filter.value === 'all' ? groups.value : groups.value.filter(g => g.paper_type === filter.value)
)

const stats = computed(() => ({
  total: counts.value.all || 0,
  papers: groups.value.length,
  analyzed: Object.keys(analysisMap.value).length
}))

function paperMeta(type) {
  return {
    daily_practice: { label: '考前练习', type: 'info' },
    pre_test: { label: '摸底模拟', type: 'primary' },
    practice: { label: 'AI 定向补练', type: 'warning' },
    final_test: { label: '终结性考试', type: 'danger' }
  }[type] || { label: '试卷', type: 'info' }
}

function qTypeMeta(type) {
  return {
    single: { label: '单选题', type: 'primary' },
    multi: { label: '多选题', type: 'warning' },
    code: { label: '编程题', type: 'success' },
    fill: { label: '程序填空题', type: 'info' },
    fix: { label: '程序改错题', type: 'info' }
  }[type] || { label: type, type: 'info' }
}

function qKey(g, q) {
  return `${g.record_id}-${q.id}`
}

function splitKeys(value) {
  return String(value || '')
    .split(',')
    .map(s => s.trim().toUpperCase())
    .filter(Boolean)
}

function isCorrectKey(q, key) {
  return splitKeys(q.answer).includes(key)
}

function isStudentKey(q, key) {
  return splitKeys(q.student_answer).includes(key)
}

function optionClass(q, key) {
  const correct = isCorrectKey(q, key)
  const chosen = isStudentKey(q, key)
  return {
    'is-correct': correct,
    'is-chosen': chosen,
    'is-chosen-wrong': chosen && !correct
  }
}

function displayChoice(value) {
  if (!value) return '未作答'
  return splitKeys(value).join('、')
}

function isAnswerWrong(q) {
  return splitKeys(q.student_answer).sort().join(',') !== splitKeys(q.answer).sort().join(',')
}

async function loadData() {
  if (!studentCourseId.value) {
    groups.value = []
    counts.value = {}
    return
  }
  loading.value = true
  try {
    const data = await getWrongList({ course_id: studentCourseId.value })
    groups.value = Array.isArray(data?.groups) ? data.groups : []
    counts.value = data?.counts || {}
    analysisMap.value = {}
    filter.value = 'all'
  } catch (_) {
    groups.value = []
    counts.value = {}
  } finally {
    loading.value = false
  }
}

async function handleAnalyze(g, q) {
  const key = qKey(g, q)
  if (analysisMap.value[key] || analyzingKey.value) return
  analyzingKey.value = key
  try {
    const data = await analyzeWrongQuestion({ record_id: g.record_id, question_id: q.id })
    analysisMap.value = {
      ...analysisMap.value,
      [key]: { ...(data?.analysis || {}), fallback: !!data?.fallback }
    }
    if (data?.fallback) ElMessage.warning('AI 解析暂时不可用，已展示题目简析')
  } catch (_) {
    // 错误提示已由 request 拦截器统一处理
  } finally {
    analyzingKey.value = ''
  }
}

watch(studentCourseId, (val, old) => {
  if (val && val !== old) loadData()
})

onMounted(() => {
  if (studentCourseId.value) loadData()
  else loadStudentCourses()
})
</script>

<style scoped>
.wrong-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* 顶部概览 */
.hero {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 26px 30px;
  border-radius: 20px;
  background: linear-gradient(120deg, #3f8ef0 0%, #62a5f4 55%, #9ccbfa 100%);
  color: #fff;
  overflow: hidden;
  box-shadow: 0 12px 30px rgba(63, 142, 240, 0.28);
}

.hero::after {
  content: '';
  position: absolute;
  right: -40px;
  top: -60px;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
}

.hero-main {
  display: flex;
  align-items: center;
  gap: 18px;
  position: relative;
  z-index: 1;
}

.hero-icon {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  backdrop-filter: blur(4px);
}

.hero-text h2 {
  margin: 0;
  font-size: 23px;
  letter-spacing: 2px;
}

.hero-text p {
  margin: 6px 0 0;
  font-size: 13px;
  opacity: 0.88;
}

.hero-stats {
  display: flex;
  gap: 30px;
  position: relative;
  z-index: 1;
}

.stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 74px;
}

.stat .num {
  font-size: 30px;
  font-weight: 700;
  line-height: 1.1;
}

.stat .label {
  margin-top: 4px;
  font-size: 12px;
  opacity: 0.85;
}

/* 筛选 */
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border: 1px solid #d7e8fc;
  border-radius: 999px;
  background: #fff;
  color: #3c5c80;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s ease;
}

.filter-chip:hover {
  border-color: #bfd8f2;
  color: #3f8ef0;
  transform: translateY(-1px);
}

.filter-chip.active {
  background: linear-gradient(135deg, #5b9ff5, #3f8ef0);
  border-color: transparent;
  color: #fff;
  box-shadow: 0 6px 16px rgba(63, 142, 240, 0.28);
}

.chip-count {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: rgba(63, 142, 240, 0.1);
  color: #3f8ef0;
  font-size: 12px;
  line-height: 20px;
  text-align: center;
}

.filter-chip.active .chip-count {
  background: rgba(255, 255, 255, 0.25);
  color: #fff;
}

.content-body {
  min-height: 220px;
}

.paper-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* 试卷分组 */
.paper-card {
  background: #fff;
  border: 1px solid #e7f0fb;
  border-radius: 18px;
  padding: 20px 22px;
  box-shadow: 0 6px 20px rgba(63, 142, 240, 0.06);
}

.paper-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding-bottom: 14px;
  margin-bottom: 16px;
  border-bottom: 1px dashed #dbe8fa;
}

.paper-head-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.paper-title {
  font-size: 16px;
  font-weight: 600;
  color: #1c3d63;
}

.paper-meta {
  font-size: 12px;
  color: #8aa4c0;
}

.paper-score {
  font-size: 13px;
  color: #5c7a9c;
}

.paper-score b {
  font-size: 18px;
  color: #3f8ef0;
  margin-left: 2px;
}

/* 题目卡片 */
.q-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.q-card {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 14px;
  padding: 16px 18px;
  border: 1px solid #e8f1fc;
  border-left: 4px solid #f3a33c;
  border-radius: 14px;
  background: #fbfdff;
  transition: box-shadow 0.18s ease, transform 0.18s ease;
}

.q-card:hover {
  box-shadow: 0 8px 22px rgba(63, 142, 240, 0.1);
  transform: translateY(-1px);
}

.q-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.q-index {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  background: linear-gradient(135deg, #ffb85c, #f39a2e);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.q-score {
  font-size: 12px;
  color: #b07830;
  margin-left: auto;
}

.q-title {
  font-size: 14px;
  line-height: 1.7;
  color: #253a52;
  font-weight: 500;
  white-space: pre-wrap;
}

.q-options {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.q-option {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid #edf3fb;
  font-size: 13px;
  color: #40536b;
  line-height: 1.6;
}

.q-option.is-correct {
  background: #f0fbf3;
  border-color: #b7e7c4;
}

.q-option.is-chosen-wrong {
  background: #fff4f4;
  border-color: #f5c2c2;
}

.opt-key {
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #eef4fc;
  color: #3c5c80;
  font-weight: 700;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.q-option.is-correct .opt-key {
  background: #d4f2dc;
  color: #1f8f43;
}

.q-option.is-chosen-wrong .opt-key {
  background: #fbdede;
  color: #c0392b;
}

.opt-text {
  flex: 1;
}

.opt-flag {
  flex-shrink: 0;
  font-size: 11px;
  padding: 1px 8px;
  border-radius: 8px;
}

.opt-flag.correct {
  background: #d4f2dc;
  color: #1f8f43;
}

.opt-flag.wrong {
  background: #fbdede;
  color: #c0392b;
}

.answer-row {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  margin-top: 12px;
  font-size: 13px;
  color: #5b7691;
}

.answer-row b {
  color: #1f8f43;
}

.answer-row .your b.wrong {
  color: #c0392b;
}

/* 编程题对比 */
.code-compare {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 12px;
}

.code-block {
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid #f0d6d6;
  background: #fff8f8;
}

.code-block.answer {
  border-color: #d7ecdd;
  background: #f7fdf9;
}

.code-caption {
  padding: 6px 10px;
  font-size: 12px;
  color: #7a8fa8;
  background: rgba(255, 255, 255, 0.7);
  border-bottom: 1px solid rgba(0, 0, 0, 0.04);
}

.code-block pre {
  margin: 0;
  padding: 10px;
  max-height: 220px;
  overflow: auto;
  font-family: 'Consolas', 'Courier New', monospace;
  font-size: 12px;
  line-height: 1.6;
  color: #2f3d4e;
  white-space: pre-wrap;
  word-break: break-word;
}

/* 右侧解析按钮 */
.q-side {
  display: flex;
  align-items: flex-start;
  padding-top: 2px;
}

.btn-icon {
  margin-right: 4px;
}

/* 解析面板 */
.analysis-panel {
  grid-column: 1 / -1;
  margin-top: 4px;
  padding: 16px 18px;
  border-radius: 12px;
  background: linear-gradient(180deg, #f3f9ff 0%, #f9fcff 100%);
  border: 1px solid #dbe8fa;
}

.analysis-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #3f8ef0;
  margin-bottom: 10px;
}

.analysis-head .el-tag {
  margin-left: 4px;
}

.analysis-summary {
  margin: 0 0 14px;
  font-size: 13px;
  line-height: 1.8;
  color: #31465e;
  padding: 10px 12px;
  border-radius: 10px;
  background: #fff;
  border-left: 3px solid #5b9ff5;
}

.analysis-block {
  margin-bottom: 14px;
}

.analysis-block:last-child {
  margin-bottom: 0;
}

.block-title {
  font-size: 13px;
  font-weight: 600;
  color: #1c3d63;
  margin-bottom: 8px;
}

.option-analysis {
  display: flex;
  gap: 10px;
  padding: 8px 10px;
  margin-bottom: 6px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid #eef3fa;
  font-size: 12.5px;
  line-height: 1.7;
  color: #4f6b8a;
}

.option-analysis.correct {
  background: #f2fbf5;
  border-color: #cdeed7;
}

.oa-key {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #eef4fc;
  color: #3c5c80;
  font-weight: 700;
  font-size: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.option-analysis.correct .oa-key {
  background: #d4f2dc;
  color: #1f8f43;
}

.approach-list {
  margin: 0;
  padding-left: 20px;
  color: #43596f;
  font-size: 13px;
  line-height: 1.85;
}

.approach-list li {
  margin-bottom: 4px;
}

.reference-block {
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid #eef3fa;
  font-size: 12.5px;
  line-height: 1.75;
  color: #3c5068;
  white-space: pre-wrap;
  word-break: break-word;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.expand-enter-active,
.expand-leave-active {
  transition: all 0.22s ease;
  overflow: hidden;
}

.expand-enter-from,
.expand-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (max-width: 900px) {
  .hero {
    flex-direction: column;
    align-items: flex-start;
  }

  .code-compare {
    grid-template-columns: 1fr;
  }

  .q-card {
    grid-template-columns: 1fr;
  }
}
</style>
