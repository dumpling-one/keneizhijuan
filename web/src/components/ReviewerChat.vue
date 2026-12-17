<template>
  <el-dialog
    :model-value="modelValue"
    width="720px"
    top="5vh"
    class="reviewer-dialog"
    destroy-on-close
    @update:model-value="$emit('update:modelValue', $event)"
    @closed="reset"
  >
    <template #header>
      <div class="rv-head">
        <div>
          <div class="rv-title">AI 考官复盘</div>
          <div class="rv-sub" v-if="paperTitle">{{ paperTitle }}</div>
        </div>
        <el-tag v-if="topic" size="small" type="info">第 {{ topic.index + 1 }} / {{ topic.total }} 题</el-tag>
        <el-tag v-else-if="round" size="small" type="info">已进行 {{ round }} 轮</el-tag>
      </div>
    </template>

    <div v-loading="loading" class="rv-chat">
      <div v-if="topic" class="rv-topic">
        <div class="rv-topic-head">
          <span class="rv-topic-no">第 {{ topic.no }} 题</span>
          <el-tag size="small" :type="topic.type === 'code' ? 'warning' : 'info'">
            {{ topic.type === 'code' ? '编程题' : topic.type === 'fill' ? '程序填空题' : topic.type === 'fix' ? '程序改错题' : topic.type === 'multi' ? '多选题' : '单选题' }}
          </el-tag>
          <span class="rv-topic-idx">进度 {{ topic.index + 1 }} / {{ topic.total }}</span>
        </div>
        <div class="rv-topic-title">{{ topic.title }}</div>
        <div v-if="topic.options && topic.options.length" class="rv-topic-opts">
          <div v-for="(o, i) in topic.options" :key="i" class="rv-opt">
            <span class="rv-opt-key">{{ 'ABCD'[i] }}</span>{{ o }}
          </div>
        </div>
        <div class="rv-topic-mine">我的作答：{{ topic.student_answer || '未作答' }}</div>
      </div>

      <div v-if="focusPoints.length" class="rv-focus">
        <span class="rv-focus-label">本次复盘聚焦</span>
        <el-tag
          v-for="(p, i) in focusPoints.slice(0, 4)"
          :key="i"
          size="small"
          type="warning"
          effect="plain"
          class="rv-focus-tag"
        >{{ p.point }}</el-tag>
      </div>

      <div class="rv-messages">
        <div v-for="(m, i) in messages" :key="i" :class="['rv-bubble', m.role]">
          <div class="rv-avatar">{{ m.role === 'assistant' ? '考' : '我' }}</div>
          <div class="rv-content">
            <div class="rv-name">{{ m.role === 'assistant' ? 'AI 考官' : '我' }}</div>
            <div class="rv-text">{{ m.content }}</div>
            <el-tag
              v-if="m.judgement"
              size="small"
              :type="judgeTagType(m.judgement)"
              class="rv-judge"
            >{{ judgeLabel(m.judgement) }}</el-tag>
          </div>
        </div>
        <div v-if="thinking" class="rv-bubble assistant">
          <div class="rv-avatar">考</div>
          <div class="rv-content">
            <div class="rv-name">AI 考官</div>
            <div class="rv-text rv-thinking">正在判断你的理解情况…</div>
          </div>
        </div>
      </div>

      <div v-if="conclusion" class="rv-conclusion">
        <div class="rv-conclusion-title">复盘小结</div>
        <div class="rv-line"><b>已掌握：</b>{{ conclusion.mastered?.join('、') || '暂无' }}</div>
        <div class="rv-line"><b>待巩固：</b>{{ conclusion.to_improve?.join('、') || '暂无' }}</div>
        <div class="rv-line"><b>下一步：</b>{{ (conclusion.next_steps || []).join('；') || '暂无' }}</div>
      </div>
    </div>

    <template #footer>
      <div class="rv-footer">
        <el-input
          v-model="draft"
          type="textarea"
          :rows="2"
          resize="none"
          maxlength="500"
          show-word-limit
          :disabled="finished || thinking"
          placeholder="用自己的话回答考官的问题，说说你是怎么理解的"
          @keydown.enter.exact.prevent="send"
        />
        <el-button
          type="primary"
          :loading="thinking"
          :disabled="finished || !draft.trim()"
          @click="send"
        >{{ finished ? '复盘已结束' : '提交回答' }}</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { startReviewer, submitReviewerTurn } from '@/api/reviewer'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  recordId: { type: [Number, String], default: null },
  paperTitle: { type: String, default: '' }
})
defineEmits(['update:modelValue'])

const loading = ref(false)
const thinking = ref(false)
const draft = ref('')
const messages = ref([])
const focusPoints = ref([])
const round = ref(0)
const maxRound = ref(3)
const conversationId = ref(null)
const finished = ref(false)
const conclusion = ref(null)
const topic = ref(null)

function judgeLabel(j) {
  return { solid: '真懂', partial: '半懂', none: '未懂' }[j] || j
}
function judgeTagType(j) {
  return j === 'solid' ? 'success' : j === 'partial' ? 'warning' : 'danger'
}

function reset() {
  messages.value = []
  focusPoints.value = []
  draft.value = ''
  round.value = 0
  conversationId.value = null
  finished.value = false
  conclusion.value = null
  topic.value = null
  thinking.value = false
}

