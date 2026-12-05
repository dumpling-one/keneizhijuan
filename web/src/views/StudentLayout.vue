﻿<template>
  <el-container class="student-layout">
    <el-aside :width="collapse ? '64px' : '216px'" class="student-aside">
      <div class="brand-area">
        <img src="/logo.png" alt="课内智卷" class="brand-logo" />
        <div v-if="!collapse" class="brand-text">
          <div class="brand-name">课内智卷</div>
          <div class="brand-sub">学生端 智能评测系统</div>
        </div>
      </div>

      <el-menu
        :default-active="activeMenu"
        :collapse="collapse"
        :collapse-transition="false"
        router
        class="student-menu"
        background-color="transparent"
        text-color="rgba(255,255,255,0.86)"
        active-text-color="#ffffff"
      >
        <el-menu-item v-for="item in menus" :key="item.path" :index="item.path">
          <el-icon><component :is="item.icon" /></el-icon>
          <template #title>{{ item.title }}</template>
        </el-menu-item>
      </el-menu>

      <router-link
        to="/student/settings"
        class="settings-link"
        :class="{ active: activeMenu === '/student/settings', collapsed }"
        title="系统设置"
      >
        <el-icon><Setting /></el-icon>
        <span v-if="!collapse">系统设置</span>
      </router-link>
      <div v-if="!collapse" class="aside-footer">智能评测系统</div>
    </el-aside>

    <el-container>
      <el-header class="student-header">
        <div class="header-left">
          <el-icon class="collapse-btn" @click="collapse = !collapse">
            <Fold v-if="!collapse" />
            <Expand v-else />
          </el-icon>
          <span class="page-title">{{ route.meta.title || '学生端' }}</span>
        </div>
        <div class="header-right">
          <el-select
            v-if="studentCourses.length && !['StudentAgent', 'StudentSettings'].includes(route.name)"
            :model-value="studentCourseId"
            placeholder="选择课程"
            style="width: 210px"
            @change="handleCourseChange"
          >
            <el-option
              v-for="c in studentCourses"
              :key="c.id"
              :label="courseLabel(c)"
              :value="c.id"
            />
          </el-select>
          <el-dropdown trigger="click" popper-class="user-dropdown-popper" @command="handleCommand">
            <div class="user-info">
              <el-avatar
                :size="32"
                class="avatar"
                :src="userStore.user?.avatar ? buildFileUrl(userStore.user.avatar) : ''"
              >
                {{ userStore.user?.name?.charAt(0) || 'S' }}
              </el-avatar>
              <span class="user-name">{{ userStore.user?.name }}</span>
              <el-tag type="success" effect="dark" size="small" round>学生</el-tag>
              <el-icon class="user-arrow"><ArrowDown /></el-icon>
            </div>
            <template #dropdown>
              <el-dropdown-menu class="user-menu">
                <div class="user-menu-head">
                  <div class="user-menu-name">{{ userStore.user?.name || '学生' }}</div>
                  <div class="user-menu-role">学生 · {{ userStore.user?.account || '--' }}</div>
                </div>
                <el-dropdown-item command="settings">
                  <el-icon><Setting /></el-icon><span>系统设置</span>
                </el-dropdown-item>
                <el-dropdown-item divided command="logout" class="logout-item">
                  <el-icon><SwitchButton /></el-icon><span>退出登录</span>
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>

      <el-main class="student-main">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import {
  Fold, Expand, SwitchButton, Reading, Files, Document, TrendCharts, ChatDotRound, Medal, Setting, Notebook, ArrowDown, Collection
} from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { courseLabel } from '@/utils/course'
import { fileUrl as buildFileUrl } from '@/utils/fileUrl'
import {
  studentCourses, studentCourseId, loadStudentCourses, setStudentCourse
} from '@/utils/studentCourse'
import { allDrafts } from '@/utils/examDraft'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const collapse = ref(false)

const menus = [
  { path: '/student/courses', title: '我的课程', icon: Reading },
  { path: '/student/resources', title: '课程资源', icon: Files },
  { path: '/student/knowledge', title: '知识点', icon: Collection },
  { path: '/student/exams', title: '练习与考试', icon: Document },
  { path: '/student/records', title: '我的成绩', icon: TrendCharts },
  { path: '/student/wrong', title: '错题整理', icon: Notebook },
  { path: '/student/badges', title: '徽章中心', icon: Medal },
  { path: '/student/agent', title: '智学小卷', icon: ChatDotRound }
]

const activeMenu = computed(() => route.path)

function handleCourseChange(id) {
  setStudentCourse(id)
}

function handleCommand(cmd) {
  if (cmd === 'settings') router.push('/student/settings')
  else if (cmd === 'logout') handleLogout()
}

function handleLogout() {
  userStore.logout()
  router.replace('/login')
}

// 登录进入学生端时，若本机存有未完成的考试草稿，弹窗引导继续作答
async function checkResumeDraft() {
  const uid = userStore.user?.id
  if (!uid) return
  const drafts = allDrafts(uid)
  if (!drafts.length) return
  const d = drafts[0]
  try {
    await ElMessageBox.confirm(
      `检测到你上次有未完成的「${d.title}」，是否基于上次作答继续？`,
      '继续上次考试',
      { confirmButtonText: '继续作答', cancelButtonText: '暂不', type: 'warning' }
    )
    router.push({ path: '/student/exams', query: { resume: d.paper_id } })
  } catch (_) {
    // 学生选择暂不：不跳转，可稍后在「练习与考试」中继续
  }
}

