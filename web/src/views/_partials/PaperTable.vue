<template>
  <TableSkeleton v-if="loading && !papers.length" :rows="6" :columns="7" />
  <el-table v-else :data="papers" border stripe v-loading="loading" style="border-radius: 8px; overflow: hidden">
    <el-table-column label="序号" type="index" width="70" align="center" />
    <el-table-column prop="title" label="试卷标题" min-width="220" align="center" show-overflow-tooltip />
    <el-table-column label="试卷类型" width="130" align="center">
      <template #default="{ row }">
        <el-tag size="small" :type="typeColor(row.paper_type)">{{ typeLabel(row.paper_type) }}</el-tag>
      </template>
    </el-table-column>
    <el-table-column prop="question_count" label="题目数" width="100" align="center">
      <template #default="{ row }">{{ row.question_count ?? '--' }}</template>
    </el-table-column>
    <el-table-column label="状态" width="110" align="center">
      <template #default="{ row }">
        <el-tag
          size="small"
          :type="Number(row.is_publish) === 1 ? 'success' : 'info'"
        >
          {{ Number(row.is_publish) === 1 ? '已发布' : '未发布' }}
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column label="开始时间" width="170" align="center">
      <template #default="{ row }">{{ formatDateTime(row.start_time) }}</template>
    </el-table-column>
    <el-table-column label="截止时间" width="170" align="center">
      <template #default="{ row }">{{ formatDateTime(row.end_time) }}</template>
    </el-table-column>
    <el-table-column label="作答时间" width="110" align="center">
      <template #default="{ row }">
        <span v-if="row.duration">{{ row.duration }} 分钟</span>
        <span v-else class="not-set">未设置</span>
      </template>
    </el-table-column>
    <el-table-column label="操作" width="430" fixed="right" align="center">
      <template #default="{ row }">
        <el-button type="primary" link size="small" @click="emit('edit-questions', row)">录入题目</el-button>
        <el-button type="primary" link size="small" @click="handlePreview(row)">预览</el-button>
        <el-button type="primary" link size="small" @click="handleEditTime(row)">修改时间</el-button>
        <el-button
          v-if="Number(row.is_publish) !== 1"
          type="success" link size="small"
          @click="handlePublish(row)"
        >发布</el-button>
        <el-button
          v-else
          type="warning" link size="small"
          @click="handleUnpublish(row)"
        >撤回</el-button>
        <el-popconfirm title="确定删除？" @confirm="handleDelete(row)">
          <template #reference>
            <el-button type="danger" link size="small">删除</el-button>
          </template>
        </el-popconfirm>
      </template>
    </el-table-column>

    <template #empty>
      <EmptyState
        icon="Document"
        title="当前课程下暂无试卷"
        desc="如果你刚创建过试卷，请检查顶部课程/学期是否停在了另一门同名课程上；也可以切换课程或学期后再看看"
      />
    </template>
  </el-table>

  <!-- 发布时间选择弹窗 -->
  <el-dialog v-model="showPublish" title="确认发布" width="420px">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      style="margin-bottom: 14px"
      title="以下为已设置的开始时间、截止时间与作答时间，确认无误后点击「确认发布」即可。"
    />
    <el-form label-width="90px">
      <el-form-item label="开始时间">
        <el-date-picker
          v-model="publishStart"
          type="datetime"
          value-format="YYYY-MM-DD HH:mm:ss"
          placeholder="选择开始时间"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="结束时间">
        <el-date-picker
          v-model="publishEnd"
          type="datetime"
          value-format="YYYY-MM-DD HH:mm:ss"
          placeholder="选择结束时间"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="作答时间">
        <el-input-number
          v-model="publishDuration"
          :min="1"
          :max="600"
          :step="5"
          controls-position="right"
          placeholder="必填"
          style="width: 100%"
        />
        <div class="duration-tip">单位：分钟，发布前必填。学生打开试卷即开始倒计时，到时自动交卷。</div>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="showPublish = false">取消</el-button>
      <el-button type="primary" :loading="publishing" @click="confirmPublish">确认发布</el-button>
    </template>
  </el-dialog>

  <!-- 修改考试时间弹窗 -->
  <el-dialog v-model="showTimeEdit" title="修改时间" width="420px">
    <el-form label-width="90px">
      <el-form-item label="开始时间">
        <el-date-picker
          v-model="timeStart"
          type="datetime"
          value-format="YYYY-MM-DD HH:mm:ss"
          placeholder="选择开始时间"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="截止时间">
        <el-date-picker
          v-model="timeEnd"
          type="datetime"
          value-format="YYYY-MM-DD HH:mm:ss"
          placeholder="选择截止时间"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="作答时间">
        <el-input-number
          v-model="timeDuration"
          :min="1"
          :max="600"
          :step="5"
          controls-position="right"
          placeholder="请输入分钟数"
          style="width: 100%"
        />
        <div class="duration-tip">单位：分钟。学生打开试卷即开始倒计时，时间到自动交卷；未设置作答时间的试卷无法发布。</div>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="showTimeEdit = false">取消</el-button>
      <el-button type="primary" :loading="savingTime" @click="confirmTimeEdit">保存</el-button>
    </template>
  </el-dialog>

  <!-- 试卷预览弹窗 -->
  <el-dialog
    v-model="previewVisible"
    :title="previewPaper?.title || '试卷预览'"
    width="840px"
    top="5vh"
    destroy-on-close
  >
    <div v-loading="previewLoading" class="paper-preview">
      <div v-if="previewPaper" class="preview-meta">
        <el-tag size="small" :type="typeColor(previewPaper.paper_type)">
          {{ typeLabel(previewPaper.paper_type) }}
        </el-tag>
        <span>共 {{ previewQuestions.length }} 题</span>
        <span>总分 {{ totalScore }} 分</span>
        <el-tag size="small" :type="Number(previewPaper.is_publish) === 1 ? 'success' : 'info'">
          {{ Number(previewPaper.is_publish) === 1 ? '已发布' : '未发布' }}
        </el-tag>
      </div>

      <div v-if="previewPaper?.file_name" class="file-bar">
        <span class="file-name">原始文件：{{ previewPaper.file_name }}</span>
        <el-button link type="primary" @click="toggleFilePreview">
          {{ showFilePreview ? '收起原卷' : '查看原卷' }}
        </el-button>
        <el-button link type="success" @click="downloadOriginal">下载</el-button>
      </div>

      <div v-if="showFilePreview" class="file-preview">
        <el-image v-if="filePreviewType === 'image'" :src="originalFileUrl" fit="contain" class="file-image" />
        <iframe v-else-if="filePreviewType === 'pdf'" :src="originalFileUrl" class="file-frame" />
        <pre v-else-if="filePreviewType === 'text'" class="file-text">{{ fileText }}</pre>
        <el-empty v-else description="该格式暂不支持在线预览，请下载后查看" />
      </div>

      <el-empty
        v-if="!previewLoading && !previewQuestions.length && !previewPaper?.file_name"
        description="该试卷暂无题目，可点击「录入题目」添加"
      />

      <div v-for="(q, idx) in previewQuestions" :key="q.id" class="preview-question">
        <div class="pq-head">
          <span class="pq-index">{{ idx + 1 }}.</span>
          <el-tag size="small" type="info">{{ questionTypeLabel(q.question_type) }}</el-tag>
          <el-tag size="small" effect="plain">{{ difficultyLabel(q.difficulty) }}</el-tag>
          <span class="pq-score">{{ q.score }} 分</span>
        </div>
        <div class="pq-title">{{ q.title }}</div>
        <div v-if="questionOptions(q).length" class="pq-options">
          <div v-for="opt in questionOptions(q)" :key="opt.key" class="pq-option">
            {{ opt.key }}. {{ opt.text }}
          </div>
        </div>
        <div class="pq-answer">参考答案：{{ q.answer || '—' }}</div>
        <div v-if="q.analysis" class="pq-analysis">解析：{{ q.analysis }}</div>
      </div>
    </div>
  </el-dialog>
