<template>
  <div class="knowledge-page">
    <PageHeader
      title="知识点管理"
      desc="按课程资料自动分层，解析可编辑、AI 重新生成，并支持重点标记同步到学生端"
    >
      <template #actions>
        <div class="head-actions">
          <el-select
            v-model="courseId"
            filterable
            placeholder="选择课程"
            class="course-select"
            :loading="loadingCourses"
            @change="handleCourseChange"
          >
            <el-option
              v-for="c in courses"
              :key="c.id"
              :label="courseLabel(c)"
              :value="c.id"
            />
          </el-select>
          <el-button
            type="primary"
            :icon="MagicStick"
            :disabled="!courseId"
            @click="openGenerateDialog"
          >AI 生成结构</el-button>
          <el-button :icon="Plus" :disabled="!courseId" @click="openAddDialog(null)">新增根节点</el-button>
        </div>
      </template>
    </PageHeader>

    <template v-if="courseId">
      <div class="stat-strip">
        <div class="stat-item">
          <span class="stat-num">{{ stats.total }}</span>
          <span class="stat-label">知识点总数</span>
        </div>
        <div class="stat-item">
          <span class="stat-num">{{ stats.roots }}</span>
          <span class="stat-label">章节 / 大类</span>
        </div>
        <div class="stat-item">
          <span class="stat-num">{{ stats.explained }}</span>
          <span class="stat-label">已生成解析</span>
        </div>
        <div class="stat-item">
          <span class="stat-num accent">{{ stats.keys }}</span>
          <span class="stat-label">重点标记</span>
        </div>
        <div class="stat-note">
          <el-icon><InfoFilled /></el-icon>
          <span>结构取自上传的 PPT / 讲义；资料中未讲解的知识点会由 AI 自动补全解析</span>
        </div>
      </div>

      <el-card shadow="never" class="main-card">
        <el-row :gutter="16" class="board">
          <el-col :xs="24" :md="10">
            <div class="tree-panel">
              <div class="panel-header">
                <div class="panel-title">
                  <el-icon><Collection /></el-icon>
                  <span>知识结构</span>
                </div>
                <div class="tree-tools">
                  <el-input
                    v-model="keyword"
                    size="small"
                    placeholder="搜索知识点"
                    clearable
                    :prefix-icon="Search"
                    class="search-input"
                    @input="filterTree"
                  />
                  <el-button size="small" link :icon="switchIcon" @click="toggleExpand">
                    {{ expandAll ? '收起' : '展开' }}
                  </el-button>
                </div>
              </div>
              <el-scrollbar class="tree-scroll">
                <el-tree
                  ref="treeRef"
                  :data="treeData"
                  node-key="id"
                  :props="{ label: 'name', children: 'children' }"
                  :expand-on-click-node="false"
                  :highlight-current="true"
                  :default-expand-all="true"
                  :filter-node-method="filterNode"
                  @node-click="handleNodeClick"
                  class="knowledge-tree"
                >
                  <template #default="{ data }">
                    <div class="tree-node">
                      <div class="node-main">
                        <el-icon v-if="data.is_key" class="key-star"><StarFilled /></el-icon>
                        <span class="node-label" :class="{ 'is-key': data.is_key }">{{ data.name }}</span>
                        <span v-if="!data.explanation" class="no-exp">待解析</span>
                      </div>
                      <div class="node-actions">
                        <el-button link size="small" :icon="Plus" title="新增子节点" @click.stop="openAddDialog(data)" />
                      </div>
                    </div>
                  </template>
                </el-tree>
                <el-empty v-if="!treeData.length" description="还没有知识点结构，可点击右上角「AI 生成结构」" :image-size="90" />
              </el-scrollbar>
            </div>
          </el-col>

          <el-col :xs="24" :md="14">
            <div v-if="selectedNode" class="edit-panel">
              <div class="panel-header">
                <div class="panel-title">
                  <el-icon><Document /></el-icon>
                  <span>知识点详情</span>
                  <el-tag v-if="depthLabel" size="small" type="info">{{ depthLabel }}</el-tag>
                </div>
                <div class="panel-actions">
                  <el-button
                    size="small"
                    :icon="MagicStick"
                    :loading="explaining"
                    @click="regenerateExplanation"
                  >{{ selectedNode.explanation ? '重新生成解析' : 'AI 生成解析' }}</el-button>
                  <el-button size="small" type="primary" :icon="Select" :loading="saving" @click="saveNode">保存</el-button>
                </div>
              </div>

              <el-scrollbar class="edit-scroll">
                <div class="panel-body">
                  <div class="path-line">
                    <el-icon><Location /></el-icon>
                    <span>{{ pathText }}</span>
                  </div>

                  <el-form label-position="top" class="edit-form">
                    <div class="form-row">
                      <el-form-item label="知识点名称" class="name-item">
                        <el-input v-model="form.name" maxlength="100" show-word-limit placeholder="请输入知识点名称" />
                      </el-form-item>
                      <el-form-item label="重点标记" class="key-item">
                        <el-switch
                          v-model="form.is_key"
                          :active-value="1"
                          :inactive-value="0"
                          inline-prompt
                          active-text="重点"
                          inactive-text="普通"
                        />
                        <span class="key-hint">{{ form.is_key ? '学生端会突出显示' : '未标记为重点' }}</span>
                      </el-form-item>
                    </div>

                    <el-form-item label="知识点解析">
                      <template #label>
                        <div class="exp-label">
                          <span>知识点解析</span>
                          <span class="exp-tip">资料中没有讲解的内容，AI 会自动补全；也可手动修改</span>
                        </div>
                      </template>
                      <el-input
                        v-model="form.explanation"
                        type="textarea"
                        :rows="14"
                        resize="none"
                        maxlength="20000"
                        placeholder="暂无解析，点击右上角「AI 生成解析」自动生成，或直接手动填写"
                      />
                    </el-form-item>
                  </el-form>

                  <div class="meta-line">
                    <span v-if="selectedNode.resource_name">
                      <el-icon><Paperclip /></el-icon>
                      来源资料：{{ selectedNode.resource_name }}
                    </span>
                    <span v-else>
                      <el-icon><Paperclip /></el-icon>
                      来源：手动添加
                    </span>
                    <span v-if="selectedNode.updated_at">
                      <el-icon><Clock /></el-icon>
                      最近更新：{{ formatDateTime(selectedNode.updated_at) }}
                    </span>
                  </div>
                </div>
              </el-scrollbar>

              <div class="panel-footer">
                <div>
                  <el-button size="small" :icon="Plus" @click="openAddDialog(selectedNode)">新增子节点</el-button>
                  <el-button size="small" type="danger" plain :icon="Delete" @click="handleDelete(selectedNode)">删除该节点</el-button>
                </div>
                <span class="sync-tip">
                  <el-icon><Refresh /></el-icon>
                  保存后自动同步到学生端
                </span>
              </div>
            </div>

            <div v-else class="empty-panel">
              <el-empty description="请选择左侧知识点查看与编辑" :image-size="110">
                <span class="empty-tip">也可以在左侧节点上点击 + 号新增子知识点</span>
              </el-empty>
            </div>
          </el-col>
        </el-row>
      </el-card>
    </template>

    <el-card v-else shadow="never" class="main-card empty-course-card">
      <el-empty description="请先选择一门课程" />
    </el-card>

    <!-- AI 生成结构 -->
    <el-dialog v-model="generateVisible" title="AI 按课程资料生成知识结构" width="620px" destroy-on-close>
      <div class="gen-section">
        <div class="gen-label">选择用于解析的资料</div>
        <div class="gen-resource-list" v-loading="resourceLoading">
          <el-checkbox-group v-model="selectedResourceIds">
            <label
              v-for="r in structureResources"
              :key="r.id"
              class="gen-resource-item"
            >
              <el-checkbox :value="r.id" />
              <span class="res-name">{{ r.file_name }}</span>
              <el-tag size="small" :type="categoryTagType(r.category)">{{ r.category || '讲义类' }}</el-tag>
            </label>
          </el-checkbox-group>
          <el-empty v-if="!resourceLoading && !structureResources.length" description="该课程还没有 PPT / 讲义资料" :image-size="80" />
        </div>
        <div class="gen-tools">
          <el-button link type="primary" @click="selectAllResources">全选</el-button>
          <el-button link @click="selectedResourceIds = []">清空</el-button>
          <span class="gen-count">已选 {{ selectedResourceIds.length }} 份</span>
        </div>
      </div>

      <div class="gen-section">
        <div class="gen-label">生成方式</div>
        <el-radio-group v-model="generateMode">
          <el-radio value="replace">覆盖重建（推荐）</el-radio>
          <el-radio value="append">追加到现有结构</el-radio>
        </el-radio-group>
        <el-alert
          v-if="generateMode === 'replace'"
          type="warning"
          :closable="false"
          show-icon
          title="覆盖重建会清空当前知识点结构，学生的个人修改、旧知识点的掌握记录与题目关联会一并失效"
          class="gen-alert"
        />
      </div>

      <template #footer>
        <el-button @click="generateVisible = false">取消</el-button>
        <el-button type="primary" :loading="generating" @click="handleGenerate">
          {{ generating ? 'AI 正在解析资料…' : '开始生成' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 新增知识点 -->
    <el-dialog v-model="addVisible" :title="addParent ? '新增子知识点' : '新增根节点'" width="440px" destroy-on-close>
      <el-form label-position="top">
        <el-form-item label="父节点">
          <el-input :model-value="addParent ? addParent.name : '顶级节点（章节 / 大类）'" disabled />
        </el-form-item>
        <el-form-item label="知识点名称">
          <el-input v-model="addForm.name" maxlength="100" placeholder="请输入知识点名称" @keyup.enter="handleAdd" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addVisible = false">取消</el-button>
        <el-button type="primary" :loading="adding" @click="handleAdd">确认新增</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Search, Plus, Delete, Select, MagicStick, Collection, Document, StarFilled,
  InfoFilled, Location, Paperclip, Clock, Refresh, ArrowDown, ArrowUp
} from '@element-plus/icons-vue'
import { getCourseList } from '@/api/course'
import { getResourceList } from '@/api/resource'
import {
  getKnowledgeTree, generateKnowledge, addKnowledge, updateKnowledge,
  deleteKnowledge, generateKnowledgeExplanation
} from '@/api/knowledge'
import { formatDateTime } from '@/utils/datetime'
import PageHeader from '@/components/PageHeader.vue'

const courses = ref([])
const courseId = ref(null)
const loadingCourses = ref(false)
const treeData = ref([])
const treeRef = ref(null)
const keyword = ref('')
const expandAll = ref(true)
const selectedId = ref(null)

const form = reactive({ name: '', explanation: '', is_key: 0 })
const saving = ref(false)
const explaining = ref(false)

const addVisible = ref(false)
const addParent = ref(null)
const addForm = reactive({ name: '' })
const adding = ref(false)

const generateVisible = ref(false)
const generateMode = ref('replace')
const generating = ref(false)
const resourceLoading = ref(false)
const resources = ref([])
const selectedResourceIds = ref([])

const switchIcon = computed(() => (expandAll.value ? ArrowUp : ArrowDown))

function courseLabel(c) {
  const parts = [c.course_name]
  if (c.teacher_name) parts.push(c.teacher_name)
  if (c.semester) parts.push(c.semester)
  return parts.join(' · ')
}

const structureResources = computed(() =>
  resources.value.filter(r => ['PPT类', '讲义类'].includes(r.category || '讲义类'))
)

function categoryTagType(category) {
  return { PPT类: 'warning', 讲义类: 'primary', 习题类: 'success' }[category] || 'info'
}

const flatNodes = computed(() => {
  const list = []
  const walk = (nodes) => {
    for (const n of nodes || []) {
      list.push(n)
      if (n.children?.length) walk(n.children)
    }
  }
  walk(treeData.value)
  return list
})

const stats = computed(() => {
  const list = flatNodes.value
  return {
    total: list.length,
    roots: treeData.value.length,
    explained: list.filter(n => n.explanation && n.explanation.trim()).length,
    keys: list.filter(n => n.is_key).length
  }
})

const selectedNode = computed(() => flatNodes.value.find(n => n.id === selectedId.value) || null)

function findNodePath(id) {
  const path = []
  function walk(nodes, trail) {
    for (const n of nodes || []) {
      const next = [...trail, n]
      if (n.id === id) { path.push(...next); return true }
      if (n.children?.length && walk(n.children, next)) return true
    }
    return false
  }
  walk(treeData.value, [])
  return path
}

const pathText = computed(() => {
  if (!selectedId.value) return ''
  const p = findNodePath(selectedId.value)
  return p.length ? p.map(n => n.name).join(' / ') : ''
})

const depthLabel = computed(() => {
  if (!selectedId.value) return ''
  const p = findNodePath(selectedId.value)
  if (!p.length) return ''
  return p.length === 1 ? '章节 / 大类' : p.length === 2 ? '二级知识点' : '三级知识点'
})

async function loadCourses() {
  loadingCourses.value = true
  try {
    const res = await getCourseList().catch(() => [])
    courses.value = Array.isArray(res) ? res : (res?.list || [])
    if (courses.value.length) {
      const saved = Number(localStorage.getItem('knowledge_course_id'))
      const valid = courses.value.some(c => c.id === saved) ? saved : courses.value[0].id
      courseId.value = valid
      await loadTree()
    }
  } finally {
    loadingCourses.value = false
  }
}

function handleCourseChange(id) {
  if (id) localStorage.setItem('knowledge_course_id', String(id))
  selectedId.value = null
  loadTree()
}

async function loadTree(keepId) {
  if (!courseId.value) {
    treeData.value = []
    selectedId.value = null
    return
  }
  const res = await getKnowledgeTree({ course_id: courseId.value }).catch(() => [])
  treeData.value = res || []
  const target = keepId || selectedId.value
  const exists = target && flatNodes.value.some(n => n.id === target)
  selectedId.value = exists ? target : (treeData.value[0]?.id || null)
  if (selectedId.value) {
    syncForm(selectedNode.value)
    await nextTick()
    treeRef.value?.setCurrentKey(selectedId.value)
  }
}

function syncForm(node) {
  if (!node) return
  form.name = node.name
  form.explanation = node.explanation || ''
  form.is_key = node.is_key ? 1 : 0
}

function handleNodeClick(data) {
  selectedId.value = data.id
  syncForm(data)
}

function filterTree() {
  treeRef.value?.filter(keyword.value)
}

function filterNode(value, data) {
  if (!value) return true
  return (data.name || '').includes(value)
}

function toggleExpand() {
  expandAll.value = !expandAll.value
  const nodes = treeRef.value?.store?.nodesMap || {}
  Object.values(nodes).forEach(node => {
    if (node.level > 0 && node.childNodes?.length) {
      node.expanded = expandAll.value
    }
  })
}

async function saveNode() {
  if (!selectedNode.value) return
  if (!form.name.trim()) return ElMessage.warning('知识点名称不能为空')
  saving.value = true
  try {
    await updateKnowledge(selectedNode.value.id, {
      name: form.name.trim(),
      explanation: form.explanation,
      is_key: form.is_key ? 1 : 0
    })
    ElMessage.success('已保存，学生端已同步')
    await loadTree(selectedNode.value.id)
    syncForm(selectedNode.value)
  } finally {
    saving.value = false
  }
}

async function regenerateExplanation() {
  if (!selectedNode.value) return
  explaining.value = true
  try {
    const res = await generateKnowledgeExplanation(selectedNode.value.id)
    form.explanation = res?.explanation || form.explanation
    ElMessage.success('解析已生成')
    await loadTree(selectedNode.value.id)
    syncForm(selectedNode.value)
  } finally {
    explaining.value = false
  }
}

function openAddDialog(parent) {
  addParent.value = parent || null
  addForm.name = ''
  addVisible.value = true
}

async function handleAdd() {
  const name = addForm.name.trim()
  if (!name) return ElMessage.warning('请输入知识点名称')
  adding.value = true
  try {
    await addKnowledge({
      course_id: courseId.value,
      parent_id: addParent.value?.id || 0,
      name
    })
    ElMessage.success('新增成功')
    addVisible.value = false
    await loadTree(addParent.value?.id)
  } finally {
    adding.value = false
  }
}

async function handleDelete(node) {
  if (!node) return
  try {
    await ElMessageBox.confirm(
      `确认删除「${node.name}」及其所有子知识点？学生的个人修改会一并移除。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  await deleteKnowledge(node.id)
  ElMessage.success('删除成功')
  selectedId.value = null
  await loadTree()
}

async function openGenerateDialog() {
  generateVisible.value = true
  generateMode.value = 'replace'
  if (!resources.value.length) await loadResources()
  selectAllResources()
}

async function loadResources() {
  resourceLoading.value = true
  try {
    const list = await getResourceList({ course_id: courseId.value }).catch(() => [])
    resources.value = Array.isArray(list) ? list : []
  } finally {
    resourceLoading.value = false
  }
}

function selectAllResources() {
  selectedResourceIds.value = structureResources.value.map(r => r.id)
}

async function handleGenerate() {
  if (!selectedResourceIds.value.length) return ElMessage.warning('请至少选择一份资料')
  generating.value = true
  try {
    const res = await generateKnowledge({
      course_id: courseId.value,
      resource_ids: selectedResourceIds.value,
      mode: generateMode.value
    })
    const typeText = {
      chapter: '按章节',
      category: '按大类',
      mixed: '按资料结构'
    }[res?.hierarchy_type] || '按资料结构'
    if (res?.failed_batches) {
      ElMessage.warning(`已${typeText}生成 ${res.count} 个知识点，另有 ${res.failed_batches} 批资料未能解析，可重试或单独选择资料生成`)
    } else {
      ElMessage.success(`已${typeText}生成 ${res?.count || 0} 个知识点`)
    }
    generateVisible.value = false
    resources.value = []
    await loadTree()
  } finally {
    generating.value = false
  }
}

onMounted(loadCourses)
</script>

<style scoped>
.knowledge-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: calc(100vh - 108px);
}

.page-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
}

.head-title h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 650;
  color: var(--ink-900);
  letter-spacing: 0.3px;
}

.head-title p {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--ink-500);
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.course-select {
  width: 290px;
}

.stat-strip {
  display: flex;
  align-items: center;
  gap: 28px;
  padding: 14px 20px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-xs);
  flex-wrap: wrap;
}

.stat-item {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.stat-num {
  font-size: 21px;
  font-weight: 700;
  color: var(--ink-900);
  font-variant-numeric: tabular-nums;
}

.stat-num.accent {
  color: var(--brand-accent);
}

.stat-label {
  font-size: 12.5px;
  color: var(--ink-500);
}

.stat-note {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--ink-400);
}

.main-card {
  flex: 1;
  border-radius: var(--radius-md);
  border: 1px solid var(--line);
}

.main-card :deep(.el-card__body) {
  padding: 14px;
  height: 100%;
}

.board {
  height: 100%;
  min-height: 520px;
}

.board > .el-col {
  height: 100%;
}

.tree-panel,
.edit-panel,
.empty-panel {
  height: calc(100vh - 288px);
  min-height: 480px;
  display: flex;
  flex-direction: column;
  background: #fbfcfe;
  border: 1px solid var(--line-soft);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--line-soft);
  background: #fff;
}

.panel-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 600;
  color: var(--ink-900);
}

.panel-title .el-icon {
  color: var(--brand-accent);
}

.tree-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}

.search-input {
  width: 160px;
}

.tree-scroll {
  flex: 1;
}

.knowledge-tree {
  padding: 8px 10px 14px;
  background: transparent;
}

.knowledge-tree :deep(.el-tree-node__content) {
  height: 36px;
  border-radius: 7px;
  margin: 1px 0;
}

.knowledge-tree :deep(.el-tree-node.is-current > .el-tree-node__content) {
  background: #eef4fe;
}

.tree-node {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-right: 6px;
  min-width: 0;
}

.node-main {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.key-star {
  color: #d97706;
  font-size: 13px;
  flex-shrink: 0;
}

.node-label {
  font-size: 13.5px;
  color: var(--ink-700);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.node-label.is-key {
  color: var(--ink-900);
  font-weight: 600;
}

.no-exp {
  flex-shrink: 0;
  font-size: 11px;
  color: #d97706;
  background: #fef6e7;
  border-radius: 4px;
  padding: 0 5px;
  line-height: 17px;
}

.node-actions {
  opacity: 0;
  transition: opacity 0.15s;
  flex-shrink: 0;
}

.tree-node:hover .node-actions {
  opacity: 1;
}

.edit-scroll {
  flex: 1;
}

.panel-actions {
  display: flex;
  gap: 8px;
}

.panel-body {
  padding: 16px 18px 18px;
}

.path-line {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--ink-500);
  padding: 8px 10px;
  background: #f4f7fb;
  border-radius: 7px;
  margin-bottom: 14px;
  overflow: hidden;
}

.path-line span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.edit-form :deep(.el-form-item__label) {
  padding-bottom: 6px;
  font-size: 13px;
  color: var(--ink-700);
  font-weight: 500;
}

.form-row {
  display: flex;
  gap: 18px;
}

.name-item {
  flex: 1;
}

.key-item {
  width: 220px;
}

.key-item :deep(.el-form-item__content) {
  display: flex;
  align-items: center;
  gap: 8px;
}

.key-hint {
  font-size: 12px;
  color: var(--ink-400);
}

.exp-label {
  display: flex;
  align-items: center;
  gap: 10px;
}

.exp-tip {
  font-size: 12px;
  font-weight: 400;
  color: var(--ink-400);
}

.edit-form :deep(.el-textarea__inner) {
  line-height: 1.75;
  font-size: 13.5px;
  color: var(--ink-700);
  padding: 12px 14px;
  background: #fff;
}

.meta-line {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-top: 6px;
  font-size: 12px;
  color: var(--ink-400);
  flex-wrap: wrap;
}

.meta-line span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.panel-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 16px;
  border-top: 1px solid var(--line-soft);
  background: #fbfcfe;
}

.sync-tip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--ink-400);
}

.empty-panel {
  align-items: center;
  justify-content: center;
}

.empty-tip {
  font-size: 12.5px;
  color: var(--ink-400);
}

.empty-course-card {
  min-height: 420px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.gen-section {
  margin-bottom: 18px;
}

.gen-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-900);
  margin-bottom: 10px;
}

.gen-resource-list {
  max-height: 230px;
  overflow-y: auto;
  border: 1px solid var(--line);
  border-radius: 9px;
  padding: 6px 10px;
  background: #fbfcfe;
}

.gen-resource-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 4px;
  border-radius: 6px;
  cursor: pointer;
}

.gen-resource-item:hover {
  background: #f2f6fc;
}

.res-name {
  flex: 1;
  font-size: 13px;
  color: var(--ink-700);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gen-tools {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}

.gen-count {
  margin-left: auto;
  font-size: 12px;
  color: var(--ink-400);
}

.gen-alert {
  margin-top: 10px;
}

@media (max-width: 992px) {
  .tree-panel,
  .edit-panel,
  .empty-panel {
    height: auto;
    min-height: 420px;
    margin-bottom: 14px;
  }

  .course-select {
    width: 100%;
  }

  .head-actions {
    width: 100%;
    flex-wrap: wrap;
  }
}
</style>
