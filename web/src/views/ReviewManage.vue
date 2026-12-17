<template>
  <div class="review-page">
    <PageHeader title="作答审阅" desc="按课程、班级、学生逐级筛选，审阅答卷并处理异常分数" />

    <!-- 顶部筛选卡片 -->
    <el-card class="filter-card" shadow="never">
      <div class="filter-title">
        <el-icon><Filter /></el-icon>
        <span>学生作答筛选</span>
        <span class="filter-tip">按 课程大类 → 课程小类/授课教师 → 学期 → 班级 → 学生 逐级筛选</span>
      </div>
      <div class="filter-row">
        <!-- 1. 课程大类 -->
        <div class="filter-item">
          <label>课程大类</label>
          <el-select v-model="selectedCategory" placeholder="请选择大类" clearable @change="onCategoryChange" style="width: 100%">
            <el-option v-for="c in courseTree" :key="c.category" :label="c.category" :value="c.category" />
          </el-select>
        </div>
        <!-- 2. 课程小类 + 授课教师 -->
        <div class="filter-item">
          <label>课程小类 / 授课教师</label>
          <el-select v-model="selectedCourseId" placeholder="请选择课程" clearable :disabled="!selectedCategory" @change="onCourseChange" style="width: 100%">
            <el-option
              v-for="c in filteredCourses"
              :key="c.id"
              :label="`${c.course_name}${c.teacher_name ? ' · ' + c.teacher_name : ''}`"
              :value="c.id"
            />
          </el-select>
        </div>
        <!-- 3. 学期 -->
        <div class="filter-item">
          <label>学期</label>
          <el-select v-model="selectedSemester" placeholder="全部学期" clearable :disabled="!selectedCategory" @change="onSemesterChange" style="width: 100%">
            <el-option v-for="s in semesterOptions" :key="s" :label="s" :value="s" />
          </el-select>
        </div>
        <!-- 4. 班级 -->
        <div class="filter-item">
          <label>班级</label>
          <el-select v-model="selectedClass" placeholder="全部班级" clearable :disabled="!selectedCourseId" @change="onClassChange" style="width: 100%">
            <el-option v-for="c in classList" :key="c" :label="c" :value="c" />
          </el-select>
        </div>
        <!-- 5. 学生 -->
        <div class="filter-item">
          <label>学生</label>
          <el-select v-model="selectedStudentId" placeholder="全部学生" clearable :disabled="!selectedCourseId" filterable @change="onStudentChange" style="width: 100%">
            <el-option
              v-for="s in studentList"
              :key="s.id"
              :label="`${s.name}（${s.account}）`"
              :value="s.id"
            />
          </el-select>
        </div>
      </div>
    </el-card>

    <!-- 试卷类型选项卡 + 作答记录 -->
    <el-card class="list-card" shadow="never">
      <el-tabs v-model="activeType" @tab-change="loadRecords">
        <el-tab-pane label="全部" name="" />
        <el-tab-pane label="考前练习" name="daily_practice" />
        <el-tab-pane label="AI 定向补练卷" name="practice" />
        <el-tab-pane label="摸底模拟考" name="pre_test" />
        <el-tab-pane label="终结考试" name="final_test" />
      </el-tabs>

      <!-- 批量核验工具条 -->
      <div v-if="records.length" class="batch-bar">
        <div class="batch-info">
          已选 <b>{{ selectedRows.length }}</b> 份，其中待核验 <b class="pending-count">{{ selectedPendingCount }}</b> 份
        </div>
        <div class="batch-actions">
          <el-button link :disabled="!selectedRows.length" @click="clearSelection">清空选择</el-button>
          <el-button
            type="primary"
            :loading="batchConfirming"
            :disabled="!selectedPendingCount"
            @click="handleBatchConfirm"
          >
            <el-icon><Select /></el-icon>
            批量核验成绩
          </el-button>
        </div>
      </div>

      <TableSkeleton v-if="loading && !records.length" :rows="6" :columns="7" />
      <el-table
        v-else
        ref="tableRef"
        :data="records"
        v-loading="loading"
        stripe
        row-key="record_id"
        style="width: 100%"
        @selection-change="onSelectionChange"
      >
        <el-table-column type="selection" width="46" :selectable="row => row.review_status !== 'confirmed'" />
        <el-table-column prop="student_name" label="学生" width="110" />
        <el-table-column prop="class_name" label="班级" width="120" show-overflow-tooltip />
        <el-table-column prop="paper_title" label="试卷标题" min-width="200" show-overflow-tooltip />
        <el-table-column label="类型" width="130">
          <template #default="{ row }">
            <el-tag size="small" :type="typeTagColor(row.paper_type)" effect="light">{{ typeLabel(row.paper_type) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="得分" width="90" align="center">
          <template #default="{ row }">
            <span :class="['score-text', Number(row.score) >= 60 ? 'pass' : 'fail']">{{ row.score }}</span>
          </template>
        </el-table-column>
        <el-table-column label="是否通过" width="100" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.is_pass ? 'success' : 'danger'">{{ row.is_pass ? '通过' : '未通过' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="批阅状态" width="116" align="center">
          <template #default="{ row }">
            <el-tooltip
              :content="row.review_status === 'confirmed' ? '成绩已生效，参与统计与排名' : '待核验，暂不计入统计与排名'"
              placement="top"
            >
              <el-tag size="small" round effect="plain" :type="row.review_status === 'confirmed' ? 'success' : 'warning'">
                {{ row.review_status === 'confirmed' ? '已生效' : '待核验' }}
              </el-tag>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column prop="submit_time" label="提交时间" width="170">
          <template #default="{ row }">{{ formatTime(row.submit_time) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="110" fixed="right" align="center">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click="openDetail(row)">查看作答</el-button>
          </template>
        </el-table-column>

        <template #empty>
          <EmptyState
            icon="Tickets"
            title="暂无作答记录"
            desc="调整上方筛选条件，或等待学生提交答卷后再来审阅"
          />
        </template>
      </el-table>
    </el-card>

    <!-- 作答详情弹窗 -->
    <el-dialog v-model="detailVisible" width="1000px" top="3vh" class="detail-dialog" destroy-on-close>
      <template #header>
        <div class="detail-header">
          <div class="detail-title">{{ detail.paper?.title }}</div>
          <div class="detail-meta" v-if="detail.record">
            <el-tag size="small" :type="typeTagColor(detail.paper?.paper_type)">{{ typeLabel(detail.paper?.paper_type) }}</el-tag>
            <span>学生：{{ detail.record.student_name }}（{{ detail.record.student_account }}）</span>
            <span>班级：{{ detail.record.class_name || '—' }}</span>
            <span>提交：{{ formatTime(detail.record.submit_time) }}</span>
          </div>
        </div>
      </template>

      <div v-loading="detailLoading" class="detail-body">
        <!-- 得分横幅 -->
        <div class="score-banner" :class="detail.record?.is_pass ? 'pass' : 'fail'">
          <div class="score-main">
            <span class="score-num">{{ detail.record?.score ?? '—' }}</span>
            <span class="score-unit">分</span>
          </div>
          <div class="score-status">
            {{ detail.record?.is_pass ? '已通过' : '未通过' }}
            <span
              class="review-flag"
              :class="detail.record?.review_status === 'confirmed' ? 'confirmed' : 'pending'"
            >
              {{ detail.record?.review_status === 'confirmed' ? '已核验生效' : '待核验' }}
            </span>
          </div>
          <div v-if="detail.summary" class="score-summary">{{ detail.summary }}</div>
          <div v-if="detail.point_stats" class="point-brief">
            要点命中 {{ detail.point_stats.hit }} · 部分命中 {{ detail.point_stats.partial }} · 未命中 {{ detail.point_stats.miss }}
          </div>
        </div>

        <el-alert
          class="manual-tip"
          type="warning"
          :closable="false"
          show-icon
          title="请按评分要点逐条核对：勾选表示命中，可改分值表示部分命中；核验成绩后成绩才参与统计、排名与终结考试判定"
        />

        <!-- 逐题详情 -->
        <div v-for="(q, idx) in detail.questions" :key="q.id" class="q-item">
          <div class="q-head">
            <span class="q-no">{{ idx + 1 }}.</span>
            <el-tag size="small" :type="qTypeColor(q.question_type)">{{ qTypeLabel(q.question_type) }}</el-tag>
            <el-tag size="small" type="info">{{ diffLabel(q.difficulty) }}</el-tag>
            <div class="q-score-editor">
              <span class="q-score-label">本题得分</span>
              <el-input-number
                v-model="q.edit_score"
                :min="0"
                :max="Number(q.score)"
                :step="1"
                size="small"
                controls-position="right"
                style="width: 96px"
              />
              <span class="q-score-total">/ {{ q.score }} 分</span>
              <el-button
                size="small"
                type="primary"
                plain
                :loading="savingQId === q.id"
                @click="saveQuestionScore(q)"
              >保存改分</el-button>
              <el-icon v-if="q.is_correct === true" class="ok"><CircleCheckFilled /></el-icon>
              <el-icon v-else-if="q.is_correct === false" class="no"><CircleCloseFilled /></el-icon>
            </div>
          </div>
          <div class="q-title">{{ q.title }}</div>
          <div v-if="q.question_type !== 'code'" class="q-options">
            <div
              v-for="opt in ['a','b','c','d']"
              :key="opt"
              v-show="q[`option_${opt}`]"
              :class="['q-opt', { correct: isCorrectOption(q, opt), chosen: isChosen(q, opt) }]"
            >
              <b>{{ opt.toUpperCase() }}.</b> {{ q[`option_${opt}`] }}
            </div>
          </div>
          <div class="q-answer-row">
            <span class="lbl">学生作答：</span>
            <span class="val student">{{ q.student_answer || '（未作答）' }}</span>
          </div>
          <div class="q-answer-row">
            <span class="lbl">正确答案：</span>
            <span class="val correct">{{ q.answer || '—' }}</span>
          </div>
          <div v-if="q.feedback" class="q-feedback">AI 点评：{{ q.feedback }}</div>
          <div v-if="q.analysis" class="q-analysis">解析：{{ q.analysis }}</div>

          <!-- 评分要点：逐条核对命中情况与错因 -->
          <div v-if="q.points && q.points.length" class="point-block">
            <div class="point-block-head">
              <span>评分要点</span>
              <span class="point-block-sum">
                当前 {{ q.points.reduce((s, p) => s + (Number(p.edit_score) || 0), 0) }} / {{ q.score }} 分
              </span>
            </div>
            <div v-for="p in q.points" :key="p.index" :class="['point-row', pointStatus(p)]">
              <el-checkbox
                v-model="p.hit"
                class="point-check"
                @change="onPointCheck(p)"
              />
              <div class="point-main">
                <div class="point-text">{{ p.point }}</div>
                <div class="point-meta">
                  <el-tag size="small" :type="pointTagType(p)" effect="plain">{{ pointLabel(p) }}</el-tag>
                  <span v-if="pointStatus(p) !== 'hit' && p.error_type" class="point-error">错因：{{ p.error_type }}</span>
                  <span v-if="p.comment" class="point-comment">{{ p.comment }}</span>
                </div>
              </div>
              <div class="point-score">
                <el-input-number
                  v-model="p.edit_score"
                  :min="0"
                  :max="Number(p.full_score)"
                  :step="1"
                  size="small"
                  controls-position="right"
                  style="width: 92px"
                  @change="onPointScore(p)"
                />
                <span class="point-full">/ {{ p.full_score }}</span>
              </div>
            </div>
          </div>
        </div>

        <el-empty v-if="!detailLoading && (!detail.questions || detail.questions.length === 0)" description="该试卷暂无题目" />
      </div>

      <template #footer>
        <div class="detail-footer">
          <div class="footer-tools">
            <el-button text :loading="reviewerLoading" @click="openReviewerSessions">
              <el-icon><ChatLineSquare /></el-icon>学生复盘记录
            </el-button>
            <span class="tool-sep"></span>
            <el-button text :loading="regenerating" @click="handleRegeneratePoints">
              <el-icon><MagicStick /></el-icon>AI 重新批阅
            </el-button>
            <span class="tool-sep"></span>
            <el-button text type="warning" :loading="acting" @click="handleRedo">
              <el-icon><RefreshLeft /></el-icon>打回重做
            </el-button>
            <el-button v-if="canHardDelete" text type="danger" :loading="acting" @click="handleHardDelete">
              <el-icon><DeleteFilled /></el-icon>彻底删除
            </el-button>
          </div>
          <div class="footer-actions">
            <el-button @click="closeDetail">关闭</el-button>
            <el-button :loading="savingPoints" @click="handleSavePoints">保存要点</el-button>
            <el-button
              class="btn-verify"
              :class="{ done: detail.record?.review_status === 'confirmed' }"
              :type="detail.record?.review_status === 'confirmed' ? 'success' : 'primary'"
              :loading="confirming"
              @click="handleConfirm"
            >
              <el-icon><CircleCheckFilled /></el-icon>
              {{ detail.record?.review_status === 'confirmed' ? '已核验生效' : '核验成绩' }}
            </el-button>
          </div>
        </div>
      </template>
    </el-dialog>

    <!-- 学生 AI 考官复盘记录（教师/组长查看，只看不发问） -->
    <el-dialog
      v-model="reviewerVisible"
      title="学生 AI 考官复盘记录"
      width="760px"
      top="6vh"
      append-to-body
      destroy-on-close
    >
      <div v-loading="reviewerLoading" class="rv-body">
        <el-empty v-if="!reviewerLoading && !reviewerSessions.length" description="该学生还没有进行 AI 考官复盘" :image-size="80" />
        <div v-for="s in reviewerSessions" :key="s.id" class="rv-session">
          <div class="rv-head">
            <span class="rv-title">{{ s.title }}</span>
            <span class="rv-time">{{ formatTime(s.updated_at) }}</span>
          </div>
          <div class="rv-msgs">
            <div v-for="m in s.messages" :key="m.id" :class="['rv-msg', m.role]">
              <span class="rv-role">{{ m.role === 'assistant' ? '考官' : '学生' }}</span>
              <span class="rv-text">{{ m.content }}</span>
              <el-tag v-if="m.judgement" size="small" :type="judgeTagType(m.judgement)">{{ judgeLabel(m.judgement) }}</el-tag>
            </div>
          </div>
          <div v-if="s.conclusion" class="rv-conclusion">
            <div><b>已掌握：</b>{{ (s.conclusion.mastered || []).join('、') || '—' }}</div>
            <div><b>待巩固：</b>{{ (s.conclusion.to_improve || []).join('、') || '—' }}</div>
            <div><b>下一步：</b>{{ (s.conclusion.next_steps || []).join('；') || '—' }}</div>
          </div>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Filter, RefreshLeft, DeleteFilled, CircleCheckFilled, CircleCloseFilled, ChatLineSquare, Select, MagicStick } from '@element-plus/icons-vue'
import {
  getCourseTree, getReviewClasses, getReviewStudents,
  getReviewRecords, getReviewRecordDetail, redoRecord, deleteReviewPaper,
  adjustQuestionScore, saveReviewPoints, confirmReview, confirmReviewBatch, regenerateReviewPoints,
  getReviewerSessions
} from '@/api/review'
import PageHeader from '@/components/PageHeader.vue'
import TableSkeleton from '@/components/TableSkeleton.vue'
import EmptyState from '@/components/EmptyState.vue'

// ===== 级联筛选 =====
const courseTree = ref([])
const selectedCategory = ref('')
const selectedCourseId = ref(null)
const selectedSemester = ref('')
const selectedClass = ref('')
const selectedStudentId = ref(null)
const classList = ref([])
const studentList = ref([])

const categoryCourses = computed(() => {
  const node = courseTree.value.find(c => c.category === selectedCategory.value)
  return node ? node.courses : []
})

const semesterOptions = computed(() => {
  const set = new Set(categoryCourses.value.map(c => c.semester).filter(Boolean))
  return Array.from(set)
})

const filteredCourses = computed(() =>
  categoryCourses.value.filter(c => !selectedSemester.value || c.semester === selectedSemester.value)
)

async function loadCourseTree() {
  try {
    courseTree.value = await getCourseTree() || []
  } catch (e) {
    ElMessage.error('加载课程失败')
  }
}

function onCategoryChange() {
  selectedCourseId.value = null
  selectedSemester.value = ''
  selectedClass.value = ''
  selectedStudentId.value = null
  classList.value = []
  studentList.value = []
  records.value = []
}

function onSemesterChange() {
  const stillValid = filteredCourses.value.some(c => c.id === selectedCourseId.value)
  if (stillValid) return
  selectedCourseId.value = null
  selectedClass.value = ''
  selectedStudentId.value = null
  classList.value = []
  studentList.value = []
  records.value = []
}

async function onCourseChange() {
  selectedClass.value = ''
  selectedStudentId.value = null
  classList.value = []
  studentList.value = []
  records.value = []
  if (!selectedCourseId.value) return
  try {
    classList.value = await getReviewClasses(selectedCourseId.value) || []
    studentList.value = await getReviewStudents(selectedCourseId.value) || []
  } catch (e) {
    ElMessage.error('加载班级/学生失败')
  }
  loadRecords()
}

async function onClassChange() {
  selectedStudentId.value = null
  if (selectedCourseId.value) {
    try {
      studentList.value = await getReviewStudents(selectedCourseId.value, selectedClass.value || undefined) || []
    } catch (e) {}
  }
  loadRecords()
}

function onStudentChange() {
  loadRecords()
}

// ===== 作答记录 =====
const activeType = ref('')
const records = ref([])
const loading = ref(false)
const tableRef = ref(null)
const selectedRows = ref([])
const batchConfirming = ref(false)

const selectedPendingCount = computed(() =>
  selectedRows.value.filter(r => r.review_status !== 'confirmed').length
)

function onSelectionChange(rows) {
  selectedRows.value = rows || []
}

function clearSelection() {
  tableRef.value?.clearSelection()
  selectedRows.value = []
}

async function handleBatchConfirm() {
  const pending = selectedRows.value.filter(r => r.review_status !== 'confirmed')
  if (!pending.length) {
    ElMessage.info('所选答卷均已完成核验，无需重复操作')
    return
  }
  try {
    await ElMessageBox.confirm(
      `将核验 ${pending.length} 份答卷，核验后成绩参与统计、排名与终结考试判定，确定继续？`,
      '批量核验成绩',
      { confirmButtonText: '批量核验', cancelButtonText: '再核对一下', type: 'warning' }
    )
  } catch { return }

  batchConfirming.value = true
  try {
    const res = await confirmReviewBatch(pending.map(r => r.record_id))
    const skipped = res?.skipped?.length || 0
    ElMessage.success(
      `已核验 ${res?.confirmed_count || 0} 份答卷` +
      (res?.already_count ? `，${res.already_count} 份此前已生效` : '') +
      (skipped ? `，${skipped} 份因缺少要点跳过` : '')
    )
    clearSelection()
    await loadRecords()
  } catch (e) {
    ElMessage.error('批量核验失败')
  } finally {
    batchConfirming.value = false
  }
}

async function loadRecords() {
  if (!selectedCourseId.value) {
    records.value = []
    selectedRows.value = []
    return
  }
  loading.value = true
  try {
    records.value = await getReviewRecords({
      course_id: selectedCourseId.value,
      class_name: selectedClass.value || undefined,
      student_id: selectedStudentId.value || undefined,
      paper_type: activeType.value || undefined
    }) || []
  } catch (e) {
    ElMessage.error('加载作答记录失败')
  } finally {
    loading.value = false
    selectedRows.value = []
  }
}

// ===== 详情弹窗 =====
const detailVisible = ref(false)
const detailLoading = ref(false)
const acting = ref(false)
const detail = ref({ record: null, paper: null, questions: [], summary: '', weak_points: [] })

const canHardDelete = computed(() => ['daily_practice', 'practice'].includes(detail.value.paper?.paper_type))

async function openDetail(row) {
  detailVisible.value = true
  detailLoading.value = true
  detail.value = { record: null, paper: null, questions: [], summary: '', weak_points: [] }
  try {
    const res = await getReviewRecordDetail(row.record_id)
    res.questions = (res.questions || []).map(q => ({
      ...q,
      edit_score: Number(q.got_score) || 0,
      points: (q.points || []).map(p => ({
        ...p,
        hit: p.status === 'hit',
        edit_score: Number(p.got_score) || 0
      }))
    }))
    detail.value = res
  } catch (e) {
    ElMessage.error('加载作答详情失败')
    detailVisible.value = false
  } finally {
    detailLoading.value = false
  }
}

// ===== 人工修正单题得分 =====
const savingQId = ref(null)
const BADGE_NAMES = {
  pre_test_pass: '摸底达标',
  final_unlock: '终结挑战者',
  final_pass: '终结优胜',
  first_practice: '初次练习',
  practice_3: '勤学新星',
  practice_10: '练习达人',
  practice_excellent: '优秀练习生',
  practice_perfect: '满分学霸'
}

async function saveQuestionScore(q) {
  const score = Number(q.edit_score)
  if (!Number.isFinite(score) || score < 0 || score > Number(q.score)) {
    return ElMessage.warning(`得分需在 0 ~ ${q.score} 之间`)
  }
  savingQId.value = q.id
  try {
    const res = await adjustQuestionScore(detail.value.record.id, {
      question_id: q.id,
      score
    })
    q.got_score = score
    q.is_correct = score >= Number(q.score)
    detail.value.record.score = res.score
    detail.value.record.is_pass = res.is_pass

    let msg = `已保存，本次总分 ${res.score} 分`
    if (['pre_test', 'practice'].includes(detail.value.paper?.paper_type)) {
      msg += res.unlocked ? '，已解锁终结考试' : '，暂未解锁终结考试'
    }
    const extras = []
    if (res.revoked_badges?.length) {
      extras.push('收回徽章：' + res.revoked_badges.map(c => BADGE_NAMES[c] || c).join('、'))
    }
    if (res.new_badges?.length) {
      extras.push('获得徽章：' + res.new_badges.map(b => b.name).join('、'))
    }
    ElMessage.success(extras.length ? `${msg}；${extras.join('；')}` : msg)
    loadRecords()
  } finally {
    savingQId.value = null
  }
}

// ===== 要点核对与核验成绩 =====
const savingPoints = ref(false)
const confirming = ref(false)
const regenerating = ref(false)
const reviewerVisible = ref(false)
const reviewerLoading = ref(false)
const reviewerSessions = ref([])

function pointStatus(p) {
  const got = Number(p.edit_score) || 0
  const full = Number(p.full_score) || 0
  if (full > 0 && got >= full) return 'hit'
  return got > 0 ? 'partial' : 'miss'
}
function pointLabel(p) {
  const s = pointStatus(p)
  return s === 'hit' ? '已命中' : s === 'partial' ? '部分命中' : '未命中'
}
function pointTagType(p) {
  const s = pointStatus(p)
  return s === 'hit' ? 'success' : s === 'partial' ? 'warning' : 'danger'
}
function onPointCheck(p) {
  p.edit_score = p.hit ? (Number(p.full_score) || 0) : 0
}
function onPointScore(p) {
  const full = Number(p.full_score) || 0
  p.hit = full > 0 && Number(p.edit_score) >= full
}
function collectPoints() {
  const list = []
  detail.value.questions.forEach(q => {
    (q.points || []).forEach(p => {
      list.push({ question_id: q.id, index: p.index, got_score: Number(p.edit_score) || 0 })
    })
  })
  return list
}

async function handleSavePoints() {
  if (!detail.value.record) return
  savingPoints.value = true
  try {
    const res = await saveReviewPoints(detail.value.record.id, collectPoints())
    detail.value.record.score = res.score
    detail.value.record.is_pass = res.is_pass
    detail.value.point_stats = res.point_stats
    detail.value.questions.forEach(q => {
      const sum = (q.points || []).reduce((s, p) => s + (Number(p.edit_score) || 0), 0)
      q.got_score = Math.min(sum, Number(q.score))
      q.edit_score = q.got_score
      q.is_correct = q.got_score >= Number(q.score)
    })
    ElMessage.success(`要点已保存，当前总分 ${res.score} 分；核验成绩后才计入统计`)
    loadRecords()
  } catch (e) {
    ElMessage.error('保存要点失败')
  } finally {
    savingPoints.value = false
  }
}

async function handleConfirm() {
  if (detail.value.record?.review_status === 'confirmed') {
    ElMessage.info('该答卷已完成核验，成绩已生效，无需重复操作')
    return
  }
  try {
    await ElMessageBox.confirm(
      '核验成绩后，本次成绩将参与统计、排名与终结考试判定，确定继续？',
      '核验成绩',
      { confirmButtonText: '核验成绩', cancelButtonText: '再核对一下', type: 'warning' }
    )
  } catch { return }
  confirming.value = true
  try {
    const res = await confirmReview(detail.value.record.id)
    detail.value.record.review_status = 'confirmed'
    detail.value.record.score = res.score
    detail.value.record.is_pass = res.is_pass
    const extras = []
    if (res.new_badges?.length) extras.push('获得徽章：' + res.new_badges.map(b => b.name).join('、'))
    ElMessage.success(`已完成核验，本次成绩 ${res.score} 分${extras.length ? '；' + extras.join('；') : ''}`)
    loadRecords()
  } catch (e) {
    ElMessage.error('核验失败')
  } finally {
    confirming.value = false
  }
}

async function handleRegeneratePoints() {
  if (!detail.value.record) return
  try {
    await ElMessageBox.confirm(
      '将重新调用 AI 生成评分要点，教师已修改的内容会被覆盖，确定继续？',
      'AI 重新批阅',
      { confirmButtonText: '重新生成', cancelButtonText: '取消', type: 'warning' }
    )
  } catch { return }
  regenerating.value = true
  try {
    await regenerateReviewPoints(detail.value.record.id)
    await openDetail({ record_id: detail.value.record.id })
    ElMessage.success('AI 已重新生成要点，请核对后核验成绩')
  } catch (e) {
    ElMessage.error('AI 重新批阅失败')
  } finally {
    regenerating.value = false
  }
}

async function openReviewerSessions() {
  if (!detail.value.record) return
  reviewerVisible.value = true
  reviewerLoading.value = true
  reviewerSessions.value = []
  try {
    const res = await getReviewerSessions(detail.value.record.id)
    reviewerSessions.value = res.sessions || []
  } catch (e) {
    ElMessage.error('加载复盘记录失败')
  } finally {
    reviewerLoading.value = false
  }
}

function judgeLabel(j) {
  return { solid: '真懂', partial: '半懂', none: '未懂' }[j] || j
}
function judgeTagType(j) {
  return j === 'solid' ? 'success' : j === 'partial' ? 'warning' : 'danger'
}

function closeDetail() {
  detailVisible.value = false
}

async function handleRedo() {
  try {
    await ElMessageBox.confirm(
      `确定将「${detail.value.paper?.title}」打回给学生 ${detail.value.record?.student_name} 重做吗？该生当前作答与成绩将被清零，并退回待核验状态，不再计入统计与排名。`,
      '打回重做',
      { confirmButtonText: '确定打回', cancelButtonText: '取消', type: 'warning' }
    )
  } catch { return }
  acting.value = true
  try {
    const result = await redoRecord(detail.value.record.id)
    const revoked = result?.revoked_badges || []
    const badgeNames = {
      pre_test_pass: '摸底达标',
      final_unlock: '终结挑战者',
      final_pass: '终结优胜',
      first_practice: '初次练习',
      practice_3: '勤学新星',
      practice_10: '练习达人',
      practice_excellent: '优秀练习生',
      practice_perfect: '满分学霸'
    }
    if (revoked.length) {
      ElMessage.success(`已打回：成绩清零并退回待核验，同时收回徽章：${revoked.map(c => badgeNames[c] || c).join('、')}`)
    } else {
      ElMessage.success('已打回：成绩清零并退回待核验，学生端可重新作答')
    }
    detailVisible.value = false
    loadRecords()
  } catch (e) {
    ElMessage.error('操作失败')
  } finally {
    acting.value = false
  }
}

async function handleHardDelete() {
  try {
    await ElMessageBox.confirm(
      `彻底删除「${detail.value.paper?.title}」将同时删除该试卷的所有题目与所有学生作答记录，且不可恢复。确定继续吗？`,
      '彻底删除',
      { confirmButtonText: '彻底删除', cancelButtonText: '取消', type: 'error', confirmButtonClass: 'el-button--danger' }
    )
  } catch { return }
  acting.value = true
  try {
    await deleteReviewPaper(detail.value.paper.id)
    ElMessage.success('试卷已彻底删除')
    detailVisible.value = false
    loadRecords()
  } catch (e) {
    ElMessage.error('删除失败')
  } finally {
    acting.value = false
  }
}

// ===== 工具函数 =====
function typeLabel(t) {
  return { daily_practice: '考前练习', practice: 'AI 定向补练', pre_test: '摸底模拟考', final_test: '终结考试' }[t] || t
}
function typeTagColor(t) {
  return { daily_practice: 'success', practice: 'warning', pre_test: 'info', final_test: 'danger' }[t] || ''
}
function qTypeLabel(t) {
  return { single: '单选题', multi: '多选题', code: '编程题', fill: '程序填空题', fix: '程序改错题' }[t] || t
}
function qTypeColor(t) {
  return { single: '', multi: 'success', code: 'warning' }[t] || ''
}
function diffLabel(d) {
  return { simple: '简单', middle: '中等', hard: '困难' }[d] || d
}
function formatTime(t) {
  if (!t) return '—'
  const d = new Date(t)
  if (isNaN(d.getTime())) return t
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
function isCorrectOption(q, opt) {
  const ans = String(q.answer || '').toUpperCase()
  return ans.split(/[,\s]/).includes(opt.toUpperCase())
}
function isChosen(q, opt) {
  const ans = String(q.student_answer || '').toUpperCase()
  return ans.split(/[,\s]/).includes(opt.toUpperCase())
}

onMounted(loadCourseTree)
</script>

<style scoped>
.review-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 筛选卡片 */
.filter-card {
  border-radius: 12px;
  background: linear-gradient(135deg, #ffffff 0%, #f7faff 100%);
  border: 1px solid #e8f0fe;
}
.filter-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: #1d5ba0;
  margin-bottom: 16px;
}
.filter-tip {
  font-size: 12px;
  font-weight: 400;
  color: #909399;
  margin-left: 8px;
}
.filter-row {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 16px;
}
.filter-item label {
  display: block;
  font-size: 13px;
  color: #606266;
  margin-bottom: 6px;
  font-weight: 500;
}

/* 列表卡片 */
.list-card {
  border-radius: 12px;
}
.score-text {
  font-weight: 700;
  font-size: 15px;
}
.score-text.pass { color: #67c23a; }
.score-text.fail { color: #f56c6c; }

/* 批量核验工具条 */
.batch-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
  padding: 10px 14px;
  border-radius: 10px;
  background: linear-gradient(90deg, #f4f8ff, #f7fafd);
  border: 1px solid #e6eefb;
}
.batch-info {
  font-size: 13px;
  color: #5b667a;
}
.batch-info b {
  color: #2f6fed;
  font-size: 14px;
  margin: 0 2px;
}
.batch-info .pending-count {
  color: #d18b0a;
}
.batch-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}
.batch-actions .el-button .el-icon {
  margin-right: 4px;
}

/* 详情弹窗 */
.detail-header .detail-title {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 8px;
}
.detail-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 13px;
  color: #606266;
}
.detail-body {
  max-height: 60vh;
  overflow-y: auto;
  padding-right: 4px;
}

.score-banner {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 16px 20px;
  border-radius: 10px;
  margin-bottom: 16px;
  color: #fff;
}
.score-banner.pass { background: linear-gradient(135deg, #67c23a, #85ce61); }
.score-banner.fail { background: linear-gradient(135deg, #f56c6c, #fab6b6); }
.score-main { display: flex; align-items: baseline; }
.score-num { font-size: 38px; font-weight: 700; line-height: 1; }
.score-unit { font-size: 16px; margin-left: 4px; }
.score-status { font-size: 16px; font-weight: 600; }
.score-summary { font-size: 13px; opacity: 0.95; flex: 1; line-height: 1.5; }

.q-item {
  position: relative;
  border: 1px solid #eaf1fb;
  border-radius: 14px;
  padding: 16px 18px 14px 20px;
  margin-bottom: 12px;
  background: #ffffff;
  box-shadow: 0 4px 14px rgba(31, 92, 158, 0.04);
  overflow: hidden;
}

.q-item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  background: #c0c4cc;
}

.q-item:has(.q-score-editor .ok)::before {
  background: #67c23a;
}

.q-item:has(.q-score-editor .no)::before {
  background: #f56c6c;
}

.q-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.q-no { font-weight: 700; color: #17324d; }
.q-score-editor {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  border-radius: 999px;
  background: #f7faff;
  border: 1px solid #e8f0fe;
}
.q-score-label { font-size: 12px; color: #7a90a8; }
.q-score-total { font-size: 12px; color: #8aa0b6; }
.q-score-editor .ok { color: #67c23a; font-size: 18px; }
.q-score-editor .no { color: #f56c6c; font-size: 18px; }

.manual-tip {
  margin-bottom: 14px;
  border-radius: 10px;
}
.q-title { font-size: 14px; color: #303133; line-height: 1.6; margin-bottom: 6px; white-space: pre-wrap; }
.q-options { padding-left: 18px; margin-bottom: 6px; }
.q-opt {
  font-size: 13px;
  color: #606266;
  line-height: 1.9;
  padding: 1px 6px;
  border-radius: 4px;
}
.q-opt.correct { background: #f0f9eb; color: #67c23a; font-weight: 600; }
.q-opt.chosen { text-decoration: underline; }
.q-answer-row { font-size: 13px; margin: 2px 0; }
.q-answer-row .lbl { color: #909399; }
.q-answer-row .val.student { color: #1d5ba0; font-weight: 600; }
.q-answer-row .val.correct { color: #67c23a; font-weight: 600; }
.q-feedback {
  margin-top: 6px;
  font-size: 12px;
  color: #e6a23c;
  background: #fdf6ec;
  padding: 6px 10px;
  border-radius: 6px;
}
.q-analysis {
  margin-top: 6px;
  font-size: 12px;
  color: #909399;
  line-height: 1.6;
}

.detail-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 2px 4px;
}
.footer-tools {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px 8px;
  border-radius: 12px;
  background: #f5f7fb;
  border: 1px solid #ebeff7;
}
.footer-tools .el-button {
  margin-left: 0;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 13px;
  color: #5b667a;
  transition: all .18s;
}
.footer-tools .el-button .el-icon {
  margin-right: 5px;
}
.footer-tools .el-button:hover {
  background: #fff;
  color: #2f6fed;
  box-shadow: 0 2px 6px rgba(20, 40, 80, .08);
}
.footer-tools .el-button.el-button--warning {
  color: #c07d10;
}
.footer-tools .el-button.el-button--warning:hover {
  color: #d9910f;
}
.footer-tools .el-button.el-button--danger {
  color: #d15c5c;
}
.footer-tools .el-button.el-button--danger:hover {
  color: #e04b4b;
}
.tool-sep {
  width: 1px;
  height: 16px;
  background: #e2e7f0;
  margin: 0 2px;
}
.footer-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.footer-actions .el-button {
  margin-left: 0;
  min-width: 84px;
}
.btn-verify {
  font-weight: 600;
  min-width: 112px;
  box-shadow: 0 6px 16px rgba(47, 111, 237, .22);
}
.btn-verify .el-icon {
  margin-right: 5px;
}
.btn-verify.done {
  box-shadow: 0 6px 16px rgba(103, 194, 58, .2);
}

/* 批阅状态标记 */
.review-flag {
  display: inline-block;
  margin-left: 10px;
  padding: 2px 10px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  vertical-align: middle;
}
.review-flag.pending {
  color: #b8860b;
  background: #fdf3d8;
  border: 1px solid #f3dcae;
}
.review-flag.confirmed {
  color: #2f7a4d;
  background: #e8f6ee;
  border: 1px solid #c6e6d4;
}
.point-brief {
  margin-top: 8px;
  font-size: 12.5px;
  opacity: .92;
}

/* 评分要点 */
.point-block {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #f7f9fc;
  border: 1px dashed #dbe4ef;
}
.point-block-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  font-weight: 600;
  color: #35506e;
  margin-bottom: 8px;
}
.point-block-sum {
  font-weight: 500;
  color: #7c90a8;
}
.point-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #fff;
  border-left: 3px solid #cbd6e3;
}
.point-row + .point-row {
  margin-top: 8px;
}
.point-row.hit {
  border-left-color: #67c23a;
}
.point-row.partial {
  border-left-color: #e6a23c;
}
.point-row.miss {
  border-left-color: #f56c6c;
}
.point-check {
  margin-top: 2px;
}
.point-main {
  flex: 1;
  min-width: 0;
}
.point-text {
  font-size: 13.5px;
  color: #22354a;
  line-height: 1.6;
}
.point-meta {
  margin-top: 5px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #7c90a8;
}
.point-error {
  color: #c45656;
}
.point-comment {
  color: #8899ab;
}
.point-score {
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.point-full {
  font-size: 12px;
  color: #9aa9ba;
}

/* 复盘记录 */
.rv-body {
  max-height: 62vh;
  overflow-y: auto;
}
.rv-session {
  padding: 14px 16px;
  border-radius: 12px;
  background: #f7f9fc;
  border: 1px solid #e4ebf3;
}
.rv-session + .rv-session {
  margin-top: 14px;
}
.rv-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 14px;
  font-weight: 600;
  color: #22354a;
  margin-bottom: 10px;
}
.rv-time {
  font-size: 12px;
  font-weight: 400;
  color: #94a5b7;
}
.rv-msg {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  line-height: 1.7;
  padding: 6px 0;
}
.rv-role {
  flex: none;
  padding: 1px 8px;
  border-radius: 8px;
  font-size: 11.5px;
  background: #e8eef7;
  color: #4a6785;
  margin-top: 2px;
}
.rv-msg.assistant .rv-role {
  background: #e6f0fd;
  color: #2b6cb0;
}
.rv-text {
  flex: 1;
  white-space: pre-wrap;
  color: #2f4356;
}
.rv-conclusion {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed #d8e2ee;
  font-size: 12.5px;
  line-height: 1.9;
  color: #55708c;
}
</style>