</template>

<script setup>
import { ref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { getPaperDetail, publishPaper, unpublishPaper, deletePaper, updatePaperSchedule } from '@/api/paper'
import { fileUrl as buildFileUrl } from '@/utils/fileUrl'
import TableSkeleton from '@/components/TableSkeleton.vue'
import EmptyState from '@/components/EmptyState.vue'

const props = defineProps({ papers: { type: Array, default: () => [] }, loading: Boolean })
const emit = defineEmits(['reload', 'edit-questions'])

const showPublish = ref(false)
const publishing = ref(false)
const publishStart = ref(null)
const publishEnd = ref(null)
const publishDuration = ref(undefined)

const showTimeEdit = ref(false)
const savingTime = ref(false)
const timeStart = ref(null)
const timeEnd = ref(null)
const timeDuration = ref(undefined)
const timePaper = ref(null)
const currentPaper = ref(null)

function typeLabel(t) {
  return { pre_test: '摸底模拟卷', practice: 'AI补练卷', final_test: '终结性考试卷' }[t] || t
}

// 统一格式化后端返回的时间（ISO 字符串 / Date），避免直接渲染出现乱码
function formatDateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
function typeColor(t) {
  return { pre_test: 'info', practice: 'warning', final_test: 'danger' }[t] || 'primary'
}

const previewVisible = ref(false)
const previewLoading = ref(false)
const previewPaper = ref(null)
const previewQuestions = ref([])
const showFilePreview = ref(false)
const fileText = ref('')

const totalScore = computed(() =>
  previewQuestions.value.reduce((sum, q) => sum + (Number(q.score) || 0), 0)
)

const originalFileUrl = computed(() =>
  previewPaper.value?.file_path ? buildFileUrl(previewPaper.value.file_path) : ''
)

const filePreviewType = computed(() => {
  const name = previewPaper.value?.file_name || previewPaper.value?.file_path || ''
  const ext = String(name).split('.').pop().toLowerCase()
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(ext)) return 'image'
  if (ext === 'pdf') return 'pdf'
  if (['txt', 'md', 'java'].includes(ext)) return 'text'
  return 'unsupported'
})

