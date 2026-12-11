<template>
  <div class="settings">
    <PageHeader
      title="系统设置"
      desc="管理个人信息、AI 服务与账号安全"
      badge="安全中心"
    />

    <el-row :gutter="18" class="top-row">
      <!-- 个人信息 -->
      <el-col :xs="24" :md="12">
        <el-card shadow="never" class="setting-card profile-card">
          <template #header>
            <div class="card-title">
              <el-icon><User /></el-icon>个人信息
            </div>
          </template>

          <div class="avatar-block">
            <el-upload
              :show-file-list="false"
              :http-request="handleAvatarUpload"
              accept="image/*"
              class="avatar-uploader"
            >
              <el-avatar :size="84" :src="avatarUrl" class="profile-avatar">
                {{ userStore.user?.name?.charAt(0) || 'U' }}
              </el-avatar>
              <div class="avatar-mask">
                <el-icon><Camera /></el-icon>
                <span>{{ avatarUploading ? '上传中' : '更换头像' }}</span>
              </div>
            </el-upload>
            <div class="avatar-tip">
              <div class="avatar-name">{{ userStore.user?.name || '--' }}</div>
              <div class="avatar-sub">点击头像即可更换，支持 JPG / PNG，不超过 2MB</div>
            </div>
          </div>

          <div class="info-list">
            <div class="info-row">
              <span class="info-label">姓名</span>
              <span class="info-value">{{ userStore.user?.name || '--' }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">角色</span>
              <el-tag size="small" :type="userStore.isLeader ? 'warning' : 'primary'">
                {{ userStore.isLeader ? '课程组长' : '教师' }}
              </el-tag>
            </div>
            <div class="info-row">
              <span class="info-label">账号</span>
              <span class="info-value">{{ userStore.user?.account || '--' }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">密码</span>
              <span class="info-value pwd-text">••••••••</span>
              <el-button type="primary" link :icon="Lock" @click="openPwdDialog">修改密码</el-button>
            </div>
          </div>
        </el-card>
      </el-col>

      <!-- AI 服务配置（仅课程组长） -->
      <el-col v-if="userStore.isLeader" :xs="24" :md="12">
        <el-card shadow="never" class="setting-card">
          <template #header>
            <div class="card-title">
              <el-icon><MagicStick /></el-icon>AI 服务配置
              <el-tag
                size="small"
                :type="aiConfig.enabled ? 'success' : 'info'"
                style="margin-left: 8px"
              >
                {{ aiConfig.enabled ? '运行中' : '已停用' }}
              </el-tag>
            </div>
          </template>

          <div class="ai-body" v-loading="aiLoading">
            <div class="ai-provider">
              <div class="ai-logo">DS</div>
              <div>
                <div class="ai-provider-name">{{ aiConfig.provider }}</div>
                <div class="ai-model-name">{{ aiConfig.model }}</div>
              </div>
              <el-tag size="small" effect="plain" class="ai-default-tag">默认启用</el-tag>
            </div>

            <div class="ai-switch-row">
              <div>
                <div class="ai-switch-title">启用 AI 出题服务</div>
                <div class="ai-switch-desc">关闭后，学生端考前练习、AI 定向补练及教师端 AI 生成题目将暂停使用</div>
              </div>
              <el-switch
                v-model="aiConfig.enabled"
                :loading="aiSaving"
                :disabled="aiLoading"
                @change="handleToggleAI"
              />
            </div>

            <div class="ai-key-block">
              <div class="ai-key-head">
                <span>API Key</span>
                <em>仅课程组长可见</em>
              </div>
              <div class="ai-key-row">
                <el-input
                  v-model="aiConfig.apiKey"
                  :type="showApiKey ? 'text' : 'password'"
                  :disabled="aiLoading"
                  placeholder="请输入 API Key（sk-...）"
                  autocomplete="new-password"
                  spellcheck="false"
                  @input="keyDirty = true"
                >
                  <template #prefix>
                    <el-icon><Key /></el-icon>
                  </template>
                  <template #suffix>
                    <el-button link class="ai-eye" :title="showApiKey ? '隐藏' : '显示'" @click="showApiKey = !showApiKey">
                      <el-icon>
                        <Hide v-if="showApiKey" />
                        <View v-else />
                      </el-icon>
                    </el-button>
                  </template>
                </el-input>
                <el-button
                  type="primary"
                  :loading="keySaving"
                  :disabled="!keyDirty || aiLoading"
                  @click="handleSaveKey"
                >保存</el-button>
              </div>
              <div class="ai-key-foot">
                <span>保存后立即写入后端并生效，无需重启服务</span>
                <el-button link type="primary" :loading="aiTesting" @click="handleTestAI">测试连接</el-button>
              </div>
            </div>

            <div class="ai-capability">
              <span class="ai-cap-title">能力覆盖</span>
              <div class="ai-cap-tags">
                <span class="ai-cap-tag">文档解析</span>
                <span class="ai-cap-tag">智能出题</span>
                <span class="ai-cap-tag">错题解析</span>
                <span class="ai-cap-tag">课程答疑</span>
              </div>
            </div>

            <el-alert
              :title="aiConfig.enabled ? 'AI 服务已开启，可正常生成题目' : 'AI 服务已关闭，相关出题功能不可用'"
              :type="aiConfig.enabled ? 'success' : 'warning'"
              :closable="false"
              show-icon
            />
          </div>
        </el-card>
      </el-col>

      <!-- 设备与操作监控（仅课程组长） -->
      <el-col v-if="userStore.isLeader" :xs="24" :md="24">
        <el-card shadow="never" class="setting-card monitor-card">
          <template #header>
            <div class="card-title">
              <el-icon><Monitor /></el-icon>设备与操作监控
              <el-badge :value="onlineUsers.length" class="online-badge" type="success" />
              <div class="monitor-head-right">
                <span class="monitor-tip">自动识别各前端来源 · 日志仅保留 48 小时</span>
                <el-button :icon="Refresh" circle size="small" :loading="onlineLoading" @click="loadOnline" title="刷新" />
              </div>
            </div>
          </template>

          <el-table :data="onlineUsers" v-loading="onlineLoading" empty-text="当前没有在线用户" size="default">
            <el-table-column label="用户" min-width="160">
              <template #default="{ row }">
                <div class="mon-user">
                  <el-avatar :size="32">{{ (row.name || '?').charAt(0) }}</el-avatar>
                  <div>
                    <div class="mon-name">
                      {{ row.name }}
                      <el-tag size="small" :type="row.role === 'student' ? '' : (row.role === 'teacher' ? 'warning' : 'danger')">
                        {{ roleLabel(row.role) }}
                      </el-tag>
                    </div>
                    <div class="mon-sub">{{ row.account }}{{ row.class_name ? ' · ' + row.class_name : '' }}</div>
                  </div>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="来源系统" width="170">
              <template #default="{ row }">
                <el-tag size="small" effect="plain">{{ row.last_source || 'Web' }}</el-tag>
                <div class="mon-sub" style="margin-top: 4px">{{ row.last_client || '--' }}</div>
              </template>
            </el-table-column>
            <el-table-column label="最后活跃" width="160">
              <template #default="{ row }">{{ fmtTime(row.last_active_at) }}</template>
            </el-table-column>
            <el-table-column label="今日操作" width="90" align="center">
              <template #default="{ row }"><b>{{ row.today_ops }}</b></template>
            </el-table-column>
            <el-table-column label="最后登录" width="160">
              <template #default="{ row }">{{ fmtTime(row.last_login_at) }}</template>
            </el-table-column>
            <el-table-column label="IP" width="130">
              <template #default="{ row }"><span class="mon-ip">{{ row.last_ip || '--' }}</span></template>
            </el-table-column>
            <el-table-column label="操作" width="140" fixed="right">
              <template #default="{ row }">
                <el-button type="primary" link :icon="View" @click="openDetail(row)">详情</el-button>
                <el-button type="danger" link :icon="Delete" :loading="rollingBack" @click="handleRollback(row)">撤回</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>

      <!-- 修改学生密码 -->
      <el-col :xs="24" :md="24">
        <el-card shadow="never" class="setting-card">
          <template #header>
            <div class="card-title">
              <el-icon><Key /></el-icon>修改学生密码
              <el-tag size="small" type="info" style="margin-left: 8px">无需原密码</el-tag>
            </div>
          </template>

          <el-form
            ref="studentPwdFormRef"
            :model="studentForm"
            :rules="studentRules"
            label-position="top"
            class="pwd-form-row"
          >
            <el-form-item label="选择学生" prop="studentId" class="pwd-item student-item">
              <el-select
                v-model="studentForm.studentId"
                filterable
                placeholder="搜索姓名或账号"
                style="width: 100%"
              >
                <el-option
                  v-for="s in students"
                  :key="s.id"
                  :label="`${s.name}（${s.account}）${s.class_name ? ' · ' + s.class_name : ''}`"
                  :value="s.id"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="新密码" prop="newPassword" class="pwd-item">
              <el-input
                v-model="studentForm.newPassword"
                type="password"
                show-password
                placeholder="至少 6 位"
              />
            </el-form-item>
            <el-form-item label="确认新密码" prop="confirmPassword" class="pwd-item">
              <el-input
                v-model="studentForm.confirmPassword"
                type="password"
                show-password
                placeholder="请再次输入新密码"
                @keyup.enter="resetStudentPwd"
              />
            </el-form-item>
            <el-form-item class="pwd-item pwd-action">
              <el-button type="primary" :loading="resetting" @click="resetStudentPwd">
                确认修改
              </el-button>
            </el-form-item>
          </el-form>
          <el-alert
            class="pwd-tip"
            title="修改成功后，学生可直接使用新密码登录，无需原密码。"
            type="info"
            :closable="false"
            show-icon
          />
        </el-card>
      </el-col>

      <!-- 修改教师密码（仅课程组长） -->
      <el-col v-if="userStore.isLeader" :xs="24" :md="24">
        <el-card shadow="never" class="setting-card">
          <template #header>
            <div class="card-title">
              <el-icon><Key /></el-icon>修改教师密码
              <el-tag size="small" type="info" style="margin-left: 8px">无需原密码</el-tag>
            </div>
          </template>

          <el-form
            ref="teacherPwdFormRef"
            :model="teacherForm"
            :rules="teacherRules"
            label-position="top"
            class="pwd-form-row"
          >
            <el-form-item label="选择教师" prop="teacherId" class="pwd-item student-item">
              <el-select
                v-model="teacherForm.teacherId"
                filterable
                placeholder="搜索姓名或账号"
                style="width: 100%"
              >
                <el-option
                  v-for="t in teachers"
                  :key="t.id"
                  :label="`${t.name}（${t.account}）`"
                  :value="t.id"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="新密码" prop="newPassword" class="pwd-item">
              <el-input
                v-model="teacherForm.newPassword"
                type="password"
                show-password
                placeholder="至少 6 位"
              />
            </el-form-item>
            <el-form-item label="确认新密码" prop="confirmPassword" class="pwd-item">
              <el-input
                v-model="teacherForm.confirmPassword"
                type="password"
                show-password
                placeholder="请再次输入新密码"
                @keyup.enter="resetTeacherPwd"
              />
            </el-form-item>
            <el-form-item class="pwd-item pwd-action">
              <el-button type="primary" :loading="resettingTeacher" @click="resetTeacherPwd">
                确认修改
              </el-button>
            </el-form-item>
          </el-form>
          <el-alert
            class="pwd-tip"
            title="课程组长可重置所有教师密码；教师本人只能通过个人信息中的“修改密码”修改自己的密码。"
            type="info"
            :closable="false"
            show-icon
          />
        </el-card>
      </el-col>
    </el-row>

    <!-- 操作详情抽屉 -->
    <el-drawer v-model="detailVisible" :title="detailUser ? `操作详情 · ${detailUser.name}` : '操作详情'" size="640px" destroy-on-close>
      <div v-if="detailUser" class="log-meta">
        <el-tag>账号：{{ detailUser.account }}</el-tag>
        <el-tag type="info">角色：{{ roleLabel(detailUser.role) }}</el-tag>
        <el-tag type="info" effect="plain">共 {{ logTotal }} 条记录</el-tag>
      </div>
      <el-table :data="logList" v-loading="logLoading" size="small" empty-text="暂无操作记录">
        <el-table-column label="时间" width="160">
          <template #default="{ row }">{{ fmtTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="80">
          <template #default="{ row }"><el-tag size="small" :type="actionTag(row.action)">{{ actionLabel(row.action) }}</el-tag></template>
        </el-table-column>
        <el-table-column label="内容" min-width="220">
          <template #default="{ row }">
            <div class="log-label">{{ row.label }}</div>
            <div class="log-path">{{ row.path }}</div>
          </template>
        </el-table-column>
        <el-table-column label="来源系统" width="160">
          <template #default="{ row }">
            <div>{{ row.client || '--' }}</div>
            <div class="log-path">{{ row.source || '--' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="80">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'rolled_back' ? 'info' : 'success'" effect="plain">
              {{ row.status === 'rolled_back' ? '已撤回' : '正常' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
      <div v-if="logTotal > logPageSize" class="log-pager">
        <el-pagination background layout="prev, pager, next" :total="logTotal" :page-size="logPageSize" v-model:current-page="logPage" @current-change="loadLogs" />
      </div>
    </el-drawer>

    <!-- 修改本人密码弹窗 -->
    <el-dialog v-model="pwdDialogVisible" title="修改密码" width="460px" destroy-on-close>
      <el-form ref="pwdFormRef" :model="pwdForm" :rules="pwdRules" label-position="top">
        <el-form-item label="原密码" prop="oldPassword">
          <el-input v-model="pwdForm.oldPassword" type="password" show-password placeholder="请输入原密码" />
        </el-form-item>
        <el-form-item label="新密码" prop="newPassword">
          <el-input v-model="pwdForm.newPassword" type="password" show-password placeholder="至少 6 位" />
        </el-form-item>
        <el-form-item label="确认新密码" prop="confirmPassword">
          <el-input v-model="pwdForm.confirmPassword" type="password" show-password placeholder="请再次输入新密码" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="pwdDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingPwd" @click="changePassword">确认修改</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { User, Lock, Key, Camera, MagicStick, View, Hide, Monitor, Refresh, Delete } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { fileUrl as buildFileUrl } from '@/utils/fileUrl'
import {
  changePassword as changePwdApi,
  uploadAvatar,
  resetStudentPassword,
  resetTeacherPassword,
  getUserList
} from '@/api/user'
import { getAIConfig, updateAIConfig, testAIConfig } from '@/api/ai'
import { getOnlineUsers, getOperationLogs, getRollbackPreview, doRollback } from '@/api/admin'
import PageHeader from '@/components/PageHeader.vue'

const userStore = useUserStore()

// ===== 头像 =====
const avatarUploading = ref(false)
const avatarUrl = computed(() =>
  userStore.user?.avatar ? buildFileUrl(userStore.user.avatar) : ''
)

async function handleAvatarUpload({ file }) {
  if (!file.type.startsWith('image/')) return ElMessage.warning('请选择图片文件')
  if (file.size > 2 * 1024 * 1024) return ElMessage.warning('图片不能超过 2MB')
  avatarUploading.value = true
  try {
    const res = await uploadAvatar(file)
    userStore.updateUser({ avatar: res.avatar })
    ElMessage.success('头像已更新')
  } finally {
    avatarUploading.value = false
  }
}

// ===== AI 服务配置 =====
const aiLoading = ref(false)
const aiSaving = ref(false)
const keySaving = ref(false)
const keyDirty = ref(false)
const showApiKey = ref(false)
const aiTesting = ref(false)
const aiConfig = reactive({ provider: 'DeepSeek', model: 'deepseek-flash', enabled: true, apiKey: '' })

async function loadAIConfig() {
  if (!userStore.isLeader) return
  aiLoading.value = true
  try {
    const res = await getAIConfig()
    Object.assign(aiConfig, res || {})
    keyDirty.value = false
    showApiKey.value = false
  } finally {
    aiLoading.value = false
  }
}

async function handleToggleAI(val) {
  aiSaving.value = true
  try {
    const res = await updateAIConfig({ enabled: val })
    Object.assign(aiConfig, res || {})
    ElMessage.success(val ? 'AI 出题服务已启用' : 'AI 出题服务已关闭')
  } catch (e) {
    aiConfig.enabled = !val
  } finally {
    aiSaving.value = false
  }
}

async function handleSaveKey() {
  const key = (aiConfig.apiKey || '').trim()
  if (!key) {
    ElMessage.warning('请输入 API Key')
    return
  }
  keySaving.value = true
  try {
    const res = await updateAIConfig({ apiKey: key })
    Object.assign(aiConfig, res || {})
    keyDirty.value = false
    ElMessage.success('API Key 已保存，立即生效')
  } finally {
    keySaving.value = false
  }
}

async function handleTestAI() {
  aiTesting.value = true
  try {
    const res = await testAIConfig()
    ElMessage.success(`连接正常：${res.provider} / ${res.model}（${res.latency}ms）`)
  } finally {
    aiTesting.value = false
  }
}

// ===== 学生列表与重置密码 =====
const students = ref([])
const resetting = ref(false)
const studentPwdFormRef = ref(null)
const studentForm = reactive({ studentId: null, newPassword: '', confirmPassword: '' })
const studentRules = {
  studentId: [{ required: true, message: '请选择学生', trigger: 'change' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '新密码至少 6 位', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_, value, cb) => {
        if (value !== studentForm.newPassword) cb(new Error('两次输入的密码不一致'))
        else cb()
      },
      trigger: 'blur'
    }
  ]
}

async function loadStudents() {
  const res = await getUserList({ role: 'student' }).catch(() => [])
  students.value = Array.isArray(res) ? res : (res?.list || [])
}

// ===== 教师列表与重置教师密码 =====
const teachers = ref([])
const resettingTeacher = ref(false)
const teacherPwdFormRef = ref(null)
const teacherForm = reactive({ teacherId: null, newPassword: '', confirmPassword: '' })
const teacherRules = {
  teacherId: [{ required: true, message: '请选择教师', trigger: 'change' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '新密码至少 6 位', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_, value, cb) => {
        if (value !== teacherForm.newPassword) cb(new Error('两次输入的密码不一致'))
        else cb()
      },
      trigger: 'blur'
    }
  ]
}

async function loadTeachers() {
  if (!userStore.isLeader) return
  const res = await getUserList({ role: 'teacher' }).catch(() => [])
  teachers.value = Array.isArray(res) ? res : (res?.list || [])
}

async function resetTeacherPwd() {
  const valid = await teacherPwdFormRef.value.validate().catch(() => false)
  if (!valid) return
  resettingTeacher.value = true
  try {
    await resetTeacherPassword({
      teacher_id: teacherForm.teacherId,
      newPassword: teacherForm.newPassword
    })
    ElMessage.success('教师密码已重置')
    teacherPwdFormRef.value.resetFields()
  } finally {
    resettingTeacher.value = false
  }
}

async function resetStudentPwd() {
  const valid = await studentPwdFormRef.value.validate().catch(() => false)
  if (!valid) return
  resetting.value = true
  try {
    await resetStudentPassword({
      student_id: studentForm.studentId,
      newPassword: studentForm.newPassword
    })
    ElMessage.success('学生密码已重置，可直接用新密码登录')
    studentPwdFormRef.value.resetFields()
  } finally {
    resetting.value = false
  }
}

// ===== 修改本人密码 =====
const pwdDialogVisible = ref(false)
const pwdFormRef = ref(null)
const savingPwd = ref(false)
const pwdForm = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })
const pwdRules = {
  oldPassword: [{ required: true, message: '请输入原密码', trigger: 'blur' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_, value, cb) => {
        if (value !== pwdForm.newPassword) cb(new Error('两次密码不一致'))
        else cb()
      },
      trigger: 'blur'
    }
  ]
}

function openPwdDialog() {
  pwdForm.oldPassword = ''
  pwdForm.newPassword = ''
  pwdForm.confirmPassword = ''
  pwdDialogVisible.value = true
}

async function changePassword() {
  const valid = await pwdFormRef.value.validate().catch(() => false)
  if (!valid) return
  savingPwd.value = true
  try {
    await changePwdApi({ oldPassword: pwdForm.oldPassword, newPassword: pwdForm.newPassword })
    ElMessage.success('密码修改成功')
    pwdDialogVisible.value = false
  } finally {
    savingPwd.value = false
  }
}

// ===== 设备与操作监控（仅课程组长） =====
const onlineUsers = ref([])
const onlineLoading = ref(false)
const rollingBack = ref(false)
let pollTimer = null
const monitorInitialized = ref(false)

const detailVisible = ref(false)
const detailUser = ref(null)
const logList = ref([])
const logTotal = ref(0)
const logPage = ref(1)
const logPageSize = 20
const logLoading = ref(false)

function roleLabel(r) {
  return { leader: '课程组长', teacher: '教师', student: '学生', staff: '管理员' }[r] || r || '--'
}
function actionTag(a) {
  return { create: 'success', update: 'warning', delete: 'danger', login: 'primary', logout: 'info', rollback: 'info' }[a] || 'info'
}
function actionLabel(a) {
  return { create: '新增', update: '修改', delete: '删除', login: '登录', logout: '退出', rollback: '撤回' }[a] || a
}
function fmtTime(t) {
  if (!t) return '--'
  const d = new Date(t)
  if (isNaN(d.getTime())) return '--'
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

async function loadOnline() {
  onlineLoading.value = true
  try {
    const list = (await getOnlineUsers()) || []
    const prev = new Set(onlineUsers.value.map(u => u.id))
    onlineUsers.value = list
    // 新上线提示（首次加载不提示，避免刷屏）
    if (monitorInitialized.value) {
      list
        .filter(u => !prev.has(u.id) && u.id !== userStore.user?.id)
        .forEach(u => {
          ElMessage({
            type: 'success',
            message: `新上线：${u.name}（${roleLabel(u.role)}）· ${u.last_source || 'Web'}`
          })
        })
    }
    monitorInitialized.value = true
  } catch (e) {
    // 静默失败
  } finally {
    onlineLoading.value = false
  }
}

async function openDetail(user) {
  detailUser.value = user
  logPage.value = 1
  logList.value = []
  detailVisible.value = true
  await loadLogs()
}

async function loadLogs() {
  if (!detailUser.value) return
  logLoading.value = true
  try {
    const res = (await getOperationLogs({ user_id: detailUser.value.id, page: logPage.value, page_size: logPageSize })) || {}
    logList.value = res.list || []
    logTotal.value = res.total || 0
  } finally {
    logLoading.value = false
  }
}

async function handleRollback(user) {
  const prev = await getRollbackPreview(user.id).catch(() => null)
  const parts = []
  if (prev) {
    if (prev.paper_count) parts.push(`试卷 ${prev.paper_count} 份`)
    if (prev.resource_count) parts.push(`课程资源 ${prev.resource_count} 个`)
    if (prev.chat_count) parts.push(`答疑对话 ${prev.chat_count} 条`)
  }
  const msg =
    `确定撤回【${user.name}】的所有新建操作吗？\n\n` +
    `将删除该用户创建的：${parts.length ? parts.join('、') : '（暂无可撤回的新建数据）'}\n\n` +
    `此操作不可恢复，确定执行？`
  try {
    await ElMessageBox.confirm(msg, '一键撤回确认', {
      type: 'warning',
      confirmButtonText: '确认撤回',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  rollingBack.value = true
  try {
    const sum = (await doRollback(user.id)) || {}
    ElMessage.success(`撤回完成：删除试卷 ${sum.papers || 0} 份、资源 ${sum.resources || 0} 个、对话 ${sum.chats || 0} 条`)
    loadOnline()
    if (detailVisible.value) loadLogs()
  } finally {
    rollingBack.value = false
  }
}

onMounted(() => {
  loadAIConfig()
  loadStudents()
  loadTeachers()
  if (userStore.isLeader) {
    loadOnline()
    pollTimer = setInterval(loadOnline, 15000)
  }
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<style scoped>
.settings {
  max-width: 1180px;
  margin: 0 auto;
}

.settings-hero {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24px 28px;
  margin-bottom: 18px;
  border-radius: 16px;
  background: var(--brand-gradient);
  color: #fff;
  box-shadow: 0 12px 30px rgba(16, 47, 87, 0.28);
}

.settings-hero::after {
  content: '';
  position: absolute;
  right: -50px;
  top: -80px;
  width: 230px;
  height: 230px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
}

.settings-hero > div {
  position: relative;
  z-index: 1;
}

.settings-hero h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 1px;
}

.settings-hero p {
  margin: 6px 0 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.82);
}

.hero-badge {
  padding: 7px 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  border: 1px solid rgba(255, 255, 255, 0.35);
  font-size: 12px;
  letter-spacing: 1px;
  backdrop-filter: blur(4px);
}

.setting-card {
  border-radius: 16px;
  border: 1px solid #eef3f9;
  box-shadow: 0 6px 18px rgba(31, 92, 158, 0.06);
  margin-bottom: 18px;
  transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
}

/* 顶行：个人信息与 AI 配置等高对齐 */
.top-row {
  align-items: stretch;
}

.top-row :deep(.el-col) {
  display: flex;
}

.top-row .setting-card {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.top-row .setting-card :deep(.el-card__body) {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.setting-card:hover {
  transform: translateY(-2px);
  border-color: #dcebfd;
  box-shadow: 0 14px 30px rgba(31, 92, 158, 0.1);
}

.setting-card :deep(.el-card__header) {
  background: linear-gradient(180deg, #f8fbff, #ffffff);
  border-bottom: 1px solid #eef3f9;
  padding: 15px 20px;
}

.card-title {
  display: flex;
  align-items: center;
  font-size: 15px;
  font-weight: 700;
  color: #17324d;
}

.card-title .el-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin-right: 9px;
  border-radius: 9px;
  color: var(--brand-accent);
  background: linear-gradient(135deg, #eaf3ff, #dbeafe);
  font-size: 16px;
}

/* 头像 */
.avatar-block {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 6px 0 16px;
}

.avatar-uploader {
  position: relative;
  width: 84px;
  height: 84px;
  border-radius: 50%;
  overflow: hidden;
  cursor: pointer;
}

.profile-avatar {
  background: linear-gradient(135deg, #174a86, #3d7bbd);
  font-size: 32px;
}

.avatar-mask {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  background: rgba(17, 45, 78, 0.55);
  color: #fff;
  font-size: 11px;
  opacity: 0;
  transition: opacity 0.2s;
}

.avatar-uploader:hover .avatar-mask {
  opacity: 1;
}

.avatar-name {
  font-size: 17px;
  font-weight: 600;
  color: #24364b;
}

.avatar-sub {
  margin-top: 6px;
  font-size: 12px;
  color: #91a4b8;
}

/* 信息列表 */
.info-list {
  padding: 4px 0;
}

.info-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px dashed #ebeef5;
}

.info-row:last-child {
  border-bottom: none;
}

.info-label {
  width: 60px;
  font-size: 13px;
  color: #909399;
}

.info-value {
  font-size: 14px;
  color: #303133;
  font-weight: 500;
}

.pwd-text {
  letter-spacing: 2px;
  color: #606266;
}

.info-row .el-button {
  margin-left: auto;
}

/* AI 配置 */
.ai-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ai-body > .el-alert {
  margin-top: auto;
}

.ai-provider {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 12px;
  background: linear-gradient(135deg, #f0f7ff, #f8fbff);
  border: 1px solid #e2eefc;
}

.ai-logo {
  width: 42px;
  height: 42px;
  border-radius: 10px;
  background: linear-gradient(135deg, #174a86, #3d7bbd);
  color: #fff;
  font-weight: 700;
  font-size: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ai-provider-name {
  font-size: 15px;
  font-weight: 600;
  color: #24364b;
}

.ai-model-name {
  margin-top: 2px;
  font-size: 12px;
  color: #7c93a9;
}

.ai-default-tag {
  margin-left: auto;
}

.ai-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 14px 16px;
  border-radius: 12px;
  background: #fafcff;
  border: 1px solid #eef3f9;
}

.ai-switch-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.ai-switch-desc {
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
  line-height: 1.6;
}

/* API Key */
.ai-key-block {
  padding: 13px 14px;
  border-radius: 12px;
  border: 1px solid #e7eef7;
  background: linear-gradient(180deg, #fbfdff, #f8fbff);
}

.ai-key-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 9px;
  font-size: 12.5px;
  font-weight: 600;
  color: #41648c;
}

.ai-key-head em {
  font-style: normal;
  font-size: 10.5px;
  font-weight: 400;
  color: #9aabbb;
}

.ai-key-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ai-key-row .el-input {
  flex: 1;
}

.ai-key-row :deep(.el-input__inner) {
  font-family: Consolas, Monaco, monospace;
  font-size: 12.5px;
  letter-spacing: 0.4px;
}

.ai-eye {
  height: auto;
  padding: 0;
  color: #8ba1b6;
}

.ai-eye:hover {
  color: #1d5ba0;
}

.ai-key-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 7px;
  font-size: 10.5px;
  color: #9aabbb;
}

.ai-key-foot .el-button {
  font-size: 11px;
}

.ai-capability {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 11px 16px;
  border-radius: 12px;
  background: #fff;
  border: 1px dashed #dbe8f6;
}

.ai-cap-title {
  flex-shrink: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: #41648c;
}

.ai-cap-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ai-cap-tag {
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 12px;
  color: #2b6cb0;
  background: linear-gradient(135deg, #eef6ff, #f8fbff);
  border: 1px solid #dbeafe;
}

/* 修改密码：整行排列 */
.pwd-form-row {
  display: flex;
  align-items: flex-end;
  gap: 16px;
  flex-wrap: wrap;
}

.pwd-form-row .pwd-item {
  flex: 1 1 180px;
  min-width: 170px;
  margin-bottom: 0;
}

.pwd-form-row .student-item {
  flex: 1.5 1 260px;
  min-width: 240px;
}

.pwd-form-row .pwd-action {
  flex: 0 0 auto;
  min-width: 0;
}

.pwd-form-row .el-form-item__label {
  padding-bottom: 5px;
  font-weight: 600;
  color: #41648c;
}

.pwd-tip {
  margin-top: 16px;
}

/* 设备与操作监控 */
.monitor-card .card-title {
  flex-wrap: wrap;
}

.online-badge {
  margin-left: 10px;
}

.monitor-head-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
}

.monitor-tip {
  font-size: 11px;
  color: #9aabbb;
}

.mon-user {
  display: flex;
  align-items: center;
  gap: 10px;
}

.mon-name {
  font-size: 13px;
  font-weight: 600;
  color: #24364b;
}

.mon-sub {
  font-size: 11px;
  color: #909399;
  margin-top: 2px;
}

.mon-ip {
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  color: #7c93a9;
}

.log-meta {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.log-label {
  font-size: 13px;
  color: #303133;
  font-weight: 500;
}

.log-path {
  font-size: 11px;
  color: #9aabbb;
  margin-top: 2px;
  font-family: Consolas, Monaco, monospace;
  word-break: break-all;
}

.log-pager {
  margin-top: 14px;
  display: flex;
  justify-content: center;
}
</style>
