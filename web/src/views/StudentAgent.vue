<template>
  <div class="agent-workspace">
    <!-- 左侧：记忆 -->
    <aside class="memory-panel">
      <div class="memory-head">
        <div class="brand-orb">智</div>
        <div class="brand-meta">
          <div class="brand-name">智学小卷</div>
          <div class="brand-status"><i class="status-dot" /> 在线 · DeepSeek</div>
        </div>
      </div>

      <button class="new-chat-btn" type="button" @click="startNewConversation">
        <el-icon><Plus /></el-icon>
        <span>新建对话</span>
      </button>

      <div class="memory-body">
        <div class="memory-title">
          <span><el-icon><CollectionTag /></el-icon>记忆</span>
        </div>

        <div class="conv-list" v-loading="loadingList">
          <template v-for="group in groupedConversations" :key="group.label">
            <div class="group-label">{{ group.label }}</div>
            <div
              v-for="c in group.items"
              :key="c.id"
              :class="['conv-item', { active: c.id === conversationId }]"
              @click="openConversation(c)"
            >
              <div class="conv-main">
                <div class="conv-title">
                  {{ c.title }}
                  <span v-if="c.session_type === 'reviewer'" class="conv-badge">复盘</span>
                </div>
                <div class="conv-meta">{{ friendlyTime(c.updated_at) }} · {{ c.message_count }} 条</div>
              </div>
              <button class="conv-del" type="button" title="删除对话" @click.stop="removeConversation(c)">
                <el-icon><Delete /></el-icon>
              </button>
            </div>
          </template>

          <div v-if="!conversations.length && !loadingList" class="memory-empty">
            <div class="empty-line" />
            <span>还没有记忆</span>
            <span class="empty-sub">发出第一个问题，小智会记住这次对话</span>
          </div>
        </div>
      </div>
    </aside>

    <!-- 中间：对话 -->
    <main class="chat-panel">
      <header class="chat-head">
        <div class="chat-head-left">
          <div class="chat-title">
            {{ currentTitle }}
            <span class="live-badge"><i />LIVE</span>
          </div>
          <div class="chat-sub">
            <span class="course-pill">通用学习助手</span>
            <span>任何问题都可以直接问，支持多轮追问</span>
          </div>
        </div>
        <div class="chat-head-right">
          <button
            v-if="conversationId"
            class="head-icon-btn danger"
            type="button"
            title="删除当前对话"
            @click="removeConversation(currentConversation)"
          >
            <el-icon><Delete /></el-icon>
          </button>
        </div>
      </header>

      <div ref="chatBoxRef" class="chat-box">
        <div v-if="!messages.length" class="welcome-panel">
          <div class="welcome-orb">
            <span class="orb-ring ring-1" />
            <span class="orb-ring ring-2" />
            <span class="orb-core">智</span>
          </div>
          <h1>你好，我是你的小智助手</h1>
          <p class="welcome-sub">任何课程、任何知识点，都可以直接问我</p>

          <div class="recommend">
            <div class="recommend-title">
              <span class="line" />
              <span>推荐问题</span>
              <span class="line" />
            </div>
            <div class="recommend-chips">
              <button
                v-for="q in quickQuestions"
                :key="q"
                type="button"
                class="recommend-chip"
                @click="usePreset(q)"
              >
                {{ q }}
              </button>
            </div>
            <div class="preset-grid">
              <button
                v-for="p in presets"
                :key="p.question"
                class="preset-card"
                type="button"
                @click="usePreset(p.question)"
              >
                <span class="preset-icon"><el-icon><component :is="p.icon" /></el-icon></span>
                <span class="preset-text">
                  <b>{{ p.title }}</b>
                  <em>{{ p.desc }}</em>
                </span>
                <el-icon class="preset-arrow"><Right /></el-icon>
              </button>
            </div>
          </div>
        </div>

        <div v-else class="message-list">
          <div
            v-for="(m, i) in messages"
            :key="i"
            :class="['msg', m.role === 'user' ? 'me' : 'ai']"
          >
            <div v-if="m.role === 'assistant'" class="msg-avatar ai">智</div>
            <div class="msg-body">
              <div class="msg-meta">
                <span>{{ m.role === 'assistant' ? '小智助手' : '我' }}</span>
                <span>{{ m.time }}</span>
              </div>
              <div
                v-if="m.role === 'assistant'"
                class="bubble ai-bubble"
                v-html="renderMarkdown(m.message)"
              />
              <div v-else class="bubble me-bubble">{{ m.message }}</div>
            </div>
            <div v-if="m.role === 'user'" class="msg-avatar me">
              {{ userStore.user?.name?.charAt(0) || '我' }}
            </div>
          </div>

          <div v-if="thinking" class="msg ai">
            <div class="msg-avatar ai">智</div>
            <div class="msg-body">
              <div class="msg-meta"><span>小智助手</span><span>正在思考</span></div>
              <div class="bubble ai-bubble thinking-bubble">
                <i /><i /><i />
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer class="composer-area">
        <div :class="['composer', { recording }]">
          <button
            class="mic-btn"
            :class="{ active: recording, unsupported: !voiceSupported }"
            type="button"
            :title="voiceSupported ? (recording ? '停止语音输入' : '语音转文字') : '当前浏览器不支持语音识别'"
            @click="toggleVoice"
          >
            <el-icon><Microphone /></el-icon>
          </button>

          <el-input
            v-model="chatText"
            type="textarea"
            :autosize="{ minRows: 1, maxRows: 5 }"
            resize="none"
            class="composer-input"
            :disabled="thinking"
            placeholder="问点什么… 例如：帮我解释一下这个概念"
            @keydown.enter.exact.prevent="sendMessage"
          />

          <button
            class="send-btn"
            type="button"
            :disabled="!canSend"
            @click="sendMessage"
          >
            <el-icon><Promotion /></el-icon>
          </button>
        </div>

        <div class="composer-meta">
          <span v-if="recording" class="listening">
            <i class="wave" /><i class="wave" /><i class="wave" />
            正在聆听，再次点击麦克风停止
          </span>
          <span v-else-if="voiceDenied" class="voice-denied">未获得麦克风权限，语音输入不可用</span>
          <span v-else>Enter 发送 · Shift + Enter 换行 · 语音需授权麦克风</span>
        </div>
      </footer>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Plus, Delete, Microphone, Promotion, CollectionTag,
  Cpu, DataAnalysis, Reading, ChatDotRound, Right
} from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import {
  sendChat, getConversations, getConversationMessages, deleteConversation
} from '@/api/chat'

