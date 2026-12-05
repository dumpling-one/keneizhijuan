﻿<template>
  <div class="student-resources">
    <div class="page-head">
      <div>
        <h2>课程资源</h2>
        <p v-if="course">
          {{ course.course_name }} · {{ course.teacher_name || '未设置教师' }} · {{ course.semester || '' }}
        </p>
        <p v-else>还没有选择课程</p>
      </div>
      <el-button :icon="Refresh" :loading="loading" @click="handleRefresh">刷新</el-button>
    </div>

    <el-empty v-if="!course" description="请先加入或选择一门课程">
      <el-button type="primary" @click="$router.push('/student/courses')">去我的课程</el-button>
      <el-button style="margin-left: 8px" @click="handleRefresh">刷新课程</el-button>
    </el-empty>

    <template v-else>
      <div class="filter-row">
        <el-radio-group v-model="categoryFilter" size="small">
          <el-radio-button value="">全部</el-radio-button>
          <el-radio-button value="PPT类">PPT类</el-radio-button>
          <el-radio-button value="讲义类">讲义类</el-radio-button>
          <el-radio-button value="习题类">习题类</el-radio-button>
        </el-radio-group>
        <span class="count-text">共 {{ filteredResources.length }} 份资料</span>
      </div>

      <el-card shadow="never" class="table-card">
        <el-table :data="filteredResources" v-loading="loading" empty-text="老师还没有发布课程资料">
          <el-table-column prop="file_name" label="资料名称" min-width="240" show-overflow-tooltip />
          <el-table-column label="分类" width="110">
            <template #default="{ row }">
              <el-tag size="small" :type="categoryTagType(row.category)">
                {{ row.category || '讲义类' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="file_type" label="格式" width="90" />
          <el-table-column prop="create_time" label="上传时间" width="180">
            <template #default="{ row }">{{ formatDateTime(row.create_time) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="180">
            <template #default="{ row }">
              <div class="resource-actions">
                <el-button link type="primary" size="small" :icon="View" @click="handlePreview(row)">查看</el-button>
                <el-button link type="success" size="small" :icon="Download" @click="handleDownload(row)">下载</el-button>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </el-card>
    </template>

    <el-dialog
      v-model="previewVisible"
      :title="previewRow?.file_name || '资料预览'"
      width="80%"
      top="5vh"
      destroy-on-close
    >
      <div class="preview-body" v-loading="previewLoading">
        <el-image v-if="previewType === 'image'" :src="previewUrl" fit="contain" class="preview-image" />
        <iframe v-else-if="previewType === 'pdf'" :src="previewUrl" class="preview-frame" />
        <pre v-else-if="previewType === 'text'" class="preview-text">{{ previewText }}</pre>
        <el-empty v-else description="该格式暂不支持在线预览，请下载后查看">
          <el-button type="primary" :icon="Download" @click="handleDownload(previewRow)">下载文件</el-button>
        </el-empty>
      </div>
      <template #footer>
        <el-button @click="previewVisible = false">关闭</el-button>
        <el-button type="primary" :icon="Download" @click="handleDownload(previewRow)">下载到本地</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { View, Download, Refresh } from '@element-plus/icons-vue'
import { getResourceList, downloadResource } from '@/api/resource'
import { formatDateTime } from '@/utils/datetime'
import { fileUrl as buildFileUrl } from '@/utils/fileUrl'
import {
  studentCourseId, studentCourses, currentStudentCourse, loadStudentCourses
} from '@/utils/studentCourse'

const resources = ref([])
const categoryFilter = ref('')
const loading = ref(false)
const course = computed(() => currentStudentCourse())

const filteredResources = computed(() => {
  if (!categoryFilter.value) return resources.value
  return resources.value.filter(r => (r.category || '讲义类') === categoryFilter.value)
})

function categoryTagType(category) {
  return { PPT类: 'warning', 讲义类: 'primary', 习题类: 'success' }[category] || 'info'
}

function fileUrl(filePath) {
  return buildFileUrl(filePath)
}

async function loadResources() {
  if (!studentCourseId.value) {
    resources.value = []
    return
  }
  loading.value = true
  try {
    const list = await getResourceList({ course_id: studentCourseId.value })
    resources.value = Array.isArray(list) ? list : []
  } finally {
    loading.value = false
  }
}

const previewVisible = ref(false)
const previewRow = ref(null)
const previewType = ref('')
const previewUrl = ref('')
const previewText = ref('')
const previewLoading = ref(false)

function getPreviewType(row) {
  const ext = String(row.file_type || '').toLowerCase()
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(ext)) return 'image'
  if (ext === 'pdf') return 'pdf'
  if (['txt', 'md', 'java'].includes(ext)) return 'text'
  return 'unsupported'
}

async function handlePreview(row) {
  previewRow.value = row
  previewType.value = getPreviewType(row)
  previewUrl.value = fileUrl(row.file_path)
  previewText.value = ''
  previewVisible.value = true
  if (previewType.value === 'text') {
    previewLoading.value = true
    try {
      const r = await fetch(previewUrl.value)
      previewText.value = await r.text()
    } catch {
      previewText.value = '文件加载失败'
    } finally {
      previewLoading.value = false
    }
  }
}

async function handleDownload(row) {
  try {
    const res = await downloadResource(row.id)
    const url = URL.createObjectURL(res.data)
    const a = document.createElement('a')
    a.href = url
    a.download = row.file_name
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  } catch {
    ElMessage.error('下载失败')
  }
}

watch(
  [studentCourseId, () => studentCourses.value.length],
  () => {
    if (studentCourseId.value) {
      categoryFilter.value = ''
      loadResources()
    }
  },
  { immediate: true }
)

// 重新同步课程，避免刚加入课程时仍提示未加入
async function handleRefresh() {
  await loadStudentCourses()
  await loadResources()
}

onMounted(loadStudentCourses)
</script>

<style scoped>
.page-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  margin-bottom: 16px;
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

.filter-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.count-text {
  font-size: 13px;
  color: #8aa2ba;
}

.table-card {
  border: none;
  border-radius: 14px;
}

.resource-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.preview-body {
  min-height: 320px;
}

.preview-image {
  width: 100%;
  max-height: 68vh;
}

.preview-frame {
  width: 100%;
  height: 68vh;
  border: none;
}

.preview-text {
  max-height: 68vh;
  overflow: auto;
  padding: 16px;
  background: #f7f9fc;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
}
</style>
