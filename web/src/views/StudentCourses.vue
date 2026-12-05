﻿<template>
  <div class="student-courses">
    <div class="page-head">
      <div>
        <h2>我的课程</h2>
        <p>这里是你已加入的课程，点击课程卡片即可进入课程资源。</p>
      </div>
      <div class="head-actions">
        <el-button :icon="Refresh" :loading="loadingStudentCourses" @click="loadStudentCourses">刷新</el-button>
        <el-button type="primary" :icon="Plus" @click="showJoinDialog = true">加入课程</el-button>
      </div>
    </div>

    <el-empty
      v-if="!loadingStudentCourses && !studentCourses.length"
      description="还没有加入任何课程"
    >
      <el-button type="primary" @click="showJoinDialog = true">使用课程码加入</el-button>
    </el-empty>

    <div v-else class="course-groups" v-loading="loadingStudentCourses">
      <section v-for="group in groups" :key="group.name" class="course-group">
        <div class="group-title">
          <span class="group-dot"></span>
          {{ group.name }}
          <span class="group-count">{{ group.items.length }} 门课程</span>
        </div>
        <el-row :gutter="16">
          <el-col
            v-for="course in group.items"
            :key="course.id"
            :xs="24" :sm="12" :md="8" :lg="6"
            class="course-col"
          >
            <el-card shadow="hover" class="course-card" @click="enterCourse(course)">
              <div class="course-head">
                <div class="course-name">{{ course.course_name }}</div>
                <el-tag v-if="course.id === studentCourseId" size="small" type="success" effect="light">
                  当前课程
                </el-tag>
              </div>
              <div class="course-meta">
                <div class="meta-row">
                  <el-icon><User /></el-icon>
                  <span>{{ course.teacher_name || '未设置教师' }}</span>
                </div>
                <div class="meta-row">
                  <el-icon><Calendar /></el-icon>
                  <span>{{ course.semester || '未设置学期' }}</span>
                </div>
                <div class="meta-row" v-if="course.class_name">
                  <el-icon><School /></el-icon>
                  <span>{{ course.class_name }}</span>
                </div>
              </div>
              <div class="course-intro">{{ course.course_intro || '暂无课程简介' }}</div>
              <div class="course-footer">
                <span class="enter-text">进入课程资源</span>
                <el-icon><ArrowRight /></el-icon>
              </div>
            </el-card>
          </el-col>
        </el-row>
      </section>
    </div>

    <el-dialog v-model="showJoinDialog" title="加入新课程" width="420px">
      <p class="dialog-tip">请输入教师提供的课程加入码。</p>
      <el-input v-model="joinCode" placeholder="课程加入码" @keyup.enter="handleJoin" />
      <template #footer>
        <el-button @click="showJoinDialog = false">取消</el-button>
        <el-button type="primary" :loading="joining" @click="handleJoin">加入课程</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  Plus, Refresh, User, Calendar, School, ArrowRight
} from '@element-plus/icons-vue'
import { joinCourse } from '@/api/course'
import {
  studentCourses, studentCourseId, loadingStudentCourses,
  loadStudentCourses, setStudentCourse
} from '@/utils/studentCourse'

const router = useRouter()
const joinCode = ref('')
const joining = ref(false)
const showJoinDialog = ref(false)

const groups = computed(() => {
  const map = new Map()
  studentCourses.value.forEach(c => {
    const name = c.category_name || '未分类'
    if (!map.has(name)) map.set(name, [])
    map.get(name).push(c)
  })
  return Array.from(map, ([name, items]) => ({ name, items }))
})

function enterCourse(course) {
  setStudentCourse(course.id)
  router.push('/student/resources')
}

async function handleJoin() {
  if (!joinCode.value.trim()) {
    ElMessage.warning('请输入课程加入码')
    return
  }
  joining.value = true
  try {
    await joinCourse({ course_code: joinCode.value.trim() })
    ElMessage.success('加入课程成功')
    joinCode.value = ''
    showJoinDialog.value = false
    await loadStudentCourses()
  } finally {
    joining.value = false
  }
}

onMounted(loadStudentCourses)
</script>

<style scoped>
.page-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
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

.head-actions {
  display: flex;
  gap: 10px;
}

.course-group {
  margin-bottom: 24px;
}

.group-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #1c3d63;
  margin-bottom: 12px;
}

.group-dot {
  width: 6px;
  height: 16px;
  border-radius: 4px;
  background: linear-gradient(180deg, #6fb1f8, #3f8ef0);
}

.group-count {
  font-size: 12px;
  font-weight: 400;
  color: #8aa2ba;
}

.course-col {
  display: flex;
}

.course-card {
  width: 100%;
  height: 100%;
  min-height: 238px;
  border: none;
  border-radius: 14px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  transition: all 0.2s;
}

.course-card :deep(.el-card__body) {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 18px;
}

.course-card:hover {
  transform: translateY(-2px);
}

.course-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.course-name {
  font-size: 16px;
  font-weight: 600;
  color: #1c3d63;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.course-meta {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.meta-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #4f6b8a;
}

.course-intro {
  margin-top: 12px;
  font-size: 13px;
  color: #8aa2ba;
  line-height: 1.65;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  flex: 1;
}

.course-footer {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed #dbe8fa;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #3f8ef0;
  font-size: 13px;
  font-weight: 500;
}

.dialog-tip {
  margin: 0 0 12px;
  color: #7a90a8;
  font-size: 13px;
}
</style>