onMounted(() => {
  document.body.classList.add('student-theme')
  loadStudentCourses()
  checkResumeDraft()
})

onUnmounted(() => {
  document.body.classList.remove('student-theme')
})
</script>

<style scoped>
.student-layout {
  height: 100vh;
}

.student-aside {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: linear-gradient(180deg, #3e6cae 0%, #5183c1 55%, #6d9bcf 100%);
  border-right: 1px solid rgba(255, 255, 255, 0.08);
  transition: width 0.25s;
}

.student-aside::before {
  content: '';
  position: absolute;
  top: -80px;
  right: -80px;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.18), transparent 68%);
  pointer-events: none;
}

.brand-area {
  position: relative;
  z-index: 1;
  height: 78px;
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 0 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.16);
}

.brand-logo {
  width: 40px;
  height: 40px;
  padding: 3px;
  border-radius: 12px;
  background: #fff;
  object-fit: contain;
  flex-shrink: 0;
  box-shadow: 0 6px 16px rgba(30, 80, 160, 0.28);
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
  overflow: hidden;
}

.brand-name {
  font-size: 19px;
  font-weight: 800;
  letter-spacing: 3px;
  color: #fff;
  white-space: nowrap;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
}

.brand-sub {
  margin-top: 4px;
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 1.2px;
  color: rgba(255, 255, 255, 0.7);
  white-space: nowrap;
}

.student-menu {
  position: relative;
  z-index: 1;
  flex: 1;
  padding: 10px 8px;
  border-right: none;
  background: transparent !important;
}

.student-menu :deep(.el-menu-item) {
  position: relative;
  height: 50px;
  line-height: 50px;
  margin: 5px 2px;
  border-radius: 11px;
  font-weight: 500;
  transition: background 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}

.student-menu :deep(.el-menu-item .el-icon) {
  font-size: 18px;
  transition: transform 0.2s ease;
}

.student-menu :deep(.el-menu-item:hover) {
  background-color: rgba(255, 255, 255, 0.08) !important;
  transform: translateX(2px);
}

.student-menu :deep(.el-menu-item.is-active) {
  background: rgba(255, 255, 255, 0.14) !important;
  color: #fff !important;
  font-weight: 600;
  box-shadow: none;
}

.student-menu :deep(.el-menu-item.is-active::before) {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 18px;
  border-radius: 0 3px 3px 0;
  background: #fff;
}

.settings-link {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 12px;
  height: 46px;
  margin: 8px 10px 10px;
  padding: 0 12px;
  border-radius: 11px;
  color: rgba(255, 255, 255, 0.88);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
  transition: background 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}

.settings-link:hover {
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
  transform: translateY(-1px);
  box-shadow: 0 8px 18px rgba(30, 80, 160, 0.18);
}

.settings-link.active {
  background: linear-gradient(90deg, rgba(255, 255, 255, 0.3), rgba(255, 255, 255, 0.14));
  color: #fff;
  font-weight: 700;
  border-color: rgba(255, 255, 255, 0.3);
}

.settings-link .el-icon {
  font-size: 18px;
  flex-shrink: 0;
  transition: transform 0.3s ease;
}

.settings-link:hover .el-icon {
  transform: rotate(25deg);
}

.settings-link.collapsed {
  justify-content: center;
  padding: 0;
}

.aside-footer {
  position: relative;
  z-index: 1;
  padding: 12px 16px;
  font-size: 10.5px;
  letter-spacing: 1.4px;
  color: rgba(255, 255, 255, 0.55);
  text-align: center;
}

.student-header {
  position: relative;
  z-index: 5;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 22px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid rgba(215, 230, 247, 0.9);
  box-shadow: 0 2px 14px rgba(45, 100, 180, 0.06);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.collapse-btn {
  font-size: 20px;
  color: #4d6b8a;
  cursor: pointer;
  padding: 7px;
  border-radius: 9px;
  transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease;
}

.collapse-btn:hover {
  background: linear-gradient(135deg, #eaf3fe, #dcebfb);
  color: #2f6fcc;
  transform: scale(1.05);
}

.page-title {
  font-size: 17px;
  font-weight: 700;
  color: #1c3d63;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.header-right .user-info {
  display: flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid #e3edf9;
  background: #fff;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
}

.header-right .user-info:hover {
  border-color: #bfd8f2;
  box-shadow: 0 6px 16px rgba(63, 142, 240, 0.14);
  transform: translateY(-1px);
}

.avatar {
  color: #fff;
  background: linear-gradient(135deg, #5b9ff5, #3f8ef0);
}

.user-name {
  font-size: 14px;
  font-weight: 600;
  color: #1c3d63;
}

.user-arrow {
  font-size: 12px;
  color: #8aa2ba;
}

.header-right :deep(.el-tag--success) {
  background: linear-gradient(135deg, #6fb1f8, #2f6fcc);
  border-color: transparent;
  color: #fff;
}

.student-main {
  padding: 22px;
  overflow-y: auto;
  background: #f4f6f9;
}

.fade-enter-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.fade-leave-active {
  transition: opacity 0.15s ease;
}

.fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.fade-leave-to {
  opacity: 0;
}
</style>
