<template>
  <div class="user-table-wrap">
    <!-- 工具栏 -->
    <div class="toolbar">
      <el-input
        v-model="keyword"
        :placeholder="role === 'teacher' ? '搜索教师账号/姓名' : '搜索学生账号/姓名'"
        style="width: 240px"
        clearable
        :prefix-icon="Search"
        @keyup.enter="loadList"
      />
      <el-select
        v-if="role === 'student'"
        v-model="classFilter"
        placeholder="全部班级"
        style="width: 160px"
        @change="loadList"
      >
        <el-option label="全部班级" value="" />
        <el-option v-for="c in classes" :key="c" :label="c" :value="c" />
      </el-select>
      <div class="toolbar-right">
        <el-button @click="downloadTemplate">
          <el-icon><Download /></el-icon>Excel 模板下载
        </el-button>
        <el-button type="success" @click="triggerImport">
          <el-icon><Upload /></el-icon>批量导入
        </el-button>
        <el-button type="primary" @click="openAddDialog()">
          <el-icon><Plus /></el-icon>新增
        </el-button>
        <el-popconfirm title="确定删除选中的用户？" @confirm="handleBatchDelete">
          <template #reference>
            <el-button type="danger" :disabled="!selectedIds.length">
              <el-icon><Delete /></el-icon>删除
            </el-button>
          </template>
        </el-popconfirm>
      </div>
    </div>

    <!-- 隐藏的文件上传 -->
    <input
      ref="fileInputRef"
      type="file"
      accept=".xlsx,.xls"
      style="display:none"
      @change="handleImportFile"
    />

    <!-- 表格 -->
    <el-table
      :data="list"
      border
      stripe
      @selection-change="handleSelectionChange"
      v-loading="loading"
      style="margin-top: 12px; border-radius: 8px; overflow: hidden"
    >
      <el-table-column type="selection" width="48" />
      <el-table-column label="序号" type="index" width="60" />
      <el-table-column prop="account" label="账号" min-width="140" />
      <el-table-column prop="name" label="姓名" min-width="120" />
      <el-table-column prop="role" label="角色" width="100">
        <template #default="{ row }">
          <el-tag size="small" :type="row.role === 'teacher' ? 'primary' : 'success'">
            {{ row.role === 'teacher' ? '教师' : '学生' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="role === 'student'" label="班级" width="140">
        <template #default="{ row }">
          <el-tag v-if="row.class_name" size="small" type="warning" effect="plain">
            {{ row.class_name }}
          </el-tag>
          <span v-else class="no-class">未分班</span>
        </template>
      </el-table-column>
      <el-table-column prop="create_time" label="创建时间" width="180">
        <template #default="{ row }">{{ formatDateTime(row.create_time) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="140" fixed="right">
        <template #default="{ row }">
          <el-button type="primary" link size="small" @click="openAddDialog(row)">编辑</el-button>
          <el-popconfirm title="确定删除？" @confirm="handleDelete(row)">
            <template #reference>
              <el-button type="danger" link size="small">删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <!-- 分页 -->
    <div class="pagination-wrap">
      <el-pagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :page-sizes="[10, 20, 50]"
        :total="total"
        layout="total, sizes, prev, pager, next, jumper"
        @size-change="loadList"
        @current-change="loadList"
      />
    </div>

    <!-- 新增/编辑弹窗 -->
    <el-dialog
      v-model="showDialog"
      :title="editing ? '编辑用户' : '新增用户'"
      width="420px"
    >
      <el-form :model="form" :rules="formRules" ref="formRef" label-width="90px">
        <el-form-item label="账号" prop="account">
          <el-input
            v-model="form.account"
            :disabled="!!editing"
            :placeholder="role === 'teacher' ? '教师账号需以大写 T 开头' : '请输入账号'"
          />
        </el-form-item>
        <el-form-item label="姓名" prop="name">
          <el-input v-model="form.name" placeholder="请输入姓名" />
        </el-form-item>
        <el-form-item v-if="role === 'student'" label="班级">
          <el-input v-model="form.class_name" placeholder="如 Java1班，可后续修改" />
        </el-form-item>
        <el-form-item v-if="!editing" label="初始密码" prop="password">
          <el-input v-model="form.password" type="password" show-password placeholder="请输入初始密码" />
        </el-form-item>
        <el-form-item label="角色">
          <el-tag size="small" :type="role === 'teacher' ? 'primary' : 'success'">
            {{ role === 'teacher' ? '教师' : '学生' }}
          </el-tag>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showDialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Search, Download, Upload, Plus, Delete } from '@element-plus/icons-vue'
import { getUserList, getStudentClasses, addUser, updateUser, importUsersExcel, downloadUserTemplate, deleteUser } from '@/api/user'
import { formatDateTime } from '@/utils/datetime'

const props = defineProps({ role: { type: String, default: 'teacher' } })
const emit = defineEmits(['change'])

const classes = ref([])
const classFilter = ref('')
const keyword = ref('')
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const loading = ref(false)
const selectedIds = ref([])

const showDialog = ref(false)
const editing = ref(null)
const saving = ref(false)
const formRef = ref(null)
const fileInputRef = ref(null)

const form = reactive({ account: '', name: '', password: '', class_name: '', role: props.role })

const CHINESE_RE = /[\u4e00-\u9fa5]/
const formRules = computed(() => ({
  account: [
    { required: true, message: '请输入账号', trigger: 'blur' },
    {
      validator: (rule, value, callback) => {
        if (!value) return callback()
        if (CHINESE_RE.test(value)) return callback(new Error('账号不能包含中文'))
        if (props.role === 'teacher' && !/^T/.test(value)) {
          return callback(new Error('教师账号必须以大写字母 T 开头'))
        }
        callback()
      },
      trigger: ['blur', 'change']
    }
  ],
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  password: [
    { required: !editing.value, message: '请输入初始密码', trigger: 'blur' },
    {
      validator: (rule, value, callback) => {
        if (value && CHINESE_RE.test(value)) {
          return callback(new Error('密码不能包含中文'))
        }
        callback()
      },
      trigger: ['blur', 'change']
    }
  ]
}))

async function loadList() {
  loading.value = true
  try {
    const res = await getUserList({
      role: props.role,
      keyword: keyword.value,
      page: page.value,
      page_size: pageSize.value,
      class_name: props.role === 'student' ? classFilter.value : undefined
    })
    list.value = res?.list || res || []
    total.value = res?.total || list.value.length
  } finally {
    loading.value = false
  }
}

function handleSelectionChange(rows) {
  selectedIds.value = rows.map(r => r.id)
}

function openAddDialog(row) {
  editing.value = row || null
  if (row) {
    form.account = row.account
    form.name = row.name
    form.password = ''
    form.class_name = row.class_name || ''
  } else {
    form.account = ''
    form.name = ''
    form.password = ''
    form.class_name = classFilter.value || ''
  }
  form.role = props.role
  showDialog.value = true
}

async function handleSave() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    if (editing.value) {
      await updateUser(editing.value.id, { name: form.name, password: form.password, class_name: form.class_name })
    } else {
      await addUser({ ...form, role: props.role })
    }
    ElMessage.success(editing.value ? '编辑成功' : '新增成功')
    showDialog.value = false
    loadList()
    loadClasses()
    emit('change')
  } finally {
    saving.value = false
  }
}

