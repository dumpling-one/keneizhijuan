<template>
  <div class="student-knowledge">
    <div class="page-head">
      <div class="head-title">
        <h2>知识点</h2>
        <p v-if="course">
          {{ course.course_name }} · {{ course.teacher_name || '未设置教师' }} · {{ course.semester || '' }}
        </p>
        <p v-else>还没有选择课程</p>
      </div>
      <div class="head-actions">
        <el-tag v-if="course" type="info" effect="plain" round>教师整理 · 个人修改仅自己可见</el-tag>
        <el-button :icon="Refresh" :loading="loading" :disabled="!course" @click="loadTree">刷新</el-button>
      </div>
    </div>

    <el-empty v-if="!course" description="请先加入或选择一门课程">
      <el-button type="primary" @click="$router.push('/student/courses')">去我的课程</el-button>
    </el-empty>

    <template v-else>
      <div class="stat-strip">
        <span class="stat"><b>{{ stats.total }}</b> 个知识点</span>
        <span class="divider" />
        <span class="stat"><b class="warm">{{ stats.keys }}</b> 个重点</span>
        <span class="divider" />
        <span class="stat"><b class="cool">{{ stats.overrides }}</b> 处个人修改</span>
        <span class="stat-note">老师的更新会自动同步；你的个人修改会一直保留在你的账号下</span>
      </div>

      <el-row :gutter="16" class="board">
        <el-col :xs="24" :md="9">
          <div class="tree-panel">
            <div class="panel-header">
              <div class="panel-title">
                <el-icon><Collection /></el-icon>
                <span>知识结构</span>
              </div>
              <el-input
                v-model="keyword"
                size="small"
                placeholder="搜索知识点"
                clearable
                :prefix-icon="Search"
                class="search-input"
                @input="filterTree"
              />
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
                    <el-icon v-if="data.is_key" class="key-star"><StarFilled /></el-icon>
                    <span class="node-label" :class="{ 'is-key': data.is_key }">{{ data.name }}</span>
                    <span v-if="data.has_override" class="mine-dot" title="你修改过">个人</span>
                  </div>
                </template>
              </el-tree>
              <el-empty
                v-if="!treeData.length"
                description="老师还没有整理该课程的知识点"
                :image-size="90"
              />
            </el-scrollbar>
          </div>
        </el-col>

        <el-col :xs="24" :md="15">
          <div v-if="selected" class="detail-panel">
            <div class="panel-header">
              <div class="panel-title">
                <el-icon><Document /></el-icon>
                <span class="title-text">{{ selected.name }}</span>
                <el-tag v-if="selected.is_key" type="warning" size="small" effect="light">重点</el-tag>
                <el-tag v-if="selected.has_override" size="small" effect="plain">个人修改</el-tag>
              </div>
              <div class="panel-actions">
                <el-button
                  size="small"
                  :icon="selected.is_key ? StarFilled : Star"
                  @click="togglePersonalKey"
                >{{ selected.is_key ? '取消重点' : '标为重点' }}</el-button>
                <template v-if="!editing">
                  <el-button size="small" type="primary" :icon="EditPen" @click="startEdit">个人修改</el-button>
                </template>
                <template v-else>
                  <el-button size="small" @click="cancelEdit">取消</el-button>
                  <el-button size="small" type="primary" :loading="saving" @click="saveEdit">保存修改</el-button>
                </template>
              </div>
            </div>

            <el-scrollbar class="detail-scroll">
              <div class="detail-body">
                <div class="path-line">
                  <el-icon><Location /></el-icon>
                  <span>{{ pathText }}</span>
                </div>

                <el-alert
                  v-if="teacherNewer"
                  type="info"
                  :closable="false"
                  show-icon
                  class="sync-alert"
                >
                  <template #title>
                    老师近期更新了这个知识点，你仍保留了自己的个人修改。
                    <el-button link type="primary" size="small" @click="restoreTeacher">恢复为教师版本</el-button>
                  </template>
                </el-alert>

                <template v-if="editing">
                  <div class="edit-tip">
                    <el-icon><InfoFilled /></el-icon>
                    个人修改只保存在你的账号下，老师和同学都看不到。
                  </div>
                  <el-input
                    v-model="editForm.explanation"
                    type="textarea"
                    :rows="14"
                    resize="none"
                    maxlength="20000"
                    placeholder="写下你对该知识点的理解、补充或笔记"
                  />
                  <div class="edit-key-row">
                    <span>个人重点标记</span>
                    <el-switch
                      v-model="editForm.is_key"
                      :active-value="1"
                      :inactive-value="0"
                      inline-prompt
                      active-text="重点"
                      inactive-text="普通"
                    />
                  </div>
                </template>

                <template v-else>
                  <div class="exp-box">
                    <div v-if="selected.explanation" class="exp-text">{{ selected.explanation }}</div>
                    <el-empty v-else description="老师还没有为该知识点整理解析" :image-size="70" />
                  </div>

                  <div v-if="selected.has_override" class="teacher-origin">
                    <div class="origin-head">
                      <span><el-icon><Document /></el-icon> 教师原版解析</span>
                      <el-button link type="primary" size="small" @click="restoreTeacher">恢复教师版本</el-button>
                    </div>
                    <div class="origin-text">{{ selected.teacher_explanation || '教师暂未填写解析' }}</div>
                    <div class="origin-tip">当前显示的是你的个人修改版本，教师版本仅作对照</div>
                  </div>
                </template>
              </div>
            </el-scrollbar>
          </div>

          <div v-else class="empty-panel">
            <el-empty description="请选择左侧知识点查看解析" :image-size="100" />
          </div>
        </el-col>
      </el-row>
    </template>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Search, Refresh, Star, StarFilled, EditPen, Document, Collection,
  Location, InfoFilled
} from '@element-plus/icons-vue'
import { getKnowledgeTree, savePersonalKnowledge, resetPersonalKnowledge } from '@/api/knowledge'
import {
  studentCourseId, studentCourses, currentStudentCourse
} from '@/utils/studentCourse'

