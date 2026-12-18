<template>
  <el-dialog
    :model-value="modelValue"
    :title="dialogTitle"
    width="760px"
    top="6vh"
    destroy-on-close
    @update:model-value="val => emit('update:modelValue', val)"
  >
    <!-- 步骤 1：选择创建方式 -->
    <div v-if="step === 'mode'" class="mode-picker">
      <div class="mode-card" @click="pickMode('manual')">
        <div class="mode-icon manual">
          <el-icon :size="34"><Document /></el-icon>
        </div>
        <div class="mode-title">手动创建</div>
        <div class="mode-desc">上传本地习题文件，由 AI 自动整理提取题目</div>
      </div>
      <div class="mode-card" @click="pickMode('ai')">
        <div class="mode-icon ai">
          <el-icon :size="34"><MagicStick /></el-icon>
        </div>
        <div class="mode-title">AI 一键生成</div>
        <div class="mode-desc">填写出题范围与题量分值，AI 自动编题</div>
      </div>
    </div>

    <!-- 步骤 2a：手动创建表单 -->
    <el-form v-else-if="step === 'manual'" :model="manualForm" :rules="manualRules" ref="manualFormRef" label-width="100px">
      <el-form-item label="所属课程" prop="course_id">
        <el-select v-model="manualForm.course_id" placeholder="请选择课程" style="width: 100%">
          <el-option v-for="c in courses" :key="c.id" :label="courseLabel(c)" :value="c.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="试卷类型">
        <el-tag size="small" :type="tabTypeColor(activeType)">{{ tabTypeLabel(activeType) }}</el-tag>
      </el-form-item>
      <el-form-item label="试卷标题" prop="title">
        <el-input v-model="manualForm.title" placeholder="请输入试卷标题" />
      </el-form-item>
      <el-form-item label="试卷文件">
        <el-upload
          ref="manualUploadRef"
          :auto-upload="false"
          :limit="1"
          :on-change="handleManualFileChange"
          :on-remove="handleManualFileRemove"
          drag
          style="width: 100%"
        >
          <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
          <div class="el-upload__text">点击选择本地习题文件（支持任意格式，系统自动识别解析）</div>
          <template #tip>
            <div class="el-upload__tip">推荐 PDF / Word(.docx) / TXT 等文字版习题；单个文件不超过 8MB，旧版 .doc、扫描件与图片暂无法识别</div>
          </template>
        </el-upload>
      </el-form-item>
    </el-form>

    <!-- 步骤 2b：AI 一键生成表单 -->
    <el-form v-else-if="step === 'ai'" :model="aiForm" :rules="aiRules" ref="aiFormRef" label-width="100px">
      <el-form-item label="所属课程" prop="course_id">
        <el-select v-model="aiForm.course_id" placeholder="请选择课程" style="width: 100%">
          <el-option v-for="c in courses" :key="c.id" :label="courseLabel(c)" :value="c.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="试卷类型">
        <el-tag size="small" :type="tabTypeColor(activeType)">{{ tabTypeLabel(activeType) }}</el-tag>
      </el-form-item>
      <el-form-item label="试卷标题" prop="title">
        <el-input v-model="aiForm.title" placeholder="请输入试卷标题" />
      </el-form-item>
      <el-form-item label="试卷范围" prop="range">
        <el-input
          v-model="aiForm.range"
          type="textarea"
          :rows="3"
          placeholder="请描述出题范围，例如：第 3 章 面向对象基础，重点考察类与对象、封装、this 关键字"
        />
      </el-form-item>
      <el-form-item label="题目数量">
        <div class="count-config">
          <div v-for="t in typeRows" :key="t.value" class="count-row">
            <span class="count-name">{{ t.label }}</span>
            <el-input-number v-model="counts[t.value]" :min="0" :max="100" size="small" />
            <span class="count-unit">道</span>
            <span class="count-unit" style="margin-left: 12px">每题</span>
            <el-input-number v-model="scores[t.value]" :min="0" :max="100" size="small" />
            <span class="count-unit">分</span>
          </div>
          <div class="count-total">
            共 <b>{{ totalCount }}</b> 题，合计 <b>{{ totalAiScore }}</b> 分
          </div>
        </div>
      </el-form-item>
    </el-form>

    <!-- 步骤 3：题目预览 / 修改 -->
    <div v-else-if="step === 'preview'" v-loading="saving" class="preview-wrap">
      <div class="preview-summary">
        共生成 <b>{{ questions.length }}</b> 题，总分 <b>{{ previewTotalScore }}</b> 分。可逐题修改，确认无误后点击「下一步」设置考试时间。
      </div>

      <div class="bulk-score">
        <span class="bulk-label">批量设分值</span>
        <div v-for="t in scoreTypes" :key="t.type" class="bulk-item">
          <span class="bulk-name">{{ t.label }}</span>
          <el-input-number v-model="bulkScores[t.type]" :min="0" :max="100" size="small" :controls="false" style="width: 58px" />
          <span class="bulk-count">{{ countByType(t.type) }} 题</span>
        </div>
        <el-button type="primary" size="small" plain @click="applyBulkScores">应用到对应题型</el-button>
        <span class="bulk-tip">只改分值，不动题目内容</span>
      </div>

      <div v-for="(q, idx) in questions" :key="idx" class="q-card">
        <div class="q-head">
          <span class="q-idx">{{ idx + 1 }}.</span>
          <el-tag size="small" :type="typeTagColor(q.question_type)">{{ typeLabel(q.question_type) }}</el-tag>
          <el-tag size="small" type="info">{{ difficultyLabel(q.difficulty) }}</el-tag>
          <span class="q-score">{{ q.score }} 分</span>
          <el-button link type="primary" size="small" @click="toggleEdit(idx)">
            {{ editingIdx === idx ? '收起' : '修改题目' }}
          </el-button>
        </div>
        <div class="q-title">{{ q.title }}</div>
        <div v-if="['single', 'multi'].includes(q.question_type)" class="q-options">
          <div v-for="opt in ['a','b','c','d']" :key="opt" v-show="q[`option_${opt}`]">
            <b>{{ opt.toUpperCase() }}.</b> {{ q[`option_${opt}`] }}
          </div>
        </div>
        <div class="q-answer">参考答案：<b>{{ q.answer || '--' }}</b></div>
        <div v-if="q.analysis" class="q-analysis">解析：{{ q.analysis }}</div>

        <!-- 行内修改表单 -->
        <el-form v-if="editingIdx === idx" :model="q" label-width="70px" class="q-edit">
          <el-row :gutter="10">
            <el-col :span="8">
              <el-form-item label="题型">
                <el-select v-model="q.question_type" style="width: 100%">
                  <el-option label="单选题" value="single" />
                  <el-option label="多选题" value="multi" />
                  <el-option label="编程题" value="code" />
                  <el-option label="程序填空题" value="fill" />
                  <el-option label="程序改错题" value="fix" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="难度">
                <el-select v-model="q.difficulty" style="width: 100%">
                  <el-option label="简单" value="simple" />
                  <el-option label="中等" value="middle" />
                  <el-option label="困难" value="hard" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="分值">
                <el-input-number v-model="q.score" :min="0" :max="100" controls-position="right" style="width: 100%" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-form-item label="题干">
            <el-input v-model="q.title" type="textarea" :rows="2" />
          </el-form-item>
          <template v-if="['single', 'multi'].includes(q.question_type)">
            <el-row :gutter="10">
              <el-col v-for="opt in ['a','b','c','d']" :key="opt" :span="12">
                <el-form-item :label="`选项 ${opt.toUpperCase()}`">
                  <el-input v-model="q[`option_${opt}`]" />
                </el-form-item>
              </el-col>
            </el-row>
            <el-form-item label="答案">
              <el-input v-model="q.answer" :placeholder="q.question_type === 'multi' ? '多选用逗号分隔，如 A,B' : '如 A'" />
            </el-form-item>
          </template>
          <el-form-item v-else label="答案">
            <el-input
              v-model="q.answer"
              type="textarea"
              :rows="3"
              :placeholder="q.question_type === 'fill' ? '按空位顺序填写，多个空用 | 分隔' : '参考代码或评分要点'"
            />
          </el-form-item>
          <el-form-item label="解析">
            <el-input v-model="q.analysis" type="textarea" :rows="2" />
          </el-form-item>
        </el-form>
      </div>
    </div>

    <!-- 步骤 4：设置考试时间 -->
    <div v-else-if="step === 'schedule'" class="schedule-wrap">
      <div class="schedule-tip">
        请设置本场考试的开始时间、截止时间与作答时间。作答时间为必填项，学生打开试卷后开始倒计时，时间到自动交卷。
      </div>
      <el-form :model="scheduleForm" label-width="100px">
        <el-form-item label="开始时间">
          <el-date-picker
            v-model="scheduleForm.start_time"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选择开始时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="截止时间">
          <el-date-picker
            v-model="scheduleForm.end_time"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="选择截止时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="作答时间">
          <el-input-number
            v-model="scheduleForm.duration"
            :min="1"
            :max="600"
            :step="5"
            controls-position="right"
            placeholder="请输入分钟数"
            style="width: 100%"
          />
          <div class="schedule-unit">单位：分钟（必填）</div>
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <template v-if="step === 'mode'">
        <el-button @click="closeFlow">取消</el-button>
      </template>
      <template v-else-if="step === 'preview'">
        <el-button @click="backToForm">上一步</el-button>
        <el-button type="primary" :loading="saving" @click="goNext">下一步</el-button>
      </template>
      <template v-else-if="step === 'schedule'">
        <el-button @click="step = 'preview'">上一步</el-button>
        <el-button type="primary" :loading="publishing" @click="confirmSchedule">确定</el-button>
      </template>
      <template v-else>
        <el-button @click="backToMode">返回</el-button>
        <el-button @click="closeFlow">取消</el-button>
        <el-button type="primary" :loading="generating" @click="step === 'manual' ? doManual() : doAI()">生成</el-button>
      </template>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Document, MagicStick, UploadFilled } from '@element-plus/icons-vue'
