<template>
  <div class="resource-manage">
    <!-- 顶部横幅 -->
    <div class="page-hero">
      <div class="hero-main">
        <h2>资源管理</h2>
        <p>上传课程 PPT / 讲义 / 习题，AI 自动解析并沉淀为课程知识资产</p>
      </div>
      <div class="hero-pills">
        <div class="hero-pill">
          <span class="pill-num">{{ stats.total }}</span>
          <span class="pill-label">资料总数</span>
        </div>
        <div class="hero-pill">
          <span class="pill-num">{{ parseRate }}%</span>
          <span class="pill-label">解析完成率</span>
        </div>
      </div>
    </div>

    <!-- 指标卡 -->
    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-icon blue"><el-icon><Files /></el-icon></div>
        <div class="stat-meta">
          <div class="stat-num">{{ stats.total }}</div>
          <div class="stat-label">全部资料</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon indigo"><el-icon><Monitor /></el-icon></div>
        <div class="stat-meta">
          <div class="stat-num">{{ stats.ppt }}</div>
          <div class="stat-label">PPT 类</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon steel"><el-icon><Document /></el-icon></div>
        <div class="stat-meta">
          <div class="stat-num">{{ stats.lecture }}</div>
          <div class="stat-label">讲义类</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon amber"><el-icon><EditPen /></el-icon></div>
        <div class="stat-meta">
          <div class="stat-num">{{ stats.exercise }}</div>
          <div class="stat-label">习题类</div>
        </div>
      </div>
    </div>

    <!-- 顶部筛选 -->
    <el-card shadow="never" class="main-card">
      <div class="filter-bar">
        <span class="filter-label">课程大类：</span>
        <el-select v-model="bigCategory" placeholder="全部大类" style="width: 150px" @change="handleBigCategoryChange">
          <el-option label="全部大类" value="" />
          <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
        </el-select>
        <span class="filter-label">授课教师：</span>
        <el-select
          v-model="selectedTeachers"
          multiple
          collapse-tags
          collapse-tags-tooltip
          placeholder="可多选，默认全选"
          style="width: 210px"
          @change="handleTeacherChange"
        >
          <el-option v-for="t in teacherOptions" :key="t" :label="t" :value="t" />
        </el-select>
        <span class="filter-label">授课班级：</span>
        <el-select
          v-model="selectedClasses"
          multiple
          collapse-tags
          collapse-tags-tooltip
          placeholder="可多选，默认全选"
          style="width: 200px"
          @change="handleClassChange"
        >
          <el-option v-for="c in classOptions" :key="c" :label="c" :value="c" />
        </el-select>
        <span class="filter-label">学期：</span>
        <el-select
          v-model="selectedSemester"
          placeholder="全部学期"
          style="width: 160px"
          @change="loadList"
        >
          <el-option label="全部学期" value="" />
          <el-option v-for="s in semesterOptions" :key="s" :label="s" :value="s" />
        </el-select>
        <el-button link type="primary" @click="selectAllCourses">全选</el-button>
        <el-button link @click="clearCourses">清空</el-button>
        <div class="filter-right">
          <span class="filter-label">资料分类：</span>
          <el-select v-model="categoryFilter" placeholder="全部分类" clearable style="width: 130px">
            <el-option label="PPT类" value="PPT类" />
            <el-option label="讲义类" value="讲义类" />
            <el-option label="习题类" value="习题类" />
          </el-select>
          <el-button type="primary" :icon="Refresh" @click="loadCourses">刷新</el-button>
        </div>
      </div>

      <el-row :gutter="16">
        <!-- 左侧上传区 -->
        <el-col :xs="24" :md="8">
          <el-upload
            :http-request="customUpload"
            :show-file-list="false"
            :disabled="!selectedCourseIds.length"
            :before-upload="beforeUpload"
            multiple
            drag
            class="upload-area"
          >
            <el-icon class="upload-icon"><UploadFilled /></el-icon>
            <div class="el-upload__text">
              将文件拖到此处，或<em>点击上传</em>
            </div>
            <template #tip>
              <div class="el-upload__tip" style="color:#909399">
                支持 PDF / DOC / PPT / 图片等；PPT 自动归为 PPT 类，Word / PDF 按正文识别为讲义或习题
              </div>
            </template>
          </el-upload>

          <div class="tip-list">
            <div class="tip-title">上传说明</div>
            <ul>
              <li>PPT / PPTX 自动归为 PPT 类</li>
              <li>Word / PDF 按正文识别为讲义或习题</li>
              <li>解析状态表示正文是否可用于 AI 出题</li>
            </ul>
          </div>

          <div class="parse-panel">
            <div class="parse-head">
              <span>解析概览</span>
              <span class="parse-rate">{{ parseRate }}%</span>
            </div>
            <div class="parse-bar">
              <i class="ok" :style="{ width: parsePct.ok + '%' }" />
              <i class="parsing" :style="{ width: parsePct.parsing + '%' }" />
              <i class="empty" :style="{ width: parsePct.empty + '%' }" />
              <i class="fail" :style="{ width: parsePct.fail + '%' }" />
            </div>
            <div class="parse-legend">
              <span><i class="dot ok" />可用 {{ stats.ok }}</span>
              <span><i class="dot parsing" />解析中 {{ stats.parsing }}</span>
              <span><i class="dot empty" />无文本 {{ stats.empty }}</span>
              <span><i class="dot fail" />异常 {{ stats.fail }}</span>
            </div>
          </div>
        </el-col>

        <!-- 右侧资源表格 -->
        <el-col :xs="24" :md="16">
          <el-table
            :data="filteredList"
            border
            stripe
            v-loading="loading"
            style="border-radius: 8px; overflow: hidden"
            empty-text="所选课程暂无资源，请上传或调整筛选"
          >
            <el-table-column label="所属课程" width="190" show-overflow-tooltip>
              <template #default="{ row }">
                {{ row.course_name }}{{ row.teacher_name ? ' - ' + row.teacher_name : '' }}
              </template>
            </el-table-column>
            <el-table-column prop="file_name" label="文件名" min-width="200" show-overflow-tooltip>
              <template #default="{ row }">
                <el-icon><Document /></el-icon>
                <span style="margin-left:6px">{{ row.file_name }}</span>
              </template>
            </el-table-column>
            <el-table-column label="分类（可修改）" width="140">
              <template #default="{ row }">
                <el-select
                  :model-value="row.category || '讲义类'"
                  size="small"
                  style="width: 118px"
                  @change="val => handleCategoryChange(row, val)"
                >
                  <el-option label="PPT类" value="PPT类" />
                  <el-option label="讲义类" value="讲义类" />
                  <el-option label="习题类" value="习题类" />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column prop="create_time" label="上传时间" width="170">
              <template #default="{ row }">{{ formatDateTime(row.create_time) }}</template>
            </el-table-column>
            <el-table-column label="内容解析" width="120">
              <template #default="{ row }">
                <el-tag
                  size="small"
                  :type="parseStatusType(row.parse_status)"
                >
                  {{ parseStatusText(row.parse_status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="上下架" width="110">
              <template #default="{ row }">
                <el-switch
                  v-model="row.is_available"
                  :active-value="1"
                  :inactive-value="0"
                  :active-text="'上架'"
                  :inactive-text="'下架'"
                  inline-prompt
                  @change="handleToggle(row)"
                />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="150" fixed="right">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click="handleReparse(row)">重新识别</el-button>
                <el-popconfirm title="确定删除？" @confirm="handleDelete(row)">
                  <template #reference>
                    <el-button type="danger" link size="small">删除</el-button>
                  </template>
                </el-popconfirm>
              </template>
            </el-table-column>
          </el-table>
        </el-col>
      </el-row>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh, UploadFilled, Document, Files, Monitor, EditPen } from '@element-plus/icons-vue'
import { getCourseList } from '@/api/course'
import { getResourceList, uploadResource, toggleResource, deleteResource, updateResourceCategory, reparseResource } from '@/api/resource'
import { formatDateTime } from '@/utils/datetime'

const courses = ref([])
const bigCategory = ref('')
const selectedTeachers = ref([])
const selectedClasses = ref([])
const selectedSemester = ref('')
const list = ref([])
const categoryFilter = ref('')
const loading = ref(false)

const stats = computed(() => {
  const total = list.value.length
  const ppt = list.value.filter(r => (r.category || '讲义类') === 'PPT类').length
  const exercise = list.value.filter(r => (r.category || '讲义类') === '习题类').length
  const lecture = total - ppt - exercise
  const ok = list.value.filter(r => r.parse_status === 'success').length
  const parsing = list.value.filter(r => r.parse_status === 'parsing').length
  const fail = list.value.filter(r => r.parse_status === 'fail').length
  const empty = list.value.filter(r => r.parse_status === 'empty').length
  return { total, ppt, lecture, exercise, ok, parsing, fail, empty }
})

const parseRate = computed(() =>
  stats.value.total ? Math.round((stats.value.ok / stats.value.total) * 100) : 0
)

const parsePct = computed(() => {
  const total = stats.value.total || 1
  return {
    ok: (stats.value.ok / total) * 100,
    parsing: (stats.value.parsing / total) * 100,
    fail: (stats.value.fail / total) * 100,
    empty: (stats.value.empty / total) * 100
  }
})

const categories = computed(() => {
  const set = new Set(courses.value.map(c => c.category_name || '未分类'))
  return Array.from(set)
})

const categoryCourses = computed(() =>
  courses.value.filter(c => !bigCategory.value || (c.category_name || '未分类') === bigCategory.value)
)

const teacherOptions = computed(() => {
  const set = new Set(categoryCourses.value.map(c => c.teacher_name || '未设置教师'))
  return Array.from(set)
})

const teacherCourses = computed(() =>
  categoryCourses.value.filter(c => selectedTeachers.value.includes(c.teacher_name || '未设置教师'))
)

function courseClassNames(course) {
  const names = Array.isArray(course.class_names)
    ? course.class_names.filter(Boolean)
    : (course.class_name ? [course.class_name] : [])
  return names.length ? names : ['未设置班级']
}

const classOptions = computed(() => {
  const set = new Set(teacherCourses.value.flatMap(courseClassNames))
  return Array.from(set)
})

const classFilteredCourses = computed(() =>
  teacherCourses.value.filter(c => courseClassNames(c).some(name => selectedClasses.value.includes(name)))
)

const semesterOptions = computed(() => {
  const set = new Set(classFilteredCourses.value.map(c => c.semester).filter(Boolean))
  return Array.from(set)
})

const selectedCourseIds = computed(() =>
  classFilteredCourses.value
    .filter(c => !selectedSemester.value || c.semester === selectedSemester.value)
    .map(c => c.id)
)

const filteredList = computed(() => {
  if (!categoryFilter.value) return list.value
  return list.value.filter(r => (r.category || '讲义类') === categoryFilter.value)
})

async function loadCourses() {
  const res = await getCourseList().catch(() => [])
  courses.value = Array.isArray(res) ? res : (res?.list || [])
  handleBigCategoryChange()
}

function handleBigCategoryChange() {
  selectedSemester.value = ''
  selectedTeachers.value = teacherOptions.value.slice()
  handleTeacherChange()
}

function handleTeacherChange() {
  // 教师范围变化后，其下的授课班级默认全部选中
  selectedSemester.value = ''
  selectedClasses.value = classOptions.value.slice()
  loadList()
}

function handleClassChange() {
  if (selectedSemester.value && !semesterOptions.value.includes(selectedSemester.value)) {
    selectedSemester.value = ''
  }
  loadList()
}

function selectAllCourses() {
  selectedTeachers.value = teacherOptions.value.slice()
  selectedClasses.value = classOptions.value.slice()
  selectedSemester.value = ''
  loadList()
}

function clearCourses() {
  selectedTeachers.value = []
  selectedClasses.value = []
  selectedSemester.value = ''
  loadList()
}

async function loadList() {
  if (!selectedCourseIds.value.length) {
    list.value = []
    return
  }
  loading.value = true
  try {
    const res = await getResourceList({ course_ids: selectedCourseIds.value.join(',') })
    list.value = Array.isArray(res) ? res : (res?.list || [])
  } finally {
    loading.value = false
  }
}

function beforeUpload() {
  if (!selectedCourseIds.value.length) {
    ElMessage.warning('请先选择授课教师和授课班级')
    return false
  }
  return true
}

async function customUpload(options) {
  const targets = [...selectedCourseIds.value]
  if (!targets.length) {
    options.onError(new Error('请先选择授课教师和授课班级'))
    return
  }
  try {
    let lastResult = null
    for (const cid of targets) {
      const fd = new FormData()
      fd.append('file', options.file)
      fd.append('course_id', cid)
      lastResult = await uploadResource(fd)
    }
    options.onSuccess({})
    ElMessage.success(
      `已上传到 ${targets.length} 门课程${lastResult?.category ? '，自动归类为' + lastResult.category : ''}`
    )
    loadList()
  } catch (e) {
    ElMessage.error(e?.message || '上传失败')
    options.onError(e)
  }
}

async function handleToggle(row) {
  try {
    await toggleResource(row.id)
    ElMessage.success('状态已更新')
  } catch {
    row.is_active = !row.is_active
  }
}

async function handleDelete(row) {
  await deleteResource(row.id)
  ElMessage.success('删除成功')
  loadList()
}

function parseStatusType(status) {
  return { waiting: 'info', parsing: 'warning', success: 'success', empty: 'info', fail: 'danger' }[status] || 'info'
}
function parseStatusText(status) {
  return {
    waiting: '待解析',
    parsing: '解析中',
    success: '内容可用',
    empty: '无文本',
    fail: '解析异常'
  }[status] || '未知'
}
async function handleReparse(row) {
  const res = await reparseResource(row.id)
  row.category = res?.category || row.category
  row.parse_status = res?.parse_status || row.parse_status
  ElMessage.success(res?.msg || `已识别为${row.category}`)
}
async function handleCategoryChange(row, category) {
  const old = row.category
  try {
    await updateResourceCategory(row.id, category)
    row.category = category
    ElMessage.success('分类已更新')
  } catch {
    row.category = old
  }
}

onMounted(() => { loadCourses() })
</script>

<style scoped>
.resource-manage {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.page-hero {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 22px 26px;
  border-radius: 16px;
  background: var(--brand-gradient);
  color: #fff;
  box-shadow: 0 12px 30px rgba(16, 47, 87, 0.26);
}

.page-hero::before,
.page-hero::after {
  content: '';
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
}

.page-hero::before {
  top: -70px;
  right: 120px;
  width: 200px;
  height: 200px;
  background: radial-gradient(circle, rgba(147, 197, 253, 0.2), transparent 68%);
}

.page-hero::after {
  left: -60px;
  bottom: -100px;
  width: 220px;
  height: 220px;
  background: radial-gradient(circle, rgba(37, 99, 235, 0.24), transparent 70%);
}

.hero-main {
  position: relative;
  z-index: 1;
}

.hero-main h2 {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  letter-spacing: 0.6px;
}

.hero-main p {
  margin: 7px 0 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.78);
}

.hero-pills {
  position: relative;
  z-index: 1;
  display: flex;
  gap: 12px;
}

.hero-pill {
  min-width: 96px;
  padding: 10px 16px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.22);
  backdrop-filter: blur(6px);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pill-num {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.pill-label {
  font-size: 11.5px;
  color: rgba(255, 255, 255, 0.72);
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 15px 18px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: var(--shadow-xs);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 26px rgba(15, 43, 78, 0.08);
}

.stat-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  flex-shrink: 0;
}

.stat-icon.blue {
  color: #174a86;
  background: linear-gradient(135deg, #e4effc, #cfe2f7);
}

.stat-icon.indigo {
  color: #1d5ba0;
  background: linear-gradient(135deg, #e8f1fb, #d5e6f8);
}

.stat-icon.steel {
  color: #2f6d9e;
  background: linear-gradient(135deg, #eaf3f9, #d9eaf4);
}

.stat-icon.amber {
  color: #b45309;
  background: linear-gradient(135deg, #fdf3e2, #fbe7c8);
}

.stat-num {
  font-size: 22px;
  font-weight: 700;
  color: var(--ink-900);
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

.stat-label {
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--ink-500);
}

.main-card {
  border-radius: 12px;
  border: none;
}

.filter-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 18px;
}

.filter-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
}

.filter-label {
  font-size: 14px;
  color: #606266;
  font-weight: 500;
}

.upload-area {
  width: 100%;
}

.upload-icon {
  font-size: 48px;
  color: var(--brand-accent);
  margin: 10px 0;
}

.tip-list {
  margin-top: 16px;
  padding: 14px;
  background: #f5f8ff;
  border-radius: 10px;
  border: 1px dashed #d6e4fb;
}

.tip-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--brand-accent);
  margin-bottom: 8px;
}

.tip-list ul {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  color: #606266;
  line-height: 1.8;
}

.parse-panel {
  margin-top: 14px;
  padding: 14px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
}

.parse-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-900);
}

.parse-rate {
  font-size: 15px;
  color: var(--brand-accent);
  font-variant-numeric: tabular-nums;
}

.parse-bar {
  display: flex;
  height: 8px;
  margin: 10px 0 10px;
  border-radius: 999px;
  overflow: hidden;
  background: #eef2f7;
}

.parse-bar i {
  display: block;
  height: 100%;
  transition: width 0.3s ease;
}

.parse-bar .ok {
  background: #2f8f5b;
}

.parse-bar .parsing {
  background: #d9a441;
}

.parse-bar .empty {
  background: #94a3b8;
}

.parse-bar .fail {
  background: #c95252;
}

.parse-legend {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 11.5px;
  color: var(--ink-500);
  flex-wrap: wrap;
}

.parse-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.parse-legend .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  display: inline-block;
}

.parse-legend .dot.ok {
  background: #2f8f5b;
}

.parse-legend .dot.parsing {
  background: #d9a441;
}

.parse-legend .dot.empty {
  background: #94a3b8;
}

.parse-legend .dot.fail {
  background: #c95252;
}

@media (max-width: 1100px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .page-hero {
    flex-direction: column;
    align-items: flex-start;
  }

  .stat-grid {
    grid-template-columns: 1fr;
  }
}
</style>