async function open() {
  if (!props.recordId) return
  reset()
  loading.value = true
  try {
    const res = await startReviewer(props.recordId)
    conversationId.value = res.conversation_id
    focusPoints.value = res.focus_points || []
    topic.value = res.topic || null
    round.value = res.round || 1
    maxRound.value = res.max_round || 3
    if (res.resumed && res.messages?.length) {
      messages.value = res.messages.map(m => ({
        role: m.role,
        content: m.content,
        judgement: m.judgement
      }))
      finished.value = !!res.finished
      conclusion.value = res.conclusion || null
    } else {
      messages.value = [{ role: 'assistant', content: res.question }]
    }
  } catch (e) {
    ElMessage.error('开启复盘失败，请稍后再试')
  } finally {
    loading.value = false
  }
}

async function send() {
  const text = draft.value.trim()
  if (!text || thinking.value || finished.value) return
  messages.value.push({ role: 'user', content: text })
  draft.value = ''
  thinking.value = true
  try {
    const res = await submitReviewerTurn(conversationId.value, text)
    round.value = res.round || round.value
    // 后端返回分段内容：点评、本题解析、下一题追问
    const reply = [
      res.feedback,
      res.explanation ? `本题解析：${res.explanation}` : '',
      res.next_question ? `下一题：${res.next_question}` : ''
    ].filter(Boolean).join('\n\n') || '请继续说说你的思路。'
    messages.value.push({ role: 'assistant', content: reply, judgement: res.judgement })
    if (res.topic) topic.value = res.topic
    if (res.done) {
      finished.value = true
      conclusion.value = res.conclusion
      ElMessage.success('复盘完成，小结已记录到知识点掌握度')
    }
  } catch (e) {
    ElMessage.error('提交失败，请重试')
    messages.value.pop()
    draft.value = text
  } finally {
    thinking.value = false
  }
}

watch(() => props.modelValue, visible => {
  if (visible) open()
})
</script>

<style scoped>
.rv-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.rv-title {
  font-size: 18px;
  font-weight: 700;
  color: #1c3d63;
}
.rv-sub {
  margin-top: 4px;
  font-size: 12.5px;
  color: #8197b0;
}

.rv-chat {
  min-height: 220px;
}
.rv-topic {
  margin-bottom: 14px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #f7fafd;
  border: 1px solid #e3ecf5;
}
.rv-topic-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.rv-topic-no {
  font-size: 13px;
  font-weight: 700;
  color: #1c3d63;
}
.rv-topic-idx {
  margin-left: auto;
  font-size: 12px;
  color: #8ba3bd;
}
.rv-topic-title {
  font-size: 13.5px;
  color: #22354a;
  line-height: 1.6;
}
.rv-topic-opts {
  margin-top: 8px;
  display: grid;
  gap: 4px;
}
.rv-opt {
  font-size: 12.5px;
  color: #4a6480;
}
.rv-opt-key {
  display: inline-block;
  width: 18px;
  height: 18px;
  line-height: 18px;
  text-align: center;
  border-radius: 5px;
  background: #e8f0fa;
  color: #2f6fd0;
  font-size: 11px;
  margin-right: 6px;
}
.rv-topic-mine {
  margin-top: 8px;
  font-size: 12.5px;
  color: #3f6f9e;
}
.rv-focus {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #fdf8ee;
  border: 1px dashed #f0d9a8;
  margin-bottom: 14px;
}
.rv-focus-label {
  font-size: 12.5px;
  color: #a5771a;
  font-weight: 600;
}

.rv-messages {
  max-height: 44vh;
  overflow-y: auto;
  padding-right: 4px;
}
.rv-bubble {
  display: flex;
  gap: 10px;
  margin-bottom: 16px;
}
.rv-avatar {
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(145deg, #6aa4ef, #2f6fd0);
}
.rv-bubble.user .rv-avatar {
  background: linear-gradient(145deg, #9fb3c9, #6b829a);
}
.rv-content {
  flex: 1;
  min-width: 0;
}
.rv-name {
  font-size: 12px;
  color: #8ba3bd;
  margin-bottom: 5px;
}
.rv-text {
  display: inline-block;
  max-width: 100%;
  padding: 10px 14px;
  border-radius: 4px 12px 12px 12px;
  background: #f2f7fd;
  color: #26394d;
  font-size: 13.5px;
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
}
.rv-bubble.user .rv-text {
  background: #eaf1f9;
}
.rv-thinking {
  color: #8ba3bd;
  font-style: italic;
}
.rv-judge {
  margin-left: 8px;
  vertical-align: middle;
}

.rv-conclusion {
  margin-top: 8px;
  padding: 14px 16px;
  border-radius: 12px;
  background: linear-gradient(135deg, #f3f9ff, #eef7f1);
  border: 1px solid #d9e9f6;
}
.rv-conclusion-title {
  font-size: 14px;
  font-weight: 700;
  color: #1c3d63;
  margin-bottom: 8px;
}
.rv-line {
  font-size: 13px;
  line-height: 1.9;
  color: #4a6480;
}

.rv-footer {
  display: flex;
  gap: 10px;
  align-items: flex-end;
}
.rv-footer :deep(.el-textarea) {
  flex: 1;
}
</style>
