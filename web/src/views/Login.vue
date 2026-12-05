<template>
  <div class="login-page">
    <div class="orb orb-1"></div>
    <div class="orb orb-2"></div>
    <div class="orb orb-3"></div>
    <canvas ref="particleCanvas" class="particle-field" aria-hidden="true"></canvas>

    <div class="login-shell">
      <aside class="brand-panel">
        <div class="brand-top">
          <img src="/logo.png" alt="课内智卷" class="brand-logo" />
          <div>
            <h1 class="brand-title">课内智卷</h1>
            <p class="brand-sub">智能评测系统</p>
          </div>
        </div>

        <div class="brand-copy">
          <h2>让每一次练习<br />都更接近掌握</h2>
          <p>AI 批阅、学情洞察、定向补练，构建从摸底到终结的完整学习闭环。</p>
        </div>

        <ul class="brand-points">
          <li><span class="dot"></span>AI 自动批阅与逐题解析</li>
          <li><span class="dot"></span>薄弱知识点定向补练</li>
          <li><span class="dot"></span>班级学情与成绩排名同步</li>
        </ul>

        <div class="brand-foot">KE NEI ZHI JUAN · INTELLIGENT ASSESSMENT</div>
      </aside>

      <section class="login-card">
        <div class="card-head">
          <h2>欢迎登录</h2>
          <p>请选择身份并输入账号密码</p>
        </div>

        <el-tabs v-model="activeRole" stretch class="login-tabs">
          <el-tab-pane label="学生" name="student" />
          <el-tab-pane label="教师 / 课程组长" name="staff" />
        </el-tabs>

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          class="login-form"
          @keyup.enter="handleLogin"
        >
          <el-form-item label="账号" prop="account">
            <el-input
              v-model="form.account"
              placeholder="请输入账号"
              size="large"
              :prefix-icon="User"
            />
          </el-form-item>
          <el-form-item label="密码" prop="password">
            <el-input
              v-model="form.password"
              type="password"
              placeholder="请输入密码"
              size="large"
              show-password
              :prefix-icon="Lock"
            />
          </el-form-item>

          <el-button
            type="primary"
            size="large"
            class="login-btn"
            :loading="loading"
            @click="handleLogin"
          >
            登 录
          </el-button>

          <div class="login-hint">
            教师与课程组长使用同一入口，系统将自动识别身份
          </div>

          <div class="login-footer">
            <!-- 安全验证：滑块行为验证 -->
            <div class="slider-verify" :class="{ verified: sliderVerified, locked: !canVerify }">
              <div class="sv-track" ref="sliderTrackRef">
                <div class="sv-fill" :style="{ width: sliderX + 'px' }"></div>
                <div
                  class="sv-handle"
                  :class="{ active: sliderDragging }"
                  :style="{ left: sliderX + 'px' }"
                  @pointerdown="onSliderDown"
                >
                  <el-icon v-if="!sliderVerified"><ArrowRight /></el-icon>
                  <el-icon v-else><Check /></el-icon>
                </div>
                <span class="sv-text">
                  <template v-if="sliderVerified">验证通过</template>
                  <template v-else-if="!canVerify">请先输入账号和密码，再拖动滑块</template>
                  <template v-else>按住滑块，拖动到最右侧完成验证</template>
                </span>
              </div>
              <el-link
                v-if="sliderVerified"
                type="primary"
                :underline="false"
                class="sv-reset"
                @click="resetSlider"
              >重新验证</el-link>
            </div>

          </div>
        </el-form>
      </section>
    </div>

  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { User, Lock, ArrowRight, Check } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

// staff = 教师/课程组长统一入口，后端按账号真实角色返回
const activeRole = ref('staff')
const loading = ref(false)
const formRef = ref(null)