function questionTypeLabel(t) {
  return { single: '单选题', multi: '多选题', code: '编程题', fill: '程序填空题', fix: '程序改错题' }[t] || t
}

function difficultyLabel(d) {
  return { simple: '简单', middle: '中等', hard: '困难' }[d] || d
}

function questionOptions(q) {
  return [
    { key: 'A', text: q.option_a },
    { key: 'B', text: q.option_b },
    { key: 'C', text: q.option_c },
    { key: 'D', text: q.option_d }
  ].filter(o => o.text)
}

async function loadFileText() {
  if (filePreviewType.value !== 'text' || !originalFileUrl.value) return
  try {
    const r = await fetch(originalFileUrl.value)
    fileText.value = await r.text()
  } catch {
    fileText.value = '原卷文件加载失败'
  }
}

async function toggleFilePreview() {
  showFilePreview.value = !showFilePreview.value
  if (showFilePreview.value) await loadFileText()
}

async function downloadOriginal() {
  if (!originalFileUrl.value) return
  try {
    const r = await fetch(originalFileUrl.value)
    const blob = await r.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = previewPaper.value.file_name || '试卷文件'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  } catch {
    ElMessage.error('原卷下载失败')
  }
}

async function handlePreview(row) {
  previewVisible.value = true
  previewLoading.value = true
  previewPaper.value = row
  previewQuestions.value = []
  showFilePreview.value = false
  fileText.value = ''
  try {
    const res = await getPaperDetail(row.id)
    previewPaper.value = { ...row, ...res }
    previewQuestions.value = res?.questions || []
    if (!previewQuestions.value.length && previewPaper.value.file_path) {
      showFilePreview.value = true
      await loadFileText()
    }
  } catch (e) {
    ElMessage.error(e?.message || '试卷预览失败')
  } finally {
    previewLoading.value = false
  }
}

function handlePublish(row) {
  currentPaper.value = row
  // 回填已设置的开始/截止/作答时间，发布时只需确认，保证参数一致
  publishStart.value = toPickerValue(row.start_time)
  publishEnd.value = toPickerValue(row.end_time)
  publishDuration.value = row.duration || undefined
  showPublish.value = true
}