const userStore = useUserStore()

const conversations = ref([])
const conversationId = ref(null)
const messages = ref([])
const chatText = ref('')
const thinking = ref(false)
const loadingList = ref(false)
const chatBoxRef = ref(null)

// 语音输入
const voiceSupported = ref(false)
const voiceDenied = ref(false)
const recording = ref(false)
let recognition = null
let voicePrefix = ''
let voiceFinal = ''

const canSend = computed(() => !!chatText.value.trim() && !thinking.value)

const currentConversation = computed(() =>
  conversations.value.find(c => c.id === conversationId.value) || null
)

const currentTitle = computed(() => currentConversation.value?.title || '新的对话')

const presets = [
  { title: '解释一个概念', desc: '换个方式讲，直到听懂', question: '帮我用简单的话解释一下这个概念', icon: Cpu },
  { title: '梳理知识框架', desc: '把零散知识串成体系', question: '帮我梳理一下这部分知识的整体框架', icon: DataAnalysis },
  { title: '出一道练习题', desc: '边练边讲，巩固理解', question: '根据我最近学的内容出一道练习题，并给出解析', icon: Reading },
  { title: '分析错题原因', desc: '找出错因，给出改进方法', question: '我总在同一类题上出错，应该怎么分析和改进？', icon: ChatDotRound }
]

const quickQuestions = [
  '怎么高效复习一门课？',
  '帮我制定一个一周学习计划',
  '遇到不会的题应该怎么分析？'
]

const groupedConversations = computed(() => {
  const reviewer = []
  const today = []
  const yesterday = []
  const week = []
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const yesterdayStart = todayStart - 86400000

  conversations.value.forEach(c => {
    // 考官复盘会话单独归为一类，便于回看
    if (c.session_type === 'reviewer') {
      reviewer.push(c)
      return
    }
    const ts = new Date(c.updated_at).getTime()
    if (Number.isNaN(ts)) return
    if (ts >= todayStart) today.push(c)
    else if (ts >= yesterdayStart) yesterday.push(c)
    else week.push(c)
  })

  return [
    { label: '考官复盘', items: reviewer },
    { label: '今天', items: today },
    { label: '昨天', items: yesterday },
    { label: '近 7 天', items: week }
  ].filter(g => g.items.length)
})