const form = reactive({ account: '', password: '' })
const rules = {
  account: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

// 滑块验证前置条件：账号、密码均已填写
const canVerify = computed(() => !!(form.account && form.password))

/* ===== 滑块行为验证 ===== */
const sliderVerified = ref(false)
const sliderX = ref(0)
const sliderDragging = ref(false)
const sliderTrackRef = ref(null)
let sliderMax = 0
let pointerStartX = 0
let sliderStartX = 0

function onSliderDown(e) {
  if (sliderVerified.value) return
  if (!canVerify.value) {
    ElMessage.warning('请先输入账号和密码')
    return
  }
  const track = sliderTrackRef.value
  if (!track) return
  const handle = track.querySelector('.sv-handle')
  sliderMax = Math.max(0, track.clientWidth - (handle?.offsetWidth || 40))
  pointerStartX = e.clientX
  sliderStartX = sliderX.value
  sliderDragging.value = true
  e.target.setPointerCapture?.(e.pointerId)
}
function onSliderMove(e) {
  if (!sliderDragging.value) return
  const dx = e.clientX - pointerStartX
  let x = sliderStartX + dx
  if (x < 0) x = 0
  if (x > sliderMax) x = sliderMax
  sliderX.value = x
}
function onSliderUp() {
  if (!sliderDragging.value) return
  sliderDragging.value = false
  if (sliderMax > 0 && sliderX.value >= sliderMax - 2) {
    sliderX.value = sliderMax
    sliderVerified.value = true
  } else {
    sliderX.value = 0
  }
}
function resetSlider() {
  sliderVerified.value = false
  sliderX.value = 0
}

// 账号或密码被清空时，已通过的验证自动失效，需重新验证
watch(canVerify, (ok) => {
  if (!ok && sliderVerified.value) resetSlider()
})

async function handleLogin() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  if (!sliderVerified.value) {
    ElMessage.warning('请先拖动滑块完成安全验证')
    return
  }
  loading.value = true
  try {
    await userStore.login(form.account, form.password, activeRole.value)
    ElMessage.success('登录成功')
    const role = userStore.user?.role
    // 学生 → 学生端；教师/课程组长 → 管理后台
    const fallback = role === 'student' ? '/student' : '/dashboard'
    let redirect = route.query.redirect || fallback
    if (role === 'student' && !String(redirect).startsWith('/student')) {
      redirect = '/student'
    }
    if (role !== 'student' && String(redirect).startsWith('/student')) {
      redirect = '/dashboard'
    }
    router.replace(redirect)
  } finally {
    loading.value = false
  }
}

/* ===== 背景粒子：星云连线 + 鼠标引力场 ===== */
const particleCanvas = ref(null)
let particleCtx = null
let particleFrame = 0
let particles = []
let lastFrameTime = 0
let startTime = 0
let running = false
const pointer = { x: -9999, y: -9999, tx: -9999, ty: -9999, active: false }
const pointerTrail = []
const viewport = { w: 0, h: 0, dpr: 1 }
const prefersReduced = typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

function createParticle() {
  const depth = Math.random()
  return {
    x: Math.random() * viewport.w,
    y: Math.random() * viewport.h,
    vx: (Math.random() - 0.5) * (0.06 + depth * 0.16),
    vy: (Math.random() - 0.5) * (0.06 + depth * 0.16),
    r: 0.9 + depth * 2.0,
    alpha: 0.26 + depth * 0.5,
    depth,
    phase: Math.random() * Math.PI * 2,
    cyan: Math.random() < 0.24,
    glow: 0
  }
}

function resizeParticles() {
  const canvas = particleCanvas.value
  if (!canvas || !particleCtx) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  viewport.w = canvas.clientWidth || window.innerWidth
  viewport.h = canvas.clientHeight || window.innerHeight
  viewport.dpr = dpr
  canvas.width = Math.round(viewport.w * dpr)
  canvas.height = Math.round(viewport.h * dpr)
  particleCtx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const target = Math.max(90, Math.min(220, Math.round((viewport.w * viewport.h) / 8500)))
  while (particles.length < target) particles.push(createParticle())
  if (particles.length > target) particles.length = target

  particles.forEach(p => {
    if (p.x > viewport.w) p.x = Math.random() * viewport.w
    if (p.y > viewport.h) p.y = Math.random() * viewport.h
  })
}