import { generateCustomPaper, uploadAndParsePaper, bulkSaveQuestions, deletePaper, updatePaperSchedule } from '@/api/paper'
import { courseLabel } from '@/utils/course'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  courses: { type: Array, default: () => [] },
  activeType: { type: String, default: 'pre_test' }
})
const emit = defineEmits(['update:modelValue', 'created'])

const typeRows = [
  { label: '单选题', value: 'single' },
  { label: '多选题', value: 'multi' },
  { label: '编程题', value: 'code' },
  { label: '程序填空题', value: 'fill' },
  { label: '程序改错题', value: 'fix' }
]

const step = ref('mode') // mode | manual | ai | preview | schedule
const createMode = ref('ai')
const generating = ref(false)
const saving = ref(false)
const publishing = ref(false)

const scheduleForm = reactive({ start_time: null, end_time: null, duration: 60 })

const manualFormRef = ref(null)
const aiFormRef = ref(null)
const manualUploadRef = ref(null)

const manualForm = reactive({ course_id: null, title: '' })
const manualFile = ref(null)
const manualRules = {
  course_id: [{ required: true, message: '请选择课程', trigger: 'change' }],
  title: [{ required: true, message: '请输入试卷标题', trigger: 'blur' }]
}

const aiForm = reactive({ course_id: null, title: '', range: '' })
const counts = reactive({ single: 10, multi: 5, code: 5, fill: 0, fix: 0 })
const scores = reactive({ single: 3, multi: 4, code: 10, fill: 4, fix: 6 })
const aiRules = {
  course_id: [{ required: true, message: '请选择课程', trigger: 'change' }],
  title: [{ required: true, message: '请输入试卷标题', trigger: 'blur' }],
  range: [{ required: true, message: '请输入试卷范围', trigger: 'blur' }]
}