function nowTime() {
  return new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

function friendlyTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const ts = d.getTime()
  const hm = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  if (ts >= todayStart) return hm
  if (ts >= todayStart - 86400000) return `昨天 ${hm}`
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${hm}`
}

async function scrollToBottom() {
  await nextTick()
  const box = chatBoxRef.value
  if (box) box.scrollTop = box.scrollHeight
}

async function loadConversations(autoOpen = false) {
  loadingList.value = true
  try {
    const list = await getConversations({})
    conversations.value = Array.isArray(list) ? list : []
  } catch {
    conversations.value = []
  } finally {
    loadingList.value = false
  }

  if (autoOpen && !conversationId.value && conversations.value.length) {
    await openConversation(conversations.value[0])
  }
}

async function openConversation(c) {
  if (!c) return
  conversationId.value = c.id
  try {
    const res = await getConversationMessages(c.id)
    const list = res?.messages || []
    messages.value = list.map(m => ({
      role: m.role,
      message: m.message,
      time: friendlyTime(m.create_time)
    }))
  } catch {
    messages.value = []
  }
  await scrollToBottom()
}

function startNewConversation() {
  conversationId.value = null
  messages.value = []
  chatText.value = ''
  voiceDenied.value = false
}

function usePreset(text) {
  chatText.value = text
  sendMessage()
}

async function sendMessage() {
  const text = chatText.value.trim()
  if (!text || thinking.value) return
  if (recording.value) stopVoice()

  messages.value.push({ role: 'user', message: text, time: nowTime() })
  chatText.value = ''
  await scrollToBottom()

  thinking.value = true
  await scrollToBottom()
  try {
    const res = await sendChat({
      message: text,
      conversation_id: conversationId.value
    })
    if (!conversationId.value && res?.conversation_id) {
      conversationId.value = res.conversation_id
    }
    messages.value.push({
      role: 'assistant',
      message: res?.answer || '抱歉，我暂时无法回答这个问题。',
      time: nowTime()
    })
    await loadConversations(false)
  } catch {
    messages.value.push({
      role: 'assistant',
      message: '抱歉，回答失败，请稍后重试。',
      time: nowTime()
    })
  } finally {
    thinking.value = false
    await scrollToBottom()
  }
}

async function removeConversation(c) {
  if (!c) return
  try {
    await ElMessageBox.confirm(`确认删除对话「${c.title}」？删除后无法恢复。`, '清除记忆', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await deleteConversation(c.id)
    if (conversationId.value === c.id) {
      conversationId.value = null
      messages.value = []
    }
    ElMessage.success('对话已删除')
    await loadConversations(false)
  } catch {
    ElMessage.error('删除失败')
  }
}

/* ===== 语音转文字：需要系统麦克风权限 ===== */
function initVoiceSupport() {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition
  voiceSupported.value = !!Ctor && !!navigator.mediaDevices?.getUserMedia
}

async function toggleVoice() {
  if (recording.value) {
    stopVoice()
    return
  }
  if (!voiceSupported.value) {
    ElMessage.warning('当前浏览器不支持语音识别，请使用 Chrome / Edge')
    return
  }

  // 先申请系统麦克风权限
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach(track => track.stop())
    voiceDenied.value = false
  } catch {
    voiceDenied.value = true
    ElMessage.warning('未获得麦克风权限，无法使用语音转文字')
    return
  }

  startVoiceRecognition()
}

function startVoiceRecognition() {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition
  try {
    recognition = new Ctor()
  } catch {
    ElMessage.warning('语音识别初始化失败')
    return
  }

  voicePrefix = chatText.value.trim() ? chatText.value.trim() + ' ' : ''
  voiceFinal = ''

  recognition.lang = 'zh-CN'
  recognition.continuous = true
  recognition.interimResults = true

  recognition.onstart = () => {
    recording.value = true
  }

  recognition.onresult = event => {
    let interim = ''
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript
      if (event.results[i].isFinal) voiceFinal += transcript
      else interim += transcript
    }
    chatText.value = (voicePrefix + voiceFinal + interim).replace(/\s+/g, ' ').trimStart()
  }

  recognition.onerror = event => {
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      voiceDenied.value = true
      ElMessage.warning('未获得麦克风权限，无法使用语音转文字')
    } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
      ElMessage.warning('语音识别失败，请重试')
    }
    recording.value = false
  }

  recognition.onend = () => {
    recording.value = false
    recognition = null
    chatText.value = chatText.value.trim()
  }

  try {
    recognition.start()
  } catch {
    recording.value = false
    ElMessage.warning('语音识别启动失败，请重试')
  }
}

function stopVoice() {
  try {
    recognition?.stop()
  } catch (_) {}
  recording.value = false
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// 轻量 Markdown 渲染：先转义防 XSS，再处理代码块/行内代码/加粗/列表
function renderMarkdown(text) {
  if (!text) return ''
  let html = escapeHtml(text)
  html = html.replace(/```[a-zA-Z]*\n([\s\S]*?)```/g, (_m, code) => `<pre><code>${code}</code></pre>`)
  html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>')
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  html = html
    .split('\n')
    .map(line => (/^\s*([-*]|\d+\.)\s+/.test(line) ? line.replace(/^\s*([-*]|\d+\.)\s+/, '• ') : line))
    .join('\n')
  html = html.replace(/\n/g, '<br>')
  return html
}

onMounted(async () => {
  initVoiceSupport()
  // 默认进入新对话，展示欢迎语与推荐问题；历史对话从左侧记忆进入
  await loadConversations(false)
})

onBeforeUnmount(() => {
  stopVoice()
})
</script>

<style scoped>
.agent-workspace {
  display: grid;
  grid-template-columns: 252px minmax(0, 1fr);
  gap: 14px;
  height: calc(100vh - 108px);
  min-height: 580px;
}

/* ===== 左侧记忆 ===== */
.memory-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-radius: 16px;
  overflow: hidden;
  color: #dbeafe;
  background:
    radial-gradient(120% 40% at 0% 0%, rgba(125, 211, 252, 0.22), transparent 55%),
    radial-gradient(90% 38% at 100% 100%, rgba(37, 99, 235, 0.24), transparent 62%),
    linear-gradient(172deg, #0a1c33 0%, #102f57 45%, #174a86 100%);
  box-shadow: 0 16px 34px rgba(8, 27, 52, 0.28);
}

.memory-panel::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(148, 197, 255, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(148, 197, 255, 0.05) 1px, transparent 1px);
  background-size: 26px 26px;
  mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.9), transparent 78%);
  pointer-events: none;
}

.memory-head {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 18px 16px 14px;
}

.brand-orb {
  width: 40px;
  height: 40px;
  border-radius: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 17px;
  font-weight: 700;
  color: #06233f;
  background: linear-gradient(135deg, #bae6fd, #7dd3fc 55%, #38bdf8);
  box-shadow: 0 0 18px rgba(56, 189, 248, 0.5);
}

.brand-name {
  font-size: 15px;
  font-weight: 650;
  color: #f0f9ff;
  letter-spacing: 0.3px;
}

.brand-status {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 3px;
  font-size: 11px;
  color: rgba(186, 230, 253, 0.72);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #34d399;
  box-shadow: 0 0 8px rgba(52, 211, 153, 0.9);
  animation: pulseDot 2.2s ease-in-out infinite;
}

@keyframes pulseDot {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.8); }
}

.new-chat-btn {
  position: relative;
  z-index: 1;
  margin: 0 14px 14px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border-radius: 11px;
  border: 1px solid rgba(125, 211, 252, 0.32);
  background: rgba(125, 211, 252, 0.12);
  color: #e0f2fe;
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
}

.new-chat-btn:hover {
  background: rgba(125, 211, 252, 0.22);
  border-color: rgba(125, 211, 252, 0.55);
  transform: translateY(-1px);
}

.memory-body {
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 0 10px;
}

.memory-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 6px 0;
  font-size: 12px;
  color: rgba(224, 242, 254, 0.84);
  letter-spacing: 0.4px;
}

.memory-title > span:first-child {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 600;
}

.conv-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: 8px;
}

.conv-list::-webkit-scrollbar {
  width: 5px;
}

.conv-list::-webkit-scrollbar-thumb {
  background: rgba(148, 197, 255, 0.24);
  border-radius: 4px;
}

.group-label {
  padding: 10px 8px 6px;
  font-family: Consolas, Monaco, monospace;
  font-size: 10px;
  letter-spacing: 1.2px;
  color: rgba(148, 197, 255, 0.46);
}

.conv-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 10px;
  margin-bottom: 3px;
  border-radius: 9px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease;
}

.conv-item:hover {
  background: rgba(148, 197, 255, 0.09);
}

.conv-item.active {
  background: rgba(125, 211, 252, 0.14);
  border-color: rgba(125, 211, 252, 0.26);
}

.conv-item.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 2.5px;
  height: 18px;
  border-radius: 0 3px 3px 0;
  background: linear-gradient(180deg, #bae6fd, #38bdf8);
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.8);
}

.conv-main {
  flex: 1;
  min-width: 0;
}

.conv-title {
  font-size: 12.5px;
  color: rgba(240, 249, 255, 0.9);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.conv-badge {
  display: inline-block;
  margin-left: 6px;
  padding: 0 6px;
  border-radius: 8px;
  font-size: 10.5px;
  line-height: 16px;
  color: #ffe2b0;
  background: rgba(255, 184, 77, 0.18);
  border: 1px solid rgba(255, 184, 77, 0.35);
  vertical-align: middle;
}

.conv-meta {
  margin-top: 3px;
  font-size: 10.5px;
  color: rgba(186, 230, 253, 0.48);
}

.conv-del {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: rgba(186, 230, 253, 0.55);
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s ease, background 0.15s ease, color 0.15s ease;
}

.conv-item:hover .conv-del {
  opacity: 1;
}

.conv-del:hover {
  background: rgba(248, 113, 113, 0.18);
  color: #fca5a5;
}

.memory-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 34px 10px;
  font-size: 12px;
  color: rgba(224, 242, 254, 0.55);
  text-align: center;
}

.empty-line {
  width: 34px;
  height: 1px;
  margin-bottom: 6px;
  background: linear-gradient(90deg, transparent, rgba(125, 211, 252, 0.5), transparent);
}

.empty-sub {
  font-size: 10.5px;
  color: rgba(186, 230, 253, 0.38);
}

/* ===== 中间对话 ===== */
.chat-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: #fff;
  border: 1px solid #e4ebf4;
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 12px 30px rgba(31, 75, 122, 0.07);
}

.chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 15px 22px;
  border-bottom: 1px solid #eef3f9;
  background: linear-gradient(180deg, #ffffff, #fbfdff);
}

.chat-title {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 16px;
  font-weight: 650;
  color: #16324f;
  max-width: 520px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.live-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: Consolas, Monaco, monospace;
  font-size: 9px;
  letter-spacing: 1px;
  color: #0e7490;
  padding: 2px 6px;
  border-radius: 4px;
  background: #ecfeff;
  border: 1px solid #cffafe;
}

.live-badge i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #06b6d4;
  animation: pulseDot 1.8s ease-in-out infinite;
}

.chat-sub {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 5px;
  font-size: 11.5px;
  color: #94a3b8;
}

.course-pill {
  padding: 2px 8px;
  border-radius: 999px;
  background: #eef6ff;
  border: 1px solid #dcebfa;
  color: #2b6cb0;
  font-size: 11px;
}

.chat-head-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.head-icon-btn {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  border: 1px solid #e2ebf5;
  background: #fff;
  color: #55708f;
  cursor: pointer;
  transition: all 0.16s ease;
}

.head-icon-btn:hover {
  color: #174a86;
  border-color: #bcd5ef;
  background: #f5faff;
}

.head-icon-btn.danger:hover {
  color: #dc2626;
  border-color: #fecaca;
  background: #fef2f2;
}

.chat-box {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 22px 26px;
  background:
    radial-gradient(60% 46% at 50% 0%, rgba(125, 211, 252, 0.08), transparent 70%),
    #fff;
}

.chat-box::-webkit-scrollbar {
  width: 6px;
}

.chat-box::-webkit-scrollbar-thumb {
  background: #d5e2ef;
  border-radius: 6px;
}

/* 欢迎态 */
.welcome-panel {
  position: relative;
  max-width: 640px;
  margin: 3vh auto 0;
  text-align: center;
  padding-bottom: 20px;
}

.welcome-panel::before {
  content: '';
  position: absolute;
  top: -30px;
  left: 50%;
  transform: translateX(-50%);
  width: 560px;
  height: 380px;
  background-image:
    linear-gradient(rgba(15, 58, 105, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(15, 58, 105, 0.045) 1px, transparent 1px);
  background-size: 26px 26px;
  mask-image: radial-gradient(circle at 50% 30%, #000 0%, transparent 70%);
  pointer-events: none;
  z-index: 0;
}

.welcome-orb {
  position: relative;
  z-index: 1;
  width: 86px;
  height: 86px;
  margin: 0 auto 20px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.orb-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1px solid rgba(56, 189, 248, 0.35);
  animation: orbSpin 12s linear infinite;
}

.ring-2 {
  inset: -12px;
  border-style: dashed;
  border-color: rgba(37, 99, 235, 0.16);
  animation-direction: reverse;
  animation-duration: 18s;
}

@keyframes orbSpin {
  to { transform: rotate(360deg); }
}

.orb-core {
  position: relative;
  width: 62px;
  height: 62px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 23px;
  font-weight: 700;
  color: #f0f9ff;
  background: linear-gradient(135deg, #174a86, #2563a8 55%, #38bdf8);
  box-shadow:
    0 0 0 6px rgba(56, 189, 248, 0.1),
    0 12px 30px rgba(23, 74, 134, 0.28);
}

.welcome-panel h1 {
  position: relative;
  z-index: 1;
  margin: 0;
  font-size: 24px;
  font-weight: 650;
  color: #12314f;
  letter-spacing: 0.4px;
}

.welcome-sub {
  position: relative;
  z-index: 1;
  margin: 9px 0 22px;
  font-size: 14px;
  color: #7b8fa6;
}

/* 推荐问题 */
.recommend {
  position: relative;
  z-index: 1;
}

.recommend-title {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin: 4px 0 14px;
  font-size: 11.5px;
  color: #93a6b9;
  letter-spacing: 1px;
}

.recommend-title .line {
  width: 54px;
  height: 1px;
  background: linear-gradient(90deg, transparent, #d8e5f2);
}

.recommend-title .line:last-child {
  background: linear-gradient(90deg, #d8e5f2, transparent);
}

.recommend-chips {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-bottom: 16px;
}

.recommend-chip {
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid #e3edf7;
  background: #f8fbff;
  font-size: 12px;
  color: #51708d;
  cursor: pointer;
  transition: all 0.18s ease;
}

.recommend-chip:hover {
  color: #174a86;
  border-color: #bad7f1;
  background: #eef7ff;
  transform: translateY(-1px);
}

.preset-grid {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 11px;
  text-align: left;
}

.preset-card {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 13px 14px;
  border-radius: 12px;
  border: 1px solid #e6eef7;
  background: rgba(255, 255, 255, 0.9);
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.preset-card:hover {
  transform: translateY(-2px);
  border-color: #bcd8f2;
  box-shadow: 0 10px 22px rgba(30, 78, 128, 0.09);
}

.preset-icon {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #1d5ba0;
  background: linear-gradient(135deg, #eaf3ff, #d8ebfd);
}

.preset-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.preset-text b {
  font-size: 12.5px;
  font-weight: 600;
  color: #234567;
}

.preset-text em {
  font-style: normal;
  font-size: 10.5px;
  color: #92a6ba;
}

.preset-arrow {
  color: #b6c8da;
  font-size: 13px;
}

/* 消息 */
.message-list {
  max-width: 780px;
  margin: 0 auto;
}

.msg {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 20px;
  animation: msgIn 0.26s ease;
}

@keyframes msgIn {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

.msg.me {
  flex-direction: row-reverse;
}

.msg-avatar {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
}

.msg-avatar.ai {
  color: #0b3b66;
  background: linear-gradient(135deg, #e0f2fe, #bae6fd);
  box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.18);
}

.msg-avatar.me {
  color: #fff;
  background: linear-gradient(135deg, #174a86, #2f74bd);
}

.msg-body {
  max-width: 78%;
  min-width: 0;
}

.msg.me .msg-body {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.msg-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
  font-size: 10.5px;
  color: #9aabbb;
}

.msg-meta span:first-child {
  font-weight: 600;
  color: #5c7896;
}

.bubble {
  padding: 11px 15px;
  border-radius: 13px;
  font-size: 13.8px;
  line-height: 1.78;
  word-break: break-word;
}

.ai-bubble {
  background: #f6faff;
  border: 1px solid #e4eef9;
  color: #2b3a4d;
  border-top-left-radius: 4px;
}

.me-bubble {
  background: linear-gradient(135deg, #174a86, #2a6cb0);
  color: #fff;
  white-space: pre-wrap;
  border-top-right-radius: 4px;
  box-shadow: 0 6px 16px rgba(23, 74, 134, 0.18);
}

.ai-bubble :deep(pre) {
  margin: 9px 0;
  padding: 11px 13px;
  background: #0f2238;
  color: #e6edf6;
  border-radius: 9px;
  overflow-x: auto;
  font-size: 12.5px;
  line-height: 1.55;
}

.ai-bubble :deep(code) {
  font-family: Consolas, Monaco, monospace;
  background: rgba(37, 99, 235, 0.07);
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 12.5px;
}

.ai-bubble :deep(pre code) {
  background: transparent;
  padding: 0;
  color: inherit;
}

.thinking-bubble {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 14px 16px;
}

.thinking-bubble i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #7fa8cc;
  animation: typing 1.2s ease-in-out infinite;
}

.thinking-bubble i:nth-child(2) { animation-delay: 0.16s; }
.thinking-bubble i:nth-child(3) { animation-delay: 0.32s; }

@keyframes typing {
  0%, 60%, 100% { opacity: 0.35; transform: translateY(0); }
  30% { opacity: 1; transform: translateY(-3px); }
}

/* 输入区 */
.composer-area {
  padding: 12px 20px 12px;
  border-top: 1px solid #eef3f9;
  background: linear-gradient(180deg, #fbfdff, #ffffff);
}

.composer {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 8px 9px;
  border-radius: 15px;
  border: 1px solid #dfe9f3;
  background: #fff;
  box-shadow: 0 4px 16px rgba(31, 78, 128, 0.06);
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.composer:focus-within {
  border-color: #9cc4ea;
  box-shadow: 0 0 0 3px rgba(56, 132, 214, 0.09), 0 6px 18px rgba(31, 78, 128, 0.08);
}

.composer.recording {
  border-color: #f0a6a6;
  box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.08);
}

.mic-btn,
.send-btn {
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.mic-btn {
  border: 1px solid #e2ebf5;
  background: #f8fbff;
  color: #58748f;
  font-size: 16px;
}

.mic-btn:hover {
  color: #174a86;
  border-color: #bcd5ef;
  background: #eef7ff;
}

.mic-btn.unsupported {
  opacity: 0.45;
  cursor: not-allowed;
}

.mic-btn.active {
  color: #fff;
  border-color: #ef4444;
  background: linear-gradient(135deg, #ef4444, #f97316);
  box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.12);
  animation: micPulse 1.4s ease-in-out infinite;
}

@keyframes micPulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.05); }
}

.send-btn {
  border: none;
  color: #fff;
  font-size: 17px;
  background: linear-gradient(135deg, #174a86, #2a6cb0);
  box-shadow: 0 6px 14px rgba(23, 74, 134, 0.24);
}

.send-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 8px 18px rgba(23, 74, 134, 0.3);
}

.send-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  box-shadow: none;
}

.composer-input {
  flex: 1;
}

.composer-input :deep(.el-textarea__inner) {
  border: none;
  box-shadow: none !important;
  padding: 9px 4px;
  background: transparent;
  font-size: 13.5px;
  line-height: 1.6;
  color: #2b3a4d;
}

.composer-input :deep(.el-textarea__inner::placeholder) {
  color: #a7b7c8;
}

.composer-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
  padding: 0 4px;
  font-size: 10.5px;
  color: #a2b3c4;
}

.listening {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #dc2626;
  font-weight: 500;
}

.wave {
  width: 2px;
  height: 9px;
  border-radius: 2px;
  background: #ef4444;
  animation: wave 0.9s ease-in-out infinite;
}

.wave:nth-child(2) { animation-delay: 0.15s; height: 13px; }
.wave:nth-child(3) { animation-delay: 0.3s; height: 7px; }

@keyframes wave {
  0%, 100% { transform: scaleY(0.5); }
  50% { transform: scaleY(1.2); }
}

.voice-denied {
  color: #c2410c;
}

/* ===== 响应式 ===== */
@media (max-width: 980px) {
  .agent-workspace {
    grid-template-columns: 210px minmax(0, 1fr);
  }

  .chat-box {
    padding: 18px;
  }
}

@media (max-width: 760px) {
  .agent-workspace {
    grid-template-columns: 1fr;
    height: auto;
    min-height: calc(100vh - 120px);
  }

  .memory-panel {
    display: none;
  }

  .chat-panel {
    height: calc(100vh - 132px);
  }

  .preset-grid {
    grid-template-columns: 1fr;
  }

  .welcome-panel {
    margin-top: 10px;
  }
}
</style>