const treeData = ref([])
const treeRef = ref(null)
const keyword = ref('')
const selectedId = ref(null)
const loading = ref(false)

const editing = ref(false)
const saving = ref(false)
const editForm = reactive({ explanation: '', is_key: 0 })

const course = computed(() => currentStudentCourse())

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

const stats = computed(() => ({
  total: flatNodes.value.length,
  keys: flatNodes.value.filter(n => n.is_key).length,
  overrides: flatNodes.value.filter(n => n.has_override).length
}))

const selected = computed(() => flatNodes.value.find(n => n.id === selectedId.value) || null)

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

const teacherNewer = computed(() => {
  const n = selected.value
  if (!n?.has_override || !n.override_updated_at || !n.teacher_updated_at) return false
  return new Date(n.teacher_updated_at).getTime() > new Date(n.override_updated_at).getTime()
})

async function loadTree(keepId) {
  if (!studentCourseId.value) {
    treeData.value = []
    selectedId.value = null
    return
  }
  loading.value = true
  try {
    const res = await getKnowledgeTree({ course_id: studentCourseId.value }).catch(() => [])
    treeData.value = res || []
    const target = keepId || selectedId.value
    const exists = target && flatNodes.value.some(n => n.id === target)
    selectedId.value = exists ? target : (treeData.value[0]?.id || null)
    cancelEdit()
    if (selectedId.value) {
      await nextTick()
      treeRef.value?.setCurrentKey(selectedId.value)
    }
  } finally {
    loading.value = false
  }
}

function handleNodeClick(data) {
  if (editing.value) {
    editing.value = false
  }
  selectedId.value = data.id
}

function filterTree() {
  treeRef.value?.filter(keyword.value)
}

function filterNode(value, data) {
  if (!value) return true
  return (data.name || '').includes(value)
}

function startEdit() {
  if (!selected.value) return
  editForm.explanation = selected.value.explanation || ''
  editForm.is_key = selected.value.is_key ? 1 : 0
  editing.value = true
}

function cancelEdit() {
  editing.value = false
}

async function saveEdit() {
  if (!selected.value) return
  saving.value = true
  try {
    await savePersonalKnowledge(selected.value.id, {
      explanation: editForm.explanation,
      is_key: editForm.is_key ? 1 : 0
    })
    ElMessage.success('已保存，仅你自己可见')
    editing.value = false
    await loadTree(selected.value.id)
  } finally {
    saving.value = false
  }
}

async function togglePersonalKey() {
  if (!selected.value) return
  const next = selected.value.is_key ? 0 : 1
  const explanation = selected.value.override_explanation ?? null
  await savePersonalKnowledge(selected.value.id, { explanation, is_key: next })
  ElMessage.success(next ? '已标记为个人重点' : '已取消个人重点')
  await loadTree(selected.value.id)
}