const paperId = ref(null)
const questions = ref([])
const editingIdx = ref(-1)

const totalCount = computed(() => typeRows.reduce((s, t) => s + (Number(counts[t.value]) || 0), 0))
const totalAiScore = computed(() => typeRows.reduce((s, t) => s + (Number(counts[t.value]) || 0) * (Number(scores[t.value]) || 0), 0))
const previewTotalScore = computed(() => questions.value.reduce((s, q) => s + (Number(q.score) || 0), 0))

// 预览页按题型批量设置分值
const scoreTypes = [
  { type: 'single', label: '单选' },
  { type: 'multi', label: '多选' },
  { type: 'code', label: '编程' },
  { type: 'fill', label: '填空' },
  { type: 'fix', label: '改错' }
]
const bulkScores = reactive({ single: 3, multi: 4, code: 10, fill: 4, fix: 6 })

function countByType(type) {
  return questions.value.filter(q => q.question_type === type).length
}

function applyBulkScores() {
  let changed = 0
  questions.value.forEach(q => {
    const v = Number(bulkScores[q.question_type])
    if (v > 0 && Number(q.score) !== v) {
      q.score = v
      changed++
    }
  })
  if (changed) ElMessage.success(`已按题型批量设置分值，共更新 ${changed} 题`)
  else ElMessage.info('对应题型没有需要更新的题目')
}

