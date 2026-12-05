<template>
  <el-container class="layout-container">
    <!-- 侧边栏 -->
    <el-aside :width="collapse ? '64px' : '220px'" class="layout-aside">
      <div class="logo-area">
        <img src="/logo.png" alt="课内智卷" class="logo-img" />
        <div v-if="!collapse" class="logo-texts">
          <span class="logo-text">课内智卷</span>
          <span class="logo-sub">教师端 智能评测系统</span>
        </div>
      </div>
      <el-menu
        :default-active="activeMenu"
        :collapse="collapse"
        :collapse-transition="false"
        background-color="#123a68"
        text-color="rgba(203,216,232,0.9)"
        active-text-color="#ffffff"
        router
        class="side-menu"
      >
        <template v-for="item in menuList" :key="item.path">
          <el-menu-item :index="item.path">
            <el-icon><component :is="item.icon" /></el-icon>
            <template #title>{{ item.title }}</template>
          </el-menu-item>
        </template>
      </el-menu>

      <router-link
        to="/settings"
        class="settings-link"
        :class="{ active: activeMenu === '/settings', collapsed }"
        title="系统设置"
      >
        <el-icon><Setting /></el-icon>
        <span v-if="!collapse">系统设置</span>
      </router-link>
    </el-aside>

    <!-- 主区域 -->
    <el-container>
      <!-- 顶栏 -->
      <el-header class="layout-header">
        <div class="header-left">
          <el-icon class="collapse-btn" @click="collapse = !collapse">
            <Fold v-if="!collapse" />
            <Expand v-else />
          </el-icon>
          <el-breadcrumb separator="/">
            <el-breadcrumb-item :to="{ path: '/dashboard' }">首页</el-breadcrumb-item>
            <el-breadcrumb-item v-if="currentTitle">{{ currentTitle }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>
        <div class="header-right">
          <el-dropdown trigger="click" popper-class="user-dropdown-popper" @command="handleCommand">
            <div class="user-info">
              <el-avatar
                :size="32"
                :src="userStore.user?.avatar ? buildFileUrl(userStore.user.avatar) : ''"
                :style="{ background: isLeader ? 'linear-gradient(135deg,#c08a2e,#9a6b18)' : 'linear-gradient(135deg,#3b6fb5,#1e4b8f)' }"
              >
                {{ userStore.user?.name?.charAt(0) || 'U' }}
              </el-avatar>
              <span class="user-name">{{ userStore.user?.name || '未登录' }}</span>
              <span class="user-role">{{ isLeader ? '课程组长' : '教师' }}</span>
              <el-icon class="user-arrow"><ArrowDown /></el-icon>
            </div>
            <template #dropdown>
              <el-dropdown-menu class="user-menu">
                <div class="user-menu-head">
                  <div class="user-menu-name">{{ userStore.user?.name || '未登录' }}</div>
                  <div class="user-menu-role">
                    {{ isLeader ? '课程组长' : '教师' }} · {{ userStore.user?.account || '--' }}
                  </div>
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

      <!-- 内容区 -->
      <el-main class="layout-main">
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
import { ref, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import {
  Fold, Expand, ArrowDown, Setting, SwitchButton,
  House, User, Reading, Files, Collection, Document, TrendCharts, Trophy, View
} from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { fileUrl as buildFileUrl } from '@/utils/fileUrl'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const collapse = ref(false)

const isLeader = computed(() => userStore.isLeader)

// 菜单配置：leader 多一个"用户管理"
const allMenus = {
  leader: [
    { path: '/dashboard', title: '首页', icon: House },
    { path: '/users', title: '用户管理', icon: User },
    { path: '/courses', title: '课程管理', icon: Reading },
    { path: '/resources', title: '资源管理', icon: Files },
    { path: '/knowledge', title: '知识点管理', icon: Collection },
    { path: '/papers', title: '试卷管理', icon: Document },
    { path: '/review', title: '作答审阅', icon: View },
    { path: '/class-overview', title: '班级学情', icon: TrendCharts },
    { path: '/ranking', title: '学生排名', icon: Trophy }
  ],
  teacher: [
    { path: '/dashboard', title: '首页', icon: House },
    { path: '/courses', title: '课程管理', icon: Reading },
    { path: '/resources', title: '资源管理', icon: Files },
    { path: '/knowledge', title: '知识点管理', icon: Collection },
    { path: '/papers', title: '试卷管理', icon: Document },
    { path: '/review', title: '作答审阅', icon: View },
    { path: '/class-overview', title: '班级学情', icon: TrendCharts },
    { path: '/ranking', title: '学生排名', icon: Trophy }
  ]
}

const menuList = computed(() => allMenus[userStore.user?.role] || allMenus.teacher)
const activeMenu = computed(() => route.path)
const currentTitle = computed(() => route.meta?.title || '')

function handleCommand(cmd) {
  if (cmd === 'settings') {
    router.push('/settings')
  } else if (cmd === 'logout') {
    ElMessageBox.confirm('确认退出登录？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    }).then(() => {
      userStore.logout()
      router.replace('/login')
    }).catch(() => {})
  }
}
</script>

<style scoped>
.layout-container {
  height: 100vh;
}

/* 侧边栏 */
.layout-aside {
  position: relative;
  background:
    radial-gradient(110% 46% at 100% 0%, rgba(96, 165, 250, 0.2), transparent 62%),
    radial-gradient(90% 42% at 0% 100%, rgba(37, 99, 235, 0.16), transparent 66%),
    linear-gradient(168deg, #0e2a4f 0%, #133d72 38%, #18508f 72%, #1d5ba0 100%);
  box-shadow: 5px 0 28px rgba(7, 27, 54, 0.3);
  transition: width 0.25s;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.layout-aside::before {
  content: '';
  position: absolute;
  top: -90px;
  right: -90px;
  width: 240px;
  height: 240px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(191, 219, 254, 0.15), transparent 68%);
  pointer-events: none;
}

.layout-aside::after {
  content: '';
  position: absolute;
  left: -120px;
  bottom: -110px;
  width: 300px;
  height: 300px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(56, 130, 246, 0.18), transparent 70%);
  pointer-events: none;
}

.logo-area {
  position: relative;
  z-index: 1;
  height: 78px;
  padding: 0 16px;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 11px;
  color: #fff;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.logo-img {
  width: 40px;
  height: 40px;
  padding: 3px;
  border-radius: 12px;
  background: #fff;
  object-fit: contain;
  flex-shrink: 0;
  box-shadow: 0 4px 12px rgba(3, 12, 24, 0.3);
}

.logo-texts {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
  overflow: hidden;
}

.logo-text {
  font-size: 19px;
  font-weight: 800;
  letter-spacing: 3px;
  white-space: nowrap;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
}

.logo-sub {
  margin-top: 4px;
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 1.6px;
  white-space: nowrap;
  color: rgba(255, 255, 255, 0.68);
}

.side-menu {
  position: relative;
  z-index: 1;
  flex: 1;
  padding-top: 10px;
  border-right: none;
  background: transparent !important;
}

.side-menu :deep(.el-menu-item) {
  position: relative;
  height: 46px;
  line-height: 46px;
  margin: 3px 10px;
  border-radius: 8px;
  font-size: 14px;
  transition: background 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.side-menu :deep(.el-menu-item .el-icon) {
  font-size: 17px;
  transition: color 0.16s ease;
}

.side-menu :deep(.el-menu-item:hover) {
  background-color: rgba(255, 255, 255, 0.08) !important;
  color: #fff !important;
  transform: translateX(2px);
}

.side-menu :deep(.el-menu-item.is-active) {
  background: linear-gradient(90deg, rgba(96, 165, 250, 0.3), rgba(96, 165, 250, 0.08)) !important;
  font-weight: 600;
  color: #fff !important;
  box-shadow:
    inset 0 0 0 1px rgba(147, 197, 253, 0.22),
    0 4px 14px rgba(3, 15, 32, 0.2);
}

.side-menu :deep(.el-menu-item.is-active::before) {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 20px;
  border-radius: 0 3px 3px 0;
  background: linear-gradient(180deg, #dbeafe, #60a5fa);
  box-shadow: 0 0 10px rgba(147, 197, 253, 0.65);
}

/* 左下角系统设置 */
.settings-link {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 12px;
  height: 44px;
  margin: 8px 10px 12px;
  padding: 0 12px;
  border-radius: 8px;
  color: rgba(255, 255, 255, 0.88);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.12);
  transition: background 0.16s ease, color 0.16s ease;
}

.settings-link:hover {
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
}

.settings-link.active {
  background: linear-gradient(90deg, rgba(96, 165, 250, 0.3), rgba(96, 165, 250, 0.1));
  color: #fff;
  font-weight: 600;
  border-color: rgba(147, 197, 253, 0.28);
  box-shadow: inset 0 0 0 1px rgba(147, 197, 253, 0.12);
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

/* 顶栏 */
.layout-header {
  position: relative;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 60px;
  padding: 0 22px;
  background: #ffffff;
  border-bottom: 1px solid var(--line);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 16px;
}

.header-left :deep(.el-breadcrumb__inner) {
  color: var(--ink-500);
  font-weight: 500;
}

.header-left :deep(.el-breadcrumb__item:last-child .el-breadcrumb__inner) {
  color: var(--ink-900);
  font-weight: 600;
}

.collapse-btn {
  font-size: 19px;
  cursor: pointer;
  color: var(--ink-500);
  padding: 6px;
  border-radius: 7px;
  transition: background 0.16s ease, color 0.16s ease;
}

.collapse-btn:hover {
  background: #f2f5f9;
  color: var(--ink-900);
}

.header-right .user-info {
  display: flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  padding: 4px 10px 4px 6px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: #fff;
  transition: border-color 0.16s ease, background 0.16s ease;
}

.header-right .user-info:hover {
  border-color: #cfd8e3;
  background: #fbfcfe;
}

.user-name {
  font-size: 13.5px;
  color: var(--ink-900);
  font-weight: 600;
}

.user-role {
  padding-left: 9px;
  border-left: 1px solid var(--line);
  font-size: 12px;
  color: var(--ink-400);
}

.user-arrow {
  font-size: 12px;
  color: var(--ink-400);
}

/* 主区域 */
.layout-main {
  padding: 20px 24px 28px;
  overflow-y: auto;
  background: var(--canvas);
}

/* 路由过渡 */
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
