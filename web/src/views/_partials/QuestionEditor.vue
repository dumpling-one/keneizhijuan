<template>
  <el-dialog
    :model-value="modelValue"
    :title="`手动录入题目 - ${paper?.title || ''}`"
    width="900px"
    top="5vh"
    destroy-on-close
    @update:model-value="val => emit('update:modelValue', val)"
    @open="loadDetail"
  >
    <div v-loading="loading">
      <div class="editor-toolbar">
        <div class="summary">
          共 <b>{{ questions.length }}</b> 题，总分 <b>{{ totalScore }}</b> 分
          <el-tag v-if="paper?.file_name" size="small" type="info" style="margin-left: 10px">
            试卷文件：{{ paper.file_name }}
          </el-tag>
        </div>
        <el-button type="primary" size="small" :icon="Plus" @click="openAdd">新增题目</el-button>
      </div>

      <el-table :data="questions" border stripe empty-text="还没有题目，点击右上角「新增题目」开始录入">
        <el-table-column type="index" label="#" width="50" />
        <el-table-column label="题型" width="90">
          <template #default="{ row }">{{ typeLabel(row.question_type) }}</template>
        </el-table-column>
        <el-table-column label="难度" width="90">
          <template #default="{ row }">{{ difficultyLabel(row.difficulty) }}</template>
        </el-table-column>
        <el-table-column prop="title" label="题干" min-width="260" show-overflow-tooltip />
        <el-table-column label="答案" width="100" show-overflow-tooltip>
          <template #default="{ row }">{{ row.answer || '--' }}</template>
        </el-table-column>
        <el-table-column label="分值" width="80" align="center">
          <template #default="{ row }">{{ row.score }}</template>
        </el-table-column>
        <el-table-column label="操作" width="130" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openEdit(row)">编辑</el-button>
            <el-popconfirm title="确定删除这道题？" @confirm="handleDelete(row)">
              <template #reference>
                <el-button link type="danger" size="small">删除</el-button>
              </template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">关闭</el-button>
    </template>
  </el-dialog>

  <!-- 题目表单 -->
  <el-dialog
    v-model="showForm"
    :title="editingQuestion ? '编辑题目' : '新增题目'"
    width="620px"
    append-to-body
    destroy-on-close
  >
    <el-form :model="form" :rules="rules" ref="formRef" label-width="90px">
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="题型" prop="question_type">
            <el-select v-model="form.question_type" style="width: 100%" @change="handleTypeChange">
              <el-option label="单选题" value="single" />
              <el-option label="多选题" value="multi" />
              <el-option label="编程题" value="code" />
              <el-option label="程序填空题" value="fill" />
              <el-option label="程序改错题" value="fix" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="难度" prop="difficulty">
            <el-select v-model="form.difficulty" style="width: 100%">
              <el-option label="简单" value="simple" />
              <el-option label="中等" value="middle" />
              <el-option label="困难" value="hard" />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item label="题干" prop="title">
        <el-input v-model="form.title" type="textarea" :rows="3" placeholder="请输入题目内容" />
      </el-form-item>

      <template v-if="['single', 'multi'].includes(form.question_type)">
        <el-form-item v-for="opt in ['A', 'B', 'C', 'D']" :key="opt" :label="`选项 ${opt}`">
          <el-input v-model="form[`option_${opt.toLowerCase()}`]" :placeholder="`请输入选项 ${opt}`" />
        </el-form-item>
      </template>

      <el-form-item label="参考答案" prop="answer">
        <el-input
          v-if="['single', 'multi'].includes(form.question_type)"
          v-model="form.answer"
          :placeholder="form.question_type === 'multi' ? '多选填如 A,B' : '单选填如 A'"
        />
        <el-input
          v-else
          v-model="form.answer"
          type="textarea"
          :rows="3"
          :placeholder="form.question_type === 'fill' ? '按空位顺序填写，多个空用 | 分隔' : '可填写参考代码或评分要点'"
        />
      </el-form-item>

      <el-form-item label="解析">
        <el-input v-model="form.analysis" type="textarea" :rows="2" placeholder="选填" />
      </el-form-item>

      <el-form-item label="分值" prop="score">
        <el-input-number v-model="form.score" :min="1" :max="100" />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="showForm = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="handleSave">保存题目</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { getPaperDetail, addQuestion, updateQuestion, deleteQuestion } from '@/api/paper'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  paperId: { type: [Number, String], default: null }
})
const emit = defineEmits(['update:modelValue', 'reload'])

const loading = ref(false)
const saving = ref(false)
const paper = ref(null)
const questions = ref([])

const showForm = ref(false)
const editingQuestion = ref(null)
const formRef = ref(null)
const form = reactive({
  question_type: 'single',
  difficulty: 'simple',
  title: '',
  option_a: '',
  option_b: '',
  option_c: '',
  option_d: '',
  answer: '',
  analysis: '',
  score: 3
})

const rules = {
  question_type: [{ required: true, message: '请选择题型', trigger: 'change' }],
  difficulty: [{ required: true, message: '请选择难度', trigger: 'change' }],
  title: [{ required: true, message: '请输入题干', trigger: 'blur' }],
  score: [{ required: true, message: '请输入分值', trigger: 'change' }]
}

const totalScore = computed(() =>
  questions.value.reduce((sum, q) => sum + (Number(q.score) || 0), 0)
)

function typeLabel(t) {
  return { single: '单选题', multi: '多选题', code: '编程题', fill: '程序填空题', fix: '程序改错题' }[t] || t
}
function difficultyLabel(d) {
  return { simple: '简单', middle: '中等', hard: '困难' }[d] || d
}

async function loadDetail() {
  if (!props.paperId) return
  loading.value = true
  try {
    const res = await getPaperDetail(props.paperId)
    paper.value = res
    questions.value = res?.questions || []
  } finally {
    loading.value = false
  }
}

function resetForm() {
  form.question_type = 'single'
  form.difficulty = 'simple'
  form.title = ''
  form.option_a = ''
  form.option_b = ''
  form.option_c = ''
  form.option_d = ''
  form.answer = ''
  form.analysis = ''
  form.score = 3
}

function openAdd() {
  editingQuestion.value = null
  resetForm()
  showForm.value = true
}

function openEdit(row) {
  editingQuestion.value = row
  form.question_type = row.question_type
  form.difficulty = row.difficulty
  form.title = row.title
  form.option_a = row.option_a || ''
  form.option_b = row.option_b || ''
  form.option_c = row.option_c || ''
  form.option_d = row.option_d || ''
  form.answer = row.answer || ''
  form.analysis = row.analysis || ''
  form.score = Number(row.score) || 3
  showForm.value = true
}

function handleTypeChange(type) {
  if (editingQuestion.value) return
  form.score = type === 'code' ? 10 : type === 'multi' ? 4 : type === 'fill' ? 4 : type === 'fix' ? 6 : 3
}

async function handleSave() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    if (editingQuestion.value) {
      await updateQuestion(props.paperId, editingQuestion.value.id, { ...form })
      ElMessage.success('题目已更新')
    } else {
      await addQuestion(props.paperId, { ...form })
      ElMessage.success('题目已添加')
    }
    showForm.value = false
    await loadDetail()
    emit('reload')
  } finally {
    saving.value = false
  }
}

async function handleDelete(row) {
  await deleteQuestion(props.paperId, row.id)
  ElMessage.success('题目已删除')
  await loadDetail()
  emit('reload')
}
</script>

<style scoped>
.editor-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.summary {
  font-size: 14px;
  color: #606266;
}

.summary b {
  color: #1d5ba0;
}
</style>