const dialogTitle = computed(() => {
  if (step.value === 'mode') return '新建试卷'
  if (step.value === 'manual') return '手动创建试卷'
  if (step.value === 'ai') return 'AI 一键生成'
  if (step.value === 'schedule') return '设置考试时间'
  return '题目预览与修改'
})

function tabTypeLabel(t) {
  return { pre_test: '摸底模拟卷', practice: 'AI 定向补练卷', final_test: '终结性考试卷' }[t] || t
}
function tabTypeColor(t) {
  return { pre_test: 'info', practice: 'warning', final_test: 'danger' }[t] || 'primary'
}
function typeLabel(t) {
  return { single: '单选题', multi: '多选题', code: '编程题', fill: '程序填空题', fix: '程序改错题' }[t] || t
}
function typeTagColor(t) {
  return { single: '', multi: 'success', code: 'warning' }[t] || ''
}
function difficultyLabel(d) {
  return { simple: '简单', middle: '中等', hard: '困难' }[d] || d
}

function defaultTitle() {
  const d = new Date()
  const pad = n => String(n).padStart(2, '0')
  return `${tabTypeLabel(props.activeType)}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
}

function reset() {
  step.value = 'mode'
  generating.value = false
  saving.value = false
  publishing.value = false
  paperId.value = null
  questions.value = []
  editingIdx.value = -1
  scheduleForm.start_time = null
  scheduleForm.end_time = null
  scheduleForm.duration = 60
  manualForm.course_id = props.courses[0]?.id || null
  manualForm.title = ''
  manualFile.value = null
  aiForm.course_id = props.courses[0]?.id || null
  aiForm.title = defaultTitle()
  aiForm.range = ''
  counts.single = 10; counts.multi = 5; counts.code = 5; counts.fill = 0; counts.fix = 0
  scores.single = 3; scores.multi = 4; scores.code = 10; scores.fill = 4; scores.fix = 6
  manualUploadRef.value?.clearFiles()
}

watch(() => props.modelValue, v => { if (v) reset() })

function pickMode(m) {
  createMode.value = m
  step.value = m
}
function backToMode() {
  step.value = 'mode'
}
function backToForm() {
  step.value = createMode.value
}
function closeFlow() {
  emit('update:modelValue', false)
}

function handleManualFileChange(file) {
  const MAX_MB = 8
  const size = file.size || file.raw?.size || 0
  if (size > MAX_MB * 1024 * 1024) {
    ElMessage.error(`文件过大（${(size / 1024 / 1024).toFixed(1)}MB），请压缩到 ${MAX_MB}MB 以内再上传`)
    manualUploadRef.value?.clearFiles()
    manualFile.value = null
    return
  }
  const name = String(file.name || '').toLowerCase()
  if (!/\.(pdf|docx|txt|md)$/.test(name)) {
    ElMessage.warning('建议上传 PDF、Word(.docx) 或 TXT 文字版文件；旧版 .doc、扫描件与图片可能无法识别')
  }
  manualFile.value = file.raw
  if (!manualForm.title) {
    manualForm.title = file.name.replace(/\.[^.]+$/, '').slice(0, 100)
  }
}
function handleManualFileRemove() {
  manualFile.value = null
}

function normalizeQuestion(q) {
  return {
    question_type: q.question_type || 'single',
    difficulty: q.difficulty || 'middle',
    title: q.title || '',
    option_a: q.option_a || '',
    option_b: q.option_b || '',
    option_c: q.option_c || '',
    option_d: q.option_d || '',
    answer: q.answer || '',
    analysis: q.analysis || '',
    score: Number(q.score) || (q.question_type === 'code' ? 10 : q.question_type === 'multi' ? 4 : 3)
  }
}

async function cleanupOrphan() {
  if (paperId.value) {
    await deletePaper(paperId.value).catch(() => {})
    paperId.value = null
  }
}

async function doManual() {
  const valid = await manualFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (!manualFile.value) {
    ElMessage.warning('请上传试卷文件')
    return
  }
  generating.value = true
  try {
    await cleanupOrphan()
    const fd = new FormData()
    fd.append('course_id', manualForm.course_id)
    fd.append('paper_type', props.activeType)
    fd.append('title', manualForm.title)
    fd.append('file', manualFile.value)
    const res = await uploadAndParsePaper(fd)
    paperId.value = res?.paper_id
    questions.value = (res?.questions || []).map(normalizeQuestion)
    if (questions.value.length === 0) {
      ElMessage.error('AI 未能从文件中提取到题目，请检查文件内容后重试')
      await cleanupOrphan()
      return
    }
    step.value = 'preview'
  } catch (_) {
    // 错误提示已由 request 拦截器统一弹出，这里只清理已创建的空试卷骨架
    await cleanupOrphan()
  } finally {
    generating.value = false
  }
}

async function doAI() {
  const valid = await aiFormRef.value.validate().catch(() => false)
  if (!valid) return
  if (totalCount.value <= 0) {
    ElMessage.warning('题目总数必须大于 0')
    return
  }
  generating.value = true
  try {
    await cleanupOrphan()
    const res = await generateCustomPaper({
      course_id: aiForm.course_id,
      paper_type: props.activeType,
      title: aiForm.title,
      range: aiForm.range,
      counts: { single: counts.single, multi: counts.multi, code: counts.code, fill: counts.fill, fix: counts.fix },
      scores: { single: scores.single, multi: scores.multi, code: scores.code, fill: scores.fill, fix: scores.fix }
    })
    paperId.value = res?.paper_id
    questions.value = (res?.questions || []).map(normalizeQuestion)
    if (questions.value.length === 0) {
      ElMessage.error('AI 未能生成题目，请调整出题范围或数量后重试')
      await cleanupOrphan()
      return
    }
    step.value = 'preview'
  } catch (_) {
    // 错误提示已由 request 拦截器统一弹出，这里只清理已创建的空试卷骨架
    await cleanupOrphan()
  } finally {
    generating.value = false
  }
}

function toggleEdit(idx) {
  editingIdx.value = editingIdx.value === idx ? -1 : idx
}

// 预览 → 下一步：先保存题目，再进入考试时间设置
async function goNext() {
  const invalid = questions.value.findIndex(q => !q.title || !String(q.title).trim())
  if (invalid >= 0) {
    editingIdx.value = invalid
    ElMessage.error(`第 ${invalid + 1} 题题干不能为空`)
    return
  }
  saving.value = true
  try {
    await bulkSaveQuestions(paperId.value, questions.value)
    // 默认开始时间=当前，截止时间=两个小时后，教师可自行调整
    if (!scheduleForm.start_time) scheduleForm.start_time = formatDateTime(new Date())
    if (!scheduleForm.end_time) scheduleForm.end_time = formatDateTime(new Date(Date.now() + 2 * 60 * 60 * 1000))
    step.value = 'schedule'
  } finally {
    saving.value = false
  }
}

function formatDateTime(date) {
  const pad = n => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:00`
}