function drawParticles(time, staticMode = false) {
  const ctx = particleCtx
  if (!ctx) return

  const dt = lastFrameTime ? Math.min(42, time - lastFrameTime) : 16
  lastFrameTime = time
  const speed = prefersReduced ? 0 : Math.min(1.8, dt / 16)
  if (!startTime) startTime = time
  const appear = Math.min(1, (time - startTime) / 1400)

  // 指针位置平滑跟随，运动更柔和
  if (pointer.active) {
    pointer.x += (pointer.tx - pointer.x) * 0.16
    pointer.y += (pointer.ty - pointer.y) * 0.16
    pointerTrail.push({ x: pointer.x, y: pointer.y })
    if (pointerTrail.length > 18) pointerTrail.shift()
  } else if (pointerTrail.length) {
    pointerTrail.length = 0
  }

  ctx.clearRect(0, 0, viewport.w, viewport.h)
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = appear

  // 0. 鼠标拖尾光点
  if (pointer.active && pointerTrail.length) {
    for (let i = 0; i < pointerTrail.length; i++) {
      const t = (i + 1) / pointerTrail.length
      const pt = pointerTrail[i]
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, 1 + t * 3.6, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(150, 208, 255, ${t * 0.12})`
      ctx.fill()
    }
  }

  const mouseRadius = 220
  const connectDist = 124
  const connectDist2 = connectDist * connectDist

  // 1. 运动与鼠标力场
  for (const p of particles) {
    const flowX = Math.sin(p.y * 0.0022 + time * 0.00035 + p.phase) * 0.055
    const flowY = Math.cos(p.x * 0.002 + time * 0.0003 + p.phase) * 0.055
    p.x += (p.vx + flowX) * speed
    p.y += (p.vy + flowY) * speed

    if (p.x < -20) p.x = viewport.w + 20
    if (p.x > viewport.w + 20) p.x = -20
    if (p.y < -20) p.y = viewport.h + 20
    if (p.y > viewport.h + 20) p.y = -20

    let glow = 0
    if (pointer.active) {
      const dx = pointer.x - p.x
      const dy = pointer.y - p.y
      const dist = Math.hypot(dx, dy) || 1
      if (dist < mouseRadius) {
        const force = 1 - dist / mouseRadius
        glow = force * force
        // 轻微吸引 + 切向绕行，形成星云旋涡
        const pull = glow * 0.5 * speed
        const swirl = glow * 0.55 * speed
        p.x += (dx / dist) * pull + (-dy / dist) * swirl
        p.y += (dy / dist) * pull + (dx / dist) * swirl
      }
    }
    p.glow += (glow - p.glow) * 0.12
  }

  // 2. 粒子间连线（星座网）
  for (let i = 0; i < particles.length; i++) {
    const a = particles[i]
    for (let j = i + 1; j < particles.length; j++) {
      const b = particles[j]
      const dx = a.x - b.x
      if (dx > connectDist || dx < -connectDist) continue
      const dy = a.y - b.y
      if (dy > connectDist || dy < -connectDist) continue
      const d2 = dx * dx + dy * dy
      if (d2 > connectDist2) continue

      const strength = 1 - Math.sqrt(d2) / connectDist
      const alpha = strength * 0.24 * (0.5 + (a.depth + b.depth) * 0.45)
      ctx.strokeStyle = `rgba(130, 185, 255, ${alpha})`
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }
  }

  // 3. 鼠标附近的牵引丝线
  if (pointer.active) {
    for (const p of particles) {
      if (p.glow < 0.04) continue
      const dx = p.x - pointer.x
      const dy = p.y - pointer.y
      const dist = Math.hypot(dx, dy) || 1
      if (dist > mouseRadius) continue
      const alpha = (1 - dist / mouseRadius) * 0.4 * p.glow
      ctx.strokeStyle = `rgba(150, 210, 255, ${alpha})`
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.moveTo(pointer.x, pointer.y)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
    }
  }

  // 4. 粒子本体（远近层次 + 呼吸闪烁）
  for (const p of particles) {
    const twinkle = 0.75 + Math.sin(time * 0.0012 + p.phase) * 0.25
    const r = p.r + p.glow * 2.6
    const alpha = Math.min(1, p.alpha * twinkle + p.glow * 0.6)

    if (p.depth > 0.56) {
      ctx.beginPath()
      ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2)
      ctx.fillStyle = p.cyan
        ? `rgba(94, 234, 212, ${alpha * 0.07})`
        : `rgba(125, 185, 255, ${alpha * 0.08})`
      ctx.fill()
    }

    if (p.glow > 0.03) {
      ctx.shadowBlur = 8 + p.glow * 18
      ctx.shadowColor = p.cyan ? 'rgba(94, 234, 212, 0.8)' : 'rgba(125, 185, 255, 0.85)'
    }
    ctx.beginPath()
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
    ctx.fillStyle = p.cyan
      ? `rgba(180, 250, 245, ${alpha})`
      : `rgba(205, 228, 255, ${alpha})`
    ctx.fill()
    ctx.shadowBlur = 0
  }

  // 5. 鼠标光晕与呼吸圆环
  if (pointer.active) {
    const aura = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 150)
    aura.addColorStop(0, 'rgba(125, 200, 255, 0.14)')
    aura.addColorStop(0.45, 'rgba(88, 160, 255, 0.06)')
    aura.addColorStop(1, 'rgba(88, 160, 255, 0)')
    ctx.fillStyle = aura
    ctx.beginPath()
    ctx.arc(pointer.x, pointer.y, 150, 0, Math.PI * 2)
    ctx.fill()

    ctx.strokeStyle = 'rgba(147, 197, 253, 0.22)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(pointer.x, pointer.y, 34 + Math.sin(time * 0.002) * 3, 0, Math.PI * 2)
    ctx.stroke()
  }

  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  if (!staticMode && !prefersReduced) {
    particleFrame = requestAnimationFrame(drawParticles)
  }
}

function startParticles() {
  if (running || prefersReduced) return
  running = true
  lastFrameTime = 0
  particleFrame = requestAnimationFrame(drawParticles)
}

function stopParticles() {
  running = false
  cancelAnimationFrame(particleFrame)
}

function handlePointerMove(e) {
  const canvas = particleCanvas.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  pointer.tx = e.clientX - rect.left
  pointer.ty = e.clientY - rect.top
  if (!pointer.active) {
    pointer.x = pointer.tx
    pointer.y = pointer.ty
  }
  pointer.active = true
}

function handlePointerLeave() {
  pointer.active = false
  pointer.x = -9999
  pointer.y = -9999
}

function handleVisibilityChange() {
  if (document.hidden) stopParticles()
  else startParticles()
}

onMounted(() => {
  // 滑块验证：全局 pointermove/pointerup（拖动时指针可能移出滑块）
  window.addEventListener('pointermove', onSliderMove)
  window.addEventListener('pointerup', onSliderUp)
  window.addEventListener('pointercancel', onSliderUp)

  const canvas = particleCanvas.value
  if (!canvas) return
  particleCtx = canvas.getContext('2d')
  if (!particleCtx) return

  resizeParticles()
  if (prefersReduced) {
    drawParticles(performance.now(), true)
  } else {
    startParticles()
  }

  window.addEventListener('resize', resizeParticles)
  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerleave', handlePointerLeave)
  window.addEventListener('blur', handlePointerLeave)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onBeforeUnmount(() => {
  stopParticles()
  window.removeEventListener('resize', resizeParticles)
  window.removeEventListener('pointermove', handlePointerMove)
  window.removeEventListener('pointerleave', handlePointerLeave)
  window.removeEventListener('blur', handlePointerLeave)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('pointermove', onSliderMove)
  window.removeEventListener('pointerup', onSliderUp)
  window.removeEventListener('pointercancel', onSliderUp)
})
</script>

<style scoped>
.login-page {
  position: relative;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px;
  overflow: hidden;
  isolation: isolate;
  background: radial-gradient(circle at 20% 20%, #123f7a 0%, #0b2545 45%, #071a33 100%);
}

/* 科技网格 */
.login-page::before {
  content: '';
  position: absolute;
  inset: -8%;
  z-index: 0;
  pointer-events: none;
  background-image:
    linear-gradient(rgba(130, 180, 255, 0.075) 1px, transparent 1px),
    linear-gradient(90deg, rgba(130, 180, 255, 0.075) 1px, transparent 1px);
  background-size: 52px 52px;
  mask-image: radial-gradient(circle at 50% 45%, #000 0%, rgba(0, 0, 0, 0.55) 48%, transparent 80%);
  animation: gridDrift 36s linear infinite;
}

/* 极光流动 */
.login-page::after {
  content: '';
  position: absolute;
  inset: -18%;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(38% 42% at 26% 30%, rgba(56, 189, 248, 0.22), transparent 70%),
    radial-gradient(36% 42% at 74% 70%, rgba(37, 99, 235, 0.24), transparent 72%),
    radial-gradient(30% 34% at 62% 22%, rgba(129, 140, 248, 0.16), transparent 70%);
  filter: blur(56px);
  animation: auroraShift 22s ease-in-out infinite alternate;
}

@keyframes gridDrift {
  to { background-position: 52px 52px, 52px 52px; }
}

@keyframes auroraShift {
  0% { transform: translate3d(-2%, -1%, 0) scale(1); }
  100% { transform: translate3d(2%, 2%, 0) scale(1.08); }
}

.orb {
  position: absolute;
  z-index: 0;
  border-radius: 50%;
  filter: blur(10px);
  opacity: 0.65;
  pointer-events: none;
  animation: orbFloat 18s ease-in-out infinite alternate;
  will-change: transform;
}

@keyframes orbFloat {
  from { transform: translate3d(0, 0, 0) scale(1); }
  to { transform: translate3d(26px, -20px, 0) scale(1.06); }
}

.particle-field {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 1;
  pointer-events: none;
}

.orb-1 {
  width: 520px;
  height: 520px;
  top: -160px;
  left: -120px;
  background: radial-gradient(circle, rgba(79, 157, 248, 0.55), transparent 65%);
}

.orb-2 {
  width: 420px;
  height: 420px;
  bottom: -140px;
  right: -80px;
  background: radial-gradient(circle, rgba(110, 160, 235, 0.28), transparent 65%);
  animation-duration: 24s;
  animation-delay: -6s;
}

.orb-3 {
  width: 300px;
  height: 300px;
  top: 40%;
  right: 18%;
  background: radial-gradient(circle, rgba(124, 188, 255, 0.28), transparent 65%);
  animation-duration: 20s;
  animation-delay: -12s;
}

.login-shell {
  position: relative;
  z-index: 2;
  width: min(980px, 100%);
  display: grid;
  grid-template-columns: 1.05fr 1fr;
  border-radius: 28px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow:
    0 30px 80px rgba(3, 18, 40, 0.55),
    0 0 0 1px rgba(255, 255, 255, 0.45) inset,
    0 0 70px rgba(56, 189, 248, 0.22);
  animation: shellIn 0.7s cubic-bezier(0.22, 1, 0.36, 1);
}

/* 卡片渐变发光描边（绘制在背景之上、内容之下，不被 overflow 裁剪） */
.login-shell::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 28px;
  padding: 1.2px;
  background: linear-gradient(135deg, rgba(125, 211, 252, 0.85), rgba(37, 99, 235, 0.12) 45%, rgba(167, 139, 250, 0.6));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

@keyframes shellIn {
  from { opacity: 0; transform: translateY(18px) scale(0.98); }
  to { opacity: 1; transform: none; }
}

/* 左侧品牌区 */
.brand-panel {
  position: relative;
  padding: 40px 38px;
  display: flex;
  flex-direction: column;
  color: #fff;
  overflow: hidden;
  background:
    radial-gradient(circle at 85% 18%, rgba(255, 255, 255, 0.18), transparent 42%),
    linear-gradient(150deg, #2b78e4 0%, #1b5fc4 52%, #123f7a 100%);
}

/* 科技网格底纹 */
.brand-panel::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.06) 1px, transparent 1px);
  background-size: 30px 30px;
  -webkit-mask-image: radial-gradient(circle at 50% 40%, #000 0%, rgba(0, 0, 0, 0.4) 60%, transparent 95%);
  mask-image: radial-gradient(circle at 50% 40%, #000 0%, rgba(0, 0, 0, 0.4) 60%, transparent 95%);
  pointer-events: none;
}

/* 扫描线 */
.brand-panel::after {
  content: '';
  position: absolute;
  left: -10%;
  right: -10%;
  top: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, rgba(125, 211, 252, 0.9), transparent);
  box-shadow: 0 0 14px rgba(125, 211, 252, 0.85);
  animation: scanLine 4.5s linear infinite;
  pointer-events: none;
}

@keyframes scanLine {
  0% { top: 0; opacity: 0; }
  12% { opacity: 1; }
  88% { opacity: 1; }
  100% { top: 100%; opacity: 0; }
}

/* 品牌内容浮于装饰层之上 */
.brand-panel > * {
  position: relative;
  z-index: 1;
}

.brand-top {
  display: flex;
  align-items: center;
  gap: 14px;
}

.brand-logo {
  width: 52px;
  height: 52px;
  border-radius: 14px;
  object-fit: cover;
  background: #fff;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.25), 0 0 22px rgba(125, 211, 252, 0.55);
}

.brand-title {
  margin: 0;
  font-size: 23px;
  letter-spacing: 4px;
  text-shadow: 0 0 18px rgba(125, 211, 252, 0.5);
}

.brand-sub {
  margin: 4px 0 0;
  font-size: 12px;
  letter-spacing: 1px;
  color: rgba(255, 255, 255, 0.72);
}

.brand-copy {
  margin-top: 46px;
}

.brand-copy h2 {
  margin: 0;
  font-size: 29px;
  line-height: 1.45;
  letter-spacing: 1px;
}

.brand-copy p {
  margin: 16px 0 0;
  font-size: 13px;
  line-height: 1.9;
  color: rgba(255, 255, 255, 0.78);
}

.brand-points {
  margin: 28px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
}

.brand-points li {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-points .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #9cc7ff;
  box-shadow: 0 0 0 4px rgba(156, 199, 255, 0.16);
}

.brand-foot {
  margin-top: auto;
  padding-top: 34px;
  font-size: 10px;
  letter-spacing: 2px;
  color: rgba(255, 255, 255, 0.42);
}

/* 右侧登录卡 */
.login-card {
  padding: 44px 42px 34px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.card-head h2 {
  margin: 0;
  font-size: 26px;
  letter-spacing: 2px;
  background: linear-gradient(120deg, #1e3a8a, #2563eb 55%, #0ea5e9);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 2px 8px rgba(37, 99, 235, 0.28));
}

.card-head p {
  margin: 8px 0 0;
  font-size: 13px;
  color: #8aa0b6;
}

.login-tabs {
  margin: 22px 0 10px;
}

.login-tabs :deep(.el-tabs__item) {
  font-size: 14px;
  font-weight: 500;
  transition: color 0.2s;
}

.login-tabs :deep(.el-tabs__item.is-active) {
  color: #2563eb;
  font-weight: 600;
}

.login-tabs :deep(.el-tabs__nav-wrap::after) {
  height: 1px;
  background: #eef3f9;
}

.login-tabs :deep(.el-tabs__active-bar) {
  height: 3px;
  border-radius: 3px;
  background: linear-gradient(90deg, #2563eb, #0ea5e9);
  box-shadow: 0 0 8px rgba(37, 99, 235, 0.55);
}

.login-form {
  margin-top: 6px;
}

.login-form :deep(.el-form-item) {
  margin-bottom: 18px;
}

.login-form :deep(.el-form-item__label) {
  font-size: 13px;
  color: #5c7289;
}

/* 输入框：聚焦发光 */
.login-form :deep(.el-input__wrapper) {
  border-radius: 10px;
  box-shadow: 0 0 0 1px #d7e3f2 inset;
  transition: box-shadow 0.25s, transform 0.25s;
}

.login-form :deep(.el-input__wrapper:hover) {
  box-shadow: 0 0 0 1px #9bbde8 inset;
}

.login-form :deep(.el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.55) inset, 0 0 16px rgba(37, 99, 235, 0.22);
}

.login-btn.el-button {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 48px;
  margin-top: 8px;
  font-size: 16px;
  letter-spacing: 8px;
  border-radius: 12px;
  border: none;
  color: #fff;
  background: linear-gradient(120deg, #2563eb, #1d4ed8 50%, #0ea5e9);
  background-size: 200% 100%;
  box-shadow: 0 10px 26px rgba(37, 99, 235, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.2) inset;
  transition: transform 0.2s, box-shadow 0.2s, background-position 0.5s;
}

.login-btn.el-button:hover {
  background-position: 100% 0;
  transform: translateY(-2px);
  box-shadow: 0 14px 34px rgba(37, 99, 235, 0.52), 0 0 0 1px rgba(255, 255, 255, 0.28) inset;
}

.login-btn.el-button:active {
  transform: translateY(0);
}

/* 流光扫过 */
.login-btn::after {
  content: '';
  position: absolute;
  top: 0;
  left: -60%;
  width: 40%;
  height: 100%;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.4), transparent);
  transform: skewX(-20deg);
  animation: btnShine 3.4s ease-in-out infinite;
  pointer-events: none;
}

@keyframes btnShine {
  0%, 55% { left: -60%; }
  100% { left: 130%; }
}

.login-hint {
  margin-top: 14px;
  text-align: center;
  font-size: 12px;
  color: #9bafc2;
}

.login-footer {
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  font-size: 13px;
}

/* ===== 滑块行为验证 ===== */
.slider-verify {
  width: 100%;
}

.sv-track {
  position: relative;
  width: 100%;
  height: 40px;
  background: #eef3f9;
  border: 1px solid #d7e3f2;
  border-radius: 8px;
  overflow: hidden;
  user-select: none;
}

.sv-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  background: linear-gradient(90deg, #bfdbfe, #93c5fd);
  transition: width 0.05s linear;
  pointer-events: none;
}

.sv-handle {
  position: absolute;
  top: 0;
  left: 0;
  width: 40px;
  height: 100%;
  background: #fff;
  border: 1px solid #c7d7ea;
  border-radius: 7px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: grab;
  color: #2563eb;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
  z-index: 2;
  touch-action: none;
}

.sv-handle.active {
  cursor: grabbing;
}

.slider-verify.verified .sv-track {
  border-color: #86efac;
  box-shadow: 0 0 0 1px rgba(34, 197, 94, 0.4), 0 0 16px rgba(34, 197, 94, 0.22);
}

.slider-verify.verified .sv-fill {
  background: linear-gradient(90deg, #86efac, #4ade80);
}

.slider-verify.verified .sv-handle {
  background: #22c55e;
  border-color: #22c55e;
  color: #fff;
  cursor: default;
}

.sv-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: #6b7f94;
  pointer-events: none;
  z-index: 1;
}

.slider-verify.verified .sv-text {
  color: #15803d;
  font-weight: 600;
}

.sv-reset {
  font-size: 12px;
}

/* 未填写账号/密码：滑块锁定态 */
.slider-verify.locked .sv-track {
  background: #f2f6fb;
  border-color: #e1e9f3;
}

.slider-verify.locked .sv-handle {
  background: #eef3f9;
  border-color: #dde7f3;
  color: #aab8c8;
  cursor: not-allowed;
  box-shadow: none;
}

.slider-verify.locked .sv-fill {
  background: #d8e3f1;
}

.slider-verify.locked .sv-text {
  color: #9aabc0;
}

@media (max-width: 860px) {
  .login-shell {
    grid-template-columns: 1fr;
    max-width: 440px;
  }

  .brand-panel {
    display: none;
  }

  .login-card {
    padding: 34px 28px 26px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .login-page::before,
  .login-page::after,
  .orb,
  .login-shell,
  .login-btn::after,
  .brand-panel::after {
    animation: none;
  }
}
</style>
