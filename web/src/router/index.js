import { createRouter, createWebHashHistory } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { ElMessage } from 'element-plus'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { title: '登录' }
  },
  {
    path: '/student',
    component: () => import('@/views/StudentLayout.vue'),
    redirect: '/student/courses',
    meta: { title: '学生端', roles: ['student'] },
    children: [
      {
        path: 'courses',
        name: 'StudentCourses',
        component: () => import('@/views/StudentCourses.vue'),
        meta: { title: '我的课程', roles: ['student'] }
      },
      {
        path: 'resources',
        name: 'StudentResources',
        component: () => import('@/views/StudentResources.vue'),
        meta: { title: '课程资源', roles: ['student'] }
      },
      {
        path: 'knowledge',
        name: 'StudentKnowledge',
        component: () => import('@/views/StudentKnowledge.vue'),
        meta: { title: '知识点', roles: ['student'] }
      },
      {
        path: 'exams',
        name: 'StudentExams',
        component: () => import('@/views/StudentExams.vue'),
        meta: { title: '练习与考试', roles: ['student'] }
      },
      {
        path: 'records',
        name: 'StudentRecords',
        component: () => import('@/views/StudentRecords.vue'),
        meta: { title: '我的成绩', roles: ['student'] }
      },
      {
        path: 'wrong',
        name: 'StudentWrongQuestions',
        component: () => import('@/views/StudentWrongQuestions.vue'),
        meta: { title: '错题整理', roles: ['student'] }
      },
      {
        path: 'badges',
        name: 'StudentBadges',
        component: () => import('@/views/StudentBadges.vue'),
        meta: { title: '徽章中心', roles: ['student'] }
      },
      {
        path: 'agent',
        name: 'StudentAgent',
        component: () => import('@/views/StudentAgent.vue'),
        meta: { title: '智学小卷', roles: ['student'] }
      },
      {
        path: 'settings',
        name: 'StudentSettings',
        component: () => import('@/views/StudentSettings.vue'),
        meta: { title: '系统设置', roles: ['student'] }
      }
    ]
  },
  {
    path: '/',
    component: () => import('@/views/Layout.vue'),
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/Dashboard.vue'),
        meta: { title: '首页', roles: ['leader', 'teacher'] }
      },
      {
        path: 'users',
        name: 'UserManage',
        component: () => import('@/views/UserManage.vue'),
        meta: { title: '用户管理', roles: ['leader'] }
      },
      {
        path: 'courses',
        name: 'CourseList',
        component: () => import('@/views/CourseList.vue'),
        meta: { title: '课程管理', roles: ['leader', 'teacher'] }
      },
      {
        path: 'resources',
        name: 'ResourceManage',
        component: () => import('@/views/ResourceManage.vue'),
        meta: { title: '资源管理', roles: ['leader', 'teacher'] }
      },
      {
        path: 'knowledge',
        name: 'KnowledgeManage',
        component: () => import('@/views/KnowledgeManage.vue'),
        meta: { title: '知识点管理', roles: ['leader', 'teacher'] }
      },
      {
        path: 'papers',
        name: 'PaperManage',
        component: () => import('@/views/PaperManage.vue'),
        meta: { title: '试卷管理', roles: ['leader', 'teacher'] }
      },
      {
        path: 'review',
        name: 'ReviewManage',
        component: () => import('@/views/ReviewManage.vue'),
        meta: { title: '作答审阅', roles: ['leader', 'teacher'] }
      },
      {
        path: 'class-overview',
        name: 'ClassOverview',
        component: () => import('@/views/ClassOverview.vue'),
        meta: { title: '班级学情', roles: ['leader', 'teacher'] }
      },
      {
        path: 'student/:id',
        name: 'StudentDetail',
        component: () => import('@/views/StudentDetail.vue'),
        meta: { title: '学生详情', roles: ['leader', 'teacher'] }
      },
      {
        path: 'ranking',
        name: 'Ranking',
        component: () => import('@/views/Ranking.vue'),
        meta: { title: '学生排名', roles: ['leader', 'teacher'] }
      },
      {
        path: 'settings',
        name: 'Settings',
        component: () => import('@/views/Settings.vue'),
        meta: { title: '系统设置', roles: ['leader', 'teacher'] }
      }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' }
]

const router = createRouter({
  // 使用 hash 模式：静态托管不支持单页应用回退，刷新子页面会 404
  history: createWebHashHistory('/'),
  routes
})

// 全局前置守卫
router.beforeEach((to, from, next) => {
  const userStore = useUserStore()

  // 登录页直接放行
  if (to.path === '/login') {
    next()
    return
  }

  // 未登录跳转登录
  if (!userStore.token) {
    ElMessage.warning('请先登录')
    next({ path: '/login', query: { redirect: to.fullPath } })
    return
  }

  const userRole = userStore.user?.role

  // 学生只能访问学生端
  if (userRole === 'student' && !to.path.startsWith('/student')) {
    next('/student')
    return
  }
  // 组长/教师不能访问学生端
  if (userRole && userRole !== 'student' && to.path.startsWith('/student')) {
    next('/dashboard')
    return
  }

  // 角色权限检查
  if (to.meta.roles && Array.isArray(to.meta.roles)) {
    if (!userRole || !to.meta.roles.includes(userRole)) {
      ElMessage.error('无权访问该页面')
      next('/dashboard')
      return
    }
  }

  next()
})

export default router
