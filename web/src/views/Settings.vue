<template>
  <div class="settings">
    <div class="settings-hero">
      <div>
        <h2>系统设置</h2>
        <p>管理个人信息、AI 服务与账号安全</p>
      </div>
      <div class="hero-badge">安全中心</div>
    </div>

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
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { User, Lock, Key, Camera, MagicStick, View, Hide } from '@element-plus/icons-vue'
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

onMounted(() => {
  loadAIConfig()
  loadStudents()
  loadTeachers()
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
</style>