// 设置考试时间 → 确定：保存时间但不发布，需在列表中点击「发布」才正式发布
async function confirmSchedule() {
  if (!scheduleForm.start_time || !scheduleForm.end_time) {
    ElMessage.warning('请设置开始时间和截止时间')
    return
  }
  if (!scheduleForm.duration) {
    ElMessage.warning('请设置作答时间（分钟）')
    return
  }
  publishing.value = true
  try {
    await updatePaperSchedule(paperId.value, {
      start_time: scheduleForm.start_time,
      end_time: scheduleForm.end_time,
      duration: scheduleForm.duration
    })
    ElMessage.success('试卷已保存，请在列表中点击「发布」完成发布')
    const createdCourseId = createMode.value === 'ai' ? aiForm.course_id : manualForm.course_id
    emit('created', { course_id: createdCourseId, paper_type: props.activeType })
    emit('update:modelValue', false)
  } finally {
    publishing.value = false
  }
}
</script>

<style scoped>
.mode-picker {
  display: flex;
  gap: 18px;
  padding: 16px 0;
}
.mode-card {
  flex: 1;
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 30px 20px;
  text-align: center;
  cursor: pointer;
  transition: all 0.22s ease;
  background: linear-gradient(180deg, #ffffff 0%, #f8fbff 100%);
  box-shadow: var(--shadow-xs);
}
.mode-card:hover {
  border-color: var(--brand-accent);
  box-shadow: 0 8px 22px rgba(43, 120, 228, 0.18);
  transform: translateY(-3px);
}
.mode-icon {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 14px;
  color: #fff;
}
.mode-icon.manual { background: linear-gradient(135deg, #36cfc9, #1d5ba0); }
.mode-icon.ai { background: linear-gradient(135deg, #ff9c6e, #f76b1c); }
.mode-title {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 8px;
}
.mode-desc {
  font-size: 13px;
  color: #909399;
  line-height: 1.6;
}

.count-config {
  width: 100%;
}
.count-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
}
.count-name {
  width: 70px;
  color: #606266;
  font-size: 14px;
}
.count-unit {
  font-size: 13px;
  color: #909399;
}
.count-total {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #e4e7ed;
  font-size: 14px;
  color: #606266;
}
.count-total b {
  color: #1d5ba0;
  font-size: 16px;
}

.preview-summary {
  font-size: 14px;
  color: #606266;
  padding: 8px 4px 14px;
}
.preview-summary b {
  color: #1d5ba0;
}
.bulk-score {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 10px 14px;
  margin-bottom: 14px;
  background: #f4f8fd;
  border: 1px solid #dbe9f8;
  border-radius: 8px;
}
.bulk-score .bulk-label {
  font-size: 13px;
  font-weight: 600;
  color: #1d5ba0;
}
.bulk-score .bulk-item {
  display: flex;
  align-items: center;
  gap: 4px;
}
.bulk-score .bulk-name {
  font-size: 13px;
  color: #606266;
}
.bulk-score .bulk-count {
  font-size: 12px;
  color: #909399;
}
.bulk-score .bulk-tip {
  font-size: 12px;
  color: #a0a6ad;
}
.q-card {
  border: 1px solid var(--line-soft);
  border-left: 3px solid var(--brand-accent);
  border-radius: 10px;
  padding: 14px 16px;
  margin-bottom: 12px;
  background: #fbfcfe;
  box-shadow: var(--shadow-xs);
  transition: box-shadow 0.2s ease, transform 0.2s ease;
}
.q-card:hover {
  box-shadow: var(--shadow-sm);
  transform: translateY(-1px);
}
.q-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.q-idx {
  font-weight: 600;
  color: #303133;
}
.q-score {
  margin-left: auto;
  font-size: 13px;
  color: #f76b1c;
  font-weight: 600;
}
.q-title {
  font-size: 14px;
  color: #303133;
  line-height: 1.6;
  margin: 4px 0;
}
.q-options {
  font-size: 13px;
  color: #606266;
  line-height: 1.8;
  padding-left: 18px;
}
.q-answer {
  font-size: 13px;
  color: #606266;
  margin-top: 4px;
}
.q-analysis {
  font-size: 13px;
  color: #909399;
  margin-top: 4px;
}
.q-edit {
  margin-top: 12px;
  padding: 12px;
  background: #fff;
  border: 1px dashed #dcdfe6;
  border-radius: 6px;
}

.schedule-wrap {
  padding: 8px 4px 4px;
}

.schedule-tip {
  margin-bottom: 18px;
  padding: 12px 14px;
  border-radius: 10px;
  background: linear-gradient(90deg, #f0f7ff, #e8f3ff);
  border: 1px solid #d9eaff;
  font-size: 13px;
  line-height: 1.7;
  color: #41648c;
}

.schedule-unit {
  width: 100%;
  margin-top: 6px;
  font-size: 12px;
  color: #8aa4c0;
}
</style>