async function restoreTeacher() {
  if (!selected.value) return
  try {
    await ElMessageBox.confirm('恢复后将清除你的个人修改，显示老师的最新版本。', '恢复教师版本', {
      type: 'warning',
      confirmButtonText: '恢复',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  await resetPersonalKnowledge(selected.value.id)
  ElMessage.success('已恢复为教师版本')
  editing.value = false
  await loadTree(selected.value.id)
}

watch(
  [studentCourseId, () => studentCourses.value.length],
  () => {
    if (studentCourseId.value) loadTree()
  },
  { immediate: true }
)
</script>

<style scoped>
.student-knowledge {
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
  color: #16324f;
  letter-spacing: 0.3px;
}

.head-title p {
  margin: 6px 0 0;
  font-size: 13px;
  color: #64748b;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.stat-strip {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 13px 20px;
  background: #fff;
  border: 1px solid #e6ebf2;
  border-radius: 12px;
  box-shadow: 0 1px 2px rgba(15, 28, 46, 0.04);
  flex-wrap: wrap;
}

.stat {
  font-size: 13px;
  color: #64748b;
}

.stat b {
  font-size: 18px;
  color: #1e3a5f;
  margin-right: 3px;
}

.stat b.warm {
  color: #d97706;
}

.stat b.cool {
  color: #2563eb;
}

.divider {
  width: 1px;
  height: 16px;
  background: #e6ebf2;
}

.stat-note {
  margin-left: auto;
  font-size: 12px;
  color: #94a3b8;
}

.board {
  min-height: 520px;
}

.tree-panel,
.detail-panel,
.empty-panel {
  height: calc(100vh - 250px);
  min-height: 500px;
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid #e6ebf2;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(15, 28, 46, 0.04);
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid #eef2f7;
  background: #fbfcfe;
}

.panel-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 600;
  color: #16324f;
  min-width: 0;
}

.panel-title > .el-icon {
  color: #2563eb;
  flex-shrink: 0;
}

.title-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-input {
  width: 155px;
  flex-shrink: 0;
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
  gap: 6px;
  padding-right: 8px;
  min-width: 0;
}

.key-star {
  color: #d97706;
  font-size: 13px;
  flex-shrink: 0;
}

.node-label {
  font-size: 13.5px;
  color: #334155;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.node-label.is-key {
  color: #16324f;
  font-weight: 600;
}

.mine-dot {
  margin-left: auto;
  flex-shrink: 0;
  font-size: 11px;
  line-height: 17px;
  color: #2563eb;
  background: #eef4fe;
  border-radius: 4px;
  padding: 0 5px;
}

.panel-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.detail-scroll {
  flex: 1;
}

.detail-body {
  padding: 16px 18px 20px;
}

.path-line {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: #64748b;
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

.sync-alert {
  margin-bottom: 14px;
}

.exp-box {
  background: #fbfcfe;
  border: 1px solid #eef2f7;
  border-radius: 10px;
  padding: 16px 18px;
  min-height: 220px;
}

.exp-text {
  font-size: 14px;
  line-height: 1.9;
  color: #334155;
  white-space: pre-wrap;
  word-break: break-word;
}

.teacher-origin {
  margin-top: 16px;
  border: 1px dashed #d9e2ee;
  border-radius: 10px;
  padding: 12px 14px;
  background: #fafbfd;
}

.origin-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 600;
  color: #475569;
}

.origin-head span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.origin-text {
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.8;
  color: #64748b;
  white-space: pre-wrap;
  word-break: break-word;
}

.origin-tip {
  margin-top: 8px;
  font-size: 11.5px;
  color: #94a3b8;
}

.edit-tip {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
  padding: 9px 12px;
  font-size: 12.5px;
  color: #2563eb;
  background: #eef4fe;
  border-radius: 8px;
}

.edit-key-row {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 12px;
  font-size: 13px;
  color: #475569;
}

.detail-body :deep(.el-textarea__inner) {
  line-height: 1.8;
  font-size: 13.5px;
  padding: 12px 14px;
  background: #fff;
}

.empty-panel {
  align-items: center;
  justify-content: center;
}

@media (max-width: 992px) {
  .tree-panel,
  .detail-panel,
  .empty-panel {
    height: auto;
    min-height: 420px;
    margin-bottom: 14px;
  }

  .stat-note {
    margin-left: 0;
  }
}
</style>