// 统一转为日期选择器需要的 YYYY-MM-DD HH:mm:ss
function toPickerValue(value) {
  if (!value) return null
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    return value
  }
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

async function confirmPublish() {
  if (!publishDuration.value) {
    ElMessage.warning('请先设置作答时间（分钟）后再发布')
    return
  }
  publishing.value = true
  try {
    await publishPaper(currentPaper.value.id, {
      start_time: publishStart.value,
      end_time: publishEnd.value,
      duration: publishDuration.value
    })
    ElMessage.success('发布成功')
    showPublish.value = false
    emit('reload')
  } finally {
    publishing.value = false
  }
}

function handleEditTime(row) {
  timePaper.value = row
  timeStart.value = row.start_time || null
  timeEnd.value = row.end_time || null
  timeDuration.value = row.duration || undefined
  showTimeEdit.value = true
}

async function confirmTimeEdit() {
  if (!timeDuration.value) {
    ElMessage.warning('请设置作答时间（分钟）')
    return
  }
  savingTime.value = true
  try {
    await updatePaperSchedule(timePaper.value.id, {
      start_time: timeStart.value,
      end_time: timeEnd.value,
      duration: timeDuration.value
    })
    ElMessage.success('考试时间已更新')
    showTimeEdit.value = false
    emit('reload')
  } finally {
    savingTime.value = false
  }
}

async function handleUnpublish(row) {
  await unpublishPaper(row.id)
  ElMessage.success('已撤回')
  emit('reload')
}

async function handleDelete(row) {
  await deletePaper(row.id)
  ElMessage.success('删除成功')
  emit('reload')
}
</script>

<style scoped>
.paper-preview {
  min-height: 220px;
}

.preview-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 14px;
  font-size: 13px;
  color: #7a90a8;
  padding: 10px 14px;
  margin-bottom: 14px;
  background: linear-gradient(90deg, #f0f7ff, #f8fbff);
  border: 1px solid #e2edf9;
  border-radius: 10px;
}

.duration-tip {
  width: 100%;
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: #8aa4c0;
}

.not-set {
  color: #c0c4cc;
  font-size: 12px;
}

.file-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: #f5f9ff;
  border-radius: 8px;
  margin-bottom: 14px;
}

.file-name {
  flex: 1;
  font-size: 13px;
  color: #4a6a8c;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-preview {
  margin-bottom: 16px;
}

.file-image {
  width: 100%;
  max-height: 60vh;
}

.file-frame {
  width: 100%;
  height: 60vh;
  border: none;
}

.file-text {
  max-height: 55vh;
  overflow: auto;
  background: #f7f9fc;
  padding: 14px;
  border-radius: 8px;
  font-size: 13px;
  white-space: pre-wrap;
}

.preview-question {
  padding: 14px 16px;
  margin-bottom: 12px;
  background: #fbfcfe;
  border: 1px solid var(--line-soft);
  border-left: 3px solid var(--brand-accent);
  border-radius: 10px;
  transition: box-shadow 0.2s ease, transform 0.2s ease;
}

.preview-question:hover {
  box-shadow: var(--shadow-sm);
  transform: translateY(-1px);
}

.preview-question:last-child {
  margin-bottom: 0;
}

.pq-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.pq-index {
  font-weight: 600;
  color: #303133;
}

.pq-score {
  margin-left: auto;
  font-size: 12px;
  color: #e6a23c;
}

.pq-title {
  font-size: 14px;
  color: #303133;
  line-height: 1.7;
  white-space: pre-wrap;
}

.pq-options {
  margin: 8px 0 0 18px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 13px;
  color: #606266;
}

.pq-answer {
  margin-top: 8px;
  font-size: 13px;
  color: #1d5ba0;
  white-space: pre-wrap;
}

.pq-analysis {
  margin-top: 6px;
  font-size: 12px;
  color: #909399;
  line-height: 1.6;
  white-space: pre-wrap;
}
</style>
