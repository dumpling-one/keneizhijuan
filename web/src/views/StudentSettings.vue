<template>
  <div class="student-settings">
    <div class="page-head">
      <div>
        <h2>系统设置</h2>
        <p>管理个人信息与账号安全</p>
      </div>
    </div>

    <el-card shadow="never" class="settings-card profile-card">
      <template #header>
        <div class="card-title">
          <el-icon><User /></el-icon>
          <span>个人信息</span>
        </div>
      </template>

      <div class="avatar-block">
        <el-upload
          :show-file-list="false"
          :http-request="handleAvatarUpload"
          accept="image/*"
          class="avatar-uploader"
        >
          <el-avatar :size="80" :src="avatarUrl" class="profile-avatar">
            {{ userStore.user?.name?.charAt(0) || 'S' }}
          </el-avatar>
          <div class="avatar-mask">
            <el-icon><Camera /></el-icon>
            <span>{{ uploading ? '上传中' : '更换头像' }}</span>
          </div>
        </el-upload>
        <div>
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
          <el-tag size="small" type="primary">学生</el-tag>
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

    <el-dialog v-model="pwdDialogVisible" title="修改密码" width="440px" destroy-on-close>
      <el-form ref="pwdFormRef" :model="pwdForm" :rules="pwdRules" label-position="top">
        <el-form-item label="旧密码" prop="oldPassword">
          <el-input v-model="pwdForm.oldPassword" type="password" show-password placeholder="请输入旧密码" />
        </el-form-item>
        <el-form-item label="新密码" prop="newPassword">
          <el-input v-model="pwdForm.newPassword" type="password" show-password placeholder="请输入新密码（至少 6 位）" />
        </el-form-item>
        <el-form-item label="确认新密码" prop="confirmPassword">
          <el-input
            v-model="pwdForm.confirmPassword"
            type="password"
            show-password
            placeholder="请再次输入新密码"
            @keyup.enter="handleChangePassword"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="pwdDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleChangePassword">确认修改</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { reactive, ref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { Lock, User, Camera } from '@element-plus/icons-vue'
import { changePassword, uploadAvatar } from '@/api/user'
import { useUserStore } from '@/stores/user'
import { fileUrl as buildFileUrl } from '@/utils/fileUrl'

const userStore = useUserStore()

const uploading = ref(false)
const avatarUrl = computed(() =>
  userStore.user?.avatar ? buildFileUrl(userStore.user.avatar) : ''
)

async function handleAvatarUpload({ file }) {
  if (!file.type.startsWith('image/')) return ElMessage.warning('请选择图片文件')
  if (file.size > 2 * 1024 * 1024) return ElMessage.warning('图片不能超过 2MB')
  uploading.value = true
  try {
    const res = await uploadAvatar(file)
    userStore.updateUser({ avatar: res.avatar })
    ElMessage.success('头像已更新')
  } finally {
    uploading.value = false
  }
}

const pwdDialogVisible = ref(false)
const pwdFormRef = ref(null)
const saving = ref(false)
const pwdForm = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' })

const pwdRules = {
  oldPassword: [{ required: true, message: '请输入旧密码', trigger: 'blur' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '新密码至少 6 位', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_, value, callback) => {
        if (value !== pwdForm.newPassword) callback(new Error('两次输入的新密码不一致'))
        else callback()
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

async function handleChangePassword() {
  const valid = await pwdFormRef.value.validate().catch(() => false)
  if (!valid) return

  saving.value = true
  try {
    await changePassword({
      oldPassword: pwdForm.oldPassword,
      newPassword: pwdForm.newPassword
    })
    ElMessage.success('密码修改成功')
    pwdDialogVisible.value = false
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.student-settings {
  max-width: 760px;
  margin: 0 auto;
}

.page-head {
  margin-bottom: 18px;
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

.settings-card {
  border: none;
  border-radius: 14px;
}

.card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #1c3d63;
  font-weight: 600;
}

.avatar-block {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 4px 0 14px;
}

.avatar-uploader {
  position: relative;
  width: 80px;
  height: 80px;
  border-radius: 50%;
  overflow: hidden;
  cursor: pointer;
}

.profile-avatar {
  background: linear-gradient(135deg, #3f8ef0, #9ccbfa);
  font-size: 30px;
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

.info-list {
  padding: 2px 0;
}

.info-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 0;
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
</style>