async function handleDelete(row) {
  await deleteUser(row.id)
  ElMessage.success('删除成功')
  loadList()
  emit('change')
}

async function handleBatchDelete() {
  for (const id of selectedIds.value) {
    try { await deleteUser(id) } catch {}
  }
  ElMessage.success('批量删除成功')
  selectedIds.value = []
  loadList()
  emit('change')
}

async function downloadTemplate() {
  try {
    const res = await downloadUserTemplate()
    const blob = new Blob([res.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = '用户导入模板.xlsx'
    a.click()
    window.URL.revokeObjectURL(url)
  } catch {}
}

function triggerImport() {
  fileInputRef.value?.click()
}

async function handleImportFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  try {
    const res = await importUsersExcel(file, props.role)
    ElMessage.success(`导入完成：成功 ${res?.successCount || 0} 条，失败 ${res?.failCount || 0} 条`)
    loadList()
    loadClasses()
    emit('change')
  } catch {}
  e.target.value = ''
}

async function loadClasses() {
  if (props.role !== 'student') {
    classes.value = []
    return
  }
  const res = await getStudentClasses().catch(() => [])
  classes.value = Array.isArray(res) ? res : (res?.list || [])
}

watch(() => props.role, () => {
  page.value = 1
  classFilter.value = ''
  loadList()
  loadClasses()
})

onMounted(() => {
  loadList()
  loadClasses()
})
</script>

<style scoped>
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.toolbar-right {
  display: flex;
  gap: 8px;
}

.no-class {
  color: #909399;
  font-size: 13px;
}

.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
