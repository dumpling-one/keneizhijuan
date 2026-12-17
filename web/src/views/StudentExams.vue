﻿<template>
  <div class="student-exams">
    <div class="page-head">
      <div>
        <h2>练习与考试</h2>
        <p v-if="course">{{ course.course_name }} · {{ course.teacher_name || '未设置教师' }}</p>
        <p v-else>还没有选择课程</p>
      </div>
      <el-button :icon="Refresh" :loading="loading" @click="handleRefresh">刷新</el-button>
    </div>

    <el-empty v-if="!course" description="请先加入或选择一门课程">
      <el-button type="primary" @click="$router.push('/student/courses')">去我的课程</el-button>
      <el-button style="margin-left: 8px" @click="handleRefresh">刷新课程</el-button>
    </el-empty>

    <template v-else>
      <div class="goal-panel" :class="{ achieved: unlocked }">
        <div class="goal-ring">
          <svg viewBox="0 0 120 120" class="ring-svg">
            <defs>
              <linearGradient id="goalGradDoing" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#8fc0f9" />
                <stop offset="100%" stop-color="#3f8ef0" />
              </linearGradient>
              <linearGradient id="goalGradDone" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#7fdca0" />
                <stop offset="100%" stop-color="#2fa860" />
              </linearGradient>
            </defs>
            <circle class="ring-track" cx="60" cy="60" r="52" />
            <circle
              class="ring-value"
              cx="60" cy="60" r="52"
              :stroke="unlocked ? 'url(#goalGradDone)' : 'url(#goalGradDoing)'"
              :stroke-dasharray="ringCircumference"
              :stroke-dashoffset="ringOffset"
            />
          </svg>
          <div class="ring-center">
            <div class="ring-num">{{ bestRate }}<span>%</span></div>
            <div class="ring-label">最高得分率</div>
          </div>
        </div>

        <div class="goal-main">
          <div class="goal-title">
            <el-icon><Trophy /></el-icon>
            终结考试达标进度
            <span class="goal-status" :class="unlocked ? 'on' : 'off'">
              {{ unlocked ? '已达标 · 已解锁' : '待达标' }}
            </span>
          </div>
          <div class="goal-desc">{{ goalDesc }}</div>
          <div class="goal-bar">
            <div class="goal-bar-fill" :style="{ width: barPercent + '%' }"></div>
            <div class="goal-bar-line"></div>
          </div>
          <div class="goal-meta">
            <span class="goal-chip">达标线 <b>60</b> 分</span>
            <span class="goal-chip" :class="{ warm: streakDays > 0 }">
              <el-icon><Sunny /></el-icon>
              连续达标 <b>{{ streakDays }}</b> 天
            </span>
            <span class="goal-chip">已达标次数 <b>{{ passCount }}</b> 次</span>
          </div>
        </div>

        <div v-if="nextAction" class="goal-action">
          <div class="goal-action-title">{{ nextAction.title }}</div>
          <div class="goal-action-desc">{{ nextAction.desc }}</div>
          <el-button :type="unlocked ? 'success' : 'primary'" @click="runNextAction">
            {{ nextAction.btn }}
          </el-button>
        </div>
      </div>

      <section class="paper-section daily-section">
        <div class="section-title">
          <el-icon><MagicStick /></el-icon>考前练习
          <el-tag size="small" type="success" effect="plain">不计入考试成绩</el-tag>
          <el-button
            type="primary"
            size="small"
            :loading="generatingDaily"
            style="margin-left: auto"
            @click="handleGenerateDaily"
          >AI 生成考前练习</el-button>
        </div>
        <div class="section-desc">
          严格依据本课程已上传的 PPT、讲义等资料出题；未上传资料时依据课程简介出题。练习不影响成绩排名和终结考试解锁，表现优秀可获得徽章。
        </div>
        <el-empty v-if="!dailyPapers.length" description="还没有考前练习，点击右上角生成一套" :image-size="80" />
        <el-row v-else :gutter="16">
          <el-col :xs="24" :sm="12" :md="8" v-for="p in dailyPapers" :key="p.id">
            <el-card shadow="hover" class="paper-card daily-card">
              <div class="paper-title">{{ p.title }}</div>
              <div class="paper-meta">{{ p.question_count || 0 }} 题 · {{ formatDateTime(p.create_time) }}</div>
              <el-button type="success" size="small" @click="openPaper(p)">开始练习</el-button>
            </el-card>
          </el-col>
        </el-row>
      </section>

      <section class="paper-section">
        <div class="section-title">
          <el-icon><EditPen /></el-icon>摸底模拟卷
        </div>
        <el-empty v-if="!preTestPapers.length" description="暂无已发布的摸底模拟卷" :image-size="80" />
        <el-row v-else :gutter="16">
          <el-col :xs="24" :sm="12" :md="8" v-for="p in preTestPapers" :key="p.id">
            <el-card shadow="hover" class="paper-card">
              <div class="paper-title">{{ p.title }}</div>
              <div class="paper-meta">{{ p.question_count || 0 }} 题 · {{ formatDateTime(p.create_time) }}</div>
              <template v-if="isAnswered(p)">
                <el-tag size="small" type="success" effect="plain">已作答 · {{ paperRecord(p).score }} 分</el-tag>
                <el-button size="small" style="margin-left: 8px" @click="openTrace(p)">查看做题痕迹</el-button>
              </template>
              <el-button v-else type="primary" size="small" @click="openPaper(p)">开始摸底</el-button>
            </el-card>
          </el-col>
        </el-row>
      </section>

      <section class="paper-section">
        <div class="section-title">
          <el-icon><Notebook /></el-icon>AI 定向补练卷
          <span class="section-tip">摸底或补练得分率低于 60% 会自动生成新的补练卷</span>
        </div>
        <el-empty v-if="!practicePapers.length" description="暂无练习卷" :image-size="80" />
        <el-row v-else :gutter="16">
          <el-col :xs="24" :sm="12" :md="8" v-for="p in practicePapers" :key="p.id">
            <el-card shadow="hover" class="paper-card">
              <div class="paper-title">{{ p.title }}</div>
              <div class="paper-meta">{{ p.question_count || 0 }} 题 · {{ formatDateTime(p.create_time) }}</div>
              <el-button type="primary" size="small" @click="openPaper(p)">开始答题</el-button>
            </el-card>
          </el-col>
        </el-row>
      </section>

      <section v-if="unlocked" class="paper-section">
        <div class="section-title">
          <el-icon><DocumentChecked /></el-icon>终结考试
          <el-tag size="small" :type="unlocked ? 'success' : 'info'" style="margin-left: 8px">
            {{ unlocked ? '已解锁' : '未解锁' }}
          </el-tag>
        </div>
        <el-empty v-if="!finalPapers.length" description="暂无终结考试" :image-size="80" />
        <el-row v-else :gutter="16">
          <el-col :xs="24" :sm="12" :md="8" v-for="p in finalPapers" :key="p.id">
            <el-card shadow="hover" class="paper-card">
              <div class="paper-title">{{ p.title }}</div>
              <div class="paper-meta">{{ p.question_count || 0 }} 题 · {{ formatDateTime(p.create_time) }}</div>
              <template v-if="isAnswered(p)">
                <el-tag size="small" type="success" effect="plain">已作答 · {{ paperRecord(p).score }} 分</el-tag>
                <el-button size="small" style="margin-left: 8px" @click="openTrace(p)">查看做题痕迹</el-button>
              </template>
              <el-button v-else type="primary" size="small" :disabled="!unlocked" @click="openPaper(p)">
                {{ unlocked ? '开始考试' : '权限未解锁' }}
              </el-button>
            </el-card>
          </el-col>
        </el-row>
      </section>
    </template>

    <!-- 考场规则与诚信承诺书：仅摸底模拟考 / 终结性考试进入前展示 -->
    <el-dialog
      v-model="commitmentVisible"
      width="680px"
      class="commitment-dialog"
      :close-on-click-modal="false"
      :close-on-press-escape="false"
      append-to-body
      destroy-on-close
    >
      <template #header>
        <div class="commitment-head">
          <div class="commitment-icon"><el-icon><Warning /></el-icon></div>
          <div>
            <div class="commitment-title">考场规则与诚信承诺书</div>
            <div class="commitment-sub">
              {{ pendingPaper?.paper_type === 'final_test' ? '终结性考试' : '摸底模拟考试' }} · 闭卷正式考试
            </div>
          </div>
        </div>
      </template>
      <div class="commitment-body">
        <div class="commitment-paper-tag">
          <el-icon><DocumentChecked /></el-icon>
          <span>试卷：<b>{{ pendingPaper?.title }}</b></span>
        </div>
        <p class="commitment-intro">
          你即将参加本场闭卷正式考试。为维护公平、公正的考试秩序，请在开始作答前认真阅读以下全部规则与承诺事项。点击"我同意，开始作答"即视为你已充分理解并自愿遵守本承诺书全部内容。
        </p>

        <div class="rule-section">
          <div class="rule-section-title"><span class="rule-cn">一</span>考试纪律</div>
          <ul class="rule-list">
            <li>本场考试为<b>闭卷考试</b>，作答期间不得查阅教材、讲义、笔记，不得浏览网络资料或使用任何具有检索、通讯功能的辅助工具。</li>
            <li>请独立完成作答，不得与他人交谈、传递答案，不得以任何形式抄袭、替考或协助他人作弊。</li>
            <li>自觉维护考场秩序，保持安静，不得故意干扰他人作答或破坏考试环境。</li>
            <li>考试全程须在当前设备与页面内完成，不得更换设备、账号或让他人代为操作。</li>
          </ul>
        </div>

        <div class="rule-section">
          <div class="rule-section-title"><span class="rule-cn">二</span>作答规范</div>
          <ul class="rule-list">
            <li>进入考试后系统将<b>锁定当前页面</b>，提交试卷前不得关闭窗口、刷新页面、切换标签页或离开本作答界面。</li>
            <li>作答时间以页面顶部倒计时为准，倒计时结束系统将自动提交试卷，请合理分配答题时间。</li>
            <li>作答过程中可对不确定的题目添加标记，标记仅自己可见，不计入成绩，便于回头检查。</li>
            <li>提交前请仔细核对已答题目与答案，试卷一经提交将无法再次修改或重做（教师打回除外）。</li>
          </ul>
        </div>

        <div class="rule-section">
          <div class="rule-section-title"><span class="rule-cn">三</span>诚信承诺</div>
          <ul class="rule-list">
            <li>本人承诺所填写与提交的全部内容均为本人独立完成，不存在任何抄袭、作弊或弄虚作假行为。</li>
            <li>本人知晓并同意：若违反上述任一规则，学校有权视情节轻重取消本场考试成绩、通报批评，并按相关管理规定给予处理。</li>
            <li>本人理解考试成绩与结果的判定权归授课教师及系统所有，对成绩有异议可在公布后通过正规渠道申请复核。</li>
          </ul>
        </div>

        <el-alert
          class="commitment-warn"
          type="warning"
          :closable="false"
          show-icon
          title="请确认你已独立、诚信地完成考前准备"
          description="本场考试全程受系统行为监测。任何试图绕过页面锁定、切屏查阅资料或交头接耳的行为，都可能被判定为考试违规并影响本次成绩。"
        />

        <el-checkbox v-model="agreed" class="commitment-check">
          我已仔细阅读并充分理解以上全部考场规则与诚信承诺，自愿遵守，并对本人作答行为负责。
        </el-checkbox>
      </div>
      <template #footer>
        <div class="commitment-footer">
          <el-button @click="disagreeCommitment">不同意，暂不进入</el-button>
          <el-button type="primary" size="large" :disabled="!agreed" @click="agreeCommitment">
            我同意，开始作答
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="answerVisible"
      :width="dialogWidth"
      :fullscreen="lockedExam"
      top="3vh"
      class="exam-dialog"
      :close-on-click-modal="!lockedExam"
      :close-on-press-escape="!lockedExam"
      :show-close="!lockedExam"
      destroy-on-close
    >
      <template #header>
        <div class="exam-head">
          <div class="exam-head-main">
            <div class="exam-type-badge">{{ traceMode ? '做题痕迹' : examTypeLabel }}</div>
            <div>
              <div class="exam-title">{{ currentPaper?.title || '答题' }}</div>
              <div class="exam-sub">
                <template v-if="traceMode">该试卷已提交，仅可查看本次做题痕迹</template>
                <template v-else>{{ questions.length }} 道题 · 已作答 {{ answeredCount }} 道</template>
              </div>
            </div>
          </div>
          <div class="exam-head-side">
            <div v-if="isTimeLimited" class="exam-countdown" :class="{ urgent: timeUpSoon }">
              <el-icon><Timer /></el-icon>
              <span>剩余作答时间</span>
              <b>{{ countdownText }}</b>
            </div>
            <div v-if="lockedExam" class="exam-lock-tip">
              <el-icon><Lock /></el-icon>
              正式考试中，提交试卷后方可离开
            </div>
          </div>
        </div>
      </template>

      <div v-loading="loadingPaper" class="exam-body" :class="{ fullscreen: lockedExam }" :style="{ '--efs': fontScale }">
        <!-- 左侧：试题内容 -->
        <div class="exam-main">
          <div v-if="traceMode" class="trace-bar">
            <el-tag :type="Number(traceRecord?.score) >= 60 ? 'success' : 'danger'" effect="dark">
              得分 {{ traceRecord?.score ?? 0 }} 分
            </el-tag>
            <span class="trace-tip">如需重做请等待教师打回</span>
          </div>

          <!-- 单题逐道作答（摸底 / 终结正式考试）：一次只展示一道题 -->
          <template v-if="isSingleView && questions.length">
            <div class="single-view">
              <div class="single-progress">
                <div class="sp-left">
                  <span class="sp-badge">第 {{ currentIndex + 1 }} 题</span>
                  <span class="sp-total">/ 共 {{ questions.length }} 题</span>
                  <el-tag size="small" type="info" effect="plain">{{ typeLabel(currentQuestion.question_type) }}</el-tag>
                </div>
                <div class="sp-stats">
                  <span><i class="dot done"></i>已答 {{ answeredCount }}</span>
                  <span><i class="dot undone"></i>未答 {{ questions.length - answeredCount }}</span>
                  <span v-if="markedCount"><i class="dot marked"></i>标记 {{ markedCount }}</span>
                </div>
              </div>

              <div
                :id="'q-' + currentQuestion.id"
                class="question single-q"
                :class="{ marked: isMarkedQ(currentQuestion) }"
              >
                <div class="q-title">
                  <span class="q-index">{{ currentIndex + 1 }}</span>
                  <span class="q-text">{{ currentQuestion.title }}</span>
                  <span class="q-score">{{ currentQuestion.score }} 分</span>
                  <button
                    class="q-mark-btn"
                    :class="{ active: isMarkedQ(currentQuestion) }"
                    :title="isMarkedQ(currentQuestion) ? '取消标记' : '标记此题（不确定时可标记，便于回头检查）'"
                    @click="toggleMark(currentQuestion)"
                  >
                    <el-icon><Flag /></el-icon>
                  </button>
                </div>

                <el-radio-group
                  v-if="currentQuestion.question_type === 'single'"
                  v-model="answers[currentQuestion.id]"
                  class="option-group"
                >
                  <el-radio v-for="opt in options(currentQuestion)" :key="opt.key" :value="opt.key" class="option-item">
                    <span class="opt-letter">{{ opt.key }}</span>
                    <span class="opt-text">{{ opt.text }}</span>
                  </el-radio>
                </el-radio-group>

                <el-checkbox-group
                  v-else-if="currentQuestion.question_type === 'multi'"
                  v-model="multiAnswers[currentQuestion.id]"
                  class="option-group"
                >
                  <el-checkbox v-for="opt in options(currentQuestion)" :key="opt.key" :value="opt.key" class="option-item">
                    <span class="opt-letter">{{ opt.key }}</span>
                    <span class="opt-text">{{ opt.text }}</span>
                  </el-checkbox>
                </el-checkbox-group>

                <el-input
                  v-else
                  v-model="answers[currentQuestion.id]"
                  type="textarea"
                  :rows="8"
                  placeholder="请输入作答内容"
                  class="code-input"
                />
              </div>

              <div class="single-nav">
                <el-button :disabled="currentIndex === 0" @click="prevQuestion">上一题</el-button>
                <span class="single-nav-mid">
                  第 {{ currentIndex + 1 }} 题 / 共 {{ questions.length }} 题
                  <span v-if="isLastQuestion" class="last-hint">（已是最后一题，可交卷）</span>
                </span>
                <el-button v-if="!isLastQuestion" type="primary" @click="nextQuestion">下一题</el-button>
                <el-button v-else type="danger" size="large" @click="requestSubmit">交卷</el-button>
              </div>
            </div>
          </template>

          <!-- 多题滚动作答（练习卷 / 做题痕迹）-->
          <template v-else>
            <div v-if="!traceMode && questions.length" class="exam-progress">
              <el-progress
                :percentage="answeredPercent"
                :stroke-width="8"
                :show-text="false"
                :color="answeredPercent === 100 ? '#67c23a' : '#3f8ef0'"
              />
              <span>答题进度 {{ answeredCount }} / {{ questions.length }}</span>
              <span v-if="markedCount" class="progress-marked">
                <el-icon><Flag /></el-icon>{{ markedCount }} 题已标记
              </span>
            </div>

            <div v-if="!questions.length" class="empty-tip">该试卷暂无题目</div>
            <div
              v-for="(q, idx) in questions"
              :id="'q-' + q.id"
              :key="q.id"
              class="question"
              :class="{ marked: isMarkedQ(q) }"
            >
              <div class="q-title">
                <span class="q-index">{{ idx + 1 }}</span>
                <el-tag size="small" type="info">{{ typeLabel(q.question_type) }}</el-tag>
                <span class="q-text">{{ q.title }}</span>
                <span class="q-score">{{ q.score }} 分</span>
                <button
                  v-if="!traceMode"
                  class="q-mark-btn"
                  :class="{ active: isMarkedQ(q) }"
                  :title="isMarkedQ(q) ? '取消标记' : '标记此题（不确定时可标记，便于回头检查）'"
                  @click="toggleMark(q)"
                >
                  <el-icon><Flag /></el-icon>
                </button>
              </div>

              <el-radio-group
                v-if="q.question_type === 'single'"
                v-model="answers[q.id]"
                class="option-group"
                :disabled="traceMode"
              >
                <el-radio v-for="opt in options(q)" :key="opt.key" :value="opt.key" class="option-item">
                  <b>{{ opt.key }}</b>. {{ opt.text }}
                </el-radio>
              </el-radio-group>

              <el-checkbox-group
                v-else-if="q.question_type === 'multi'"
                v-model="multiAnswers[q.id]"
                class="option-group"
                :disabled="traceMode"
              >
                <el-checkbox v-for="opt in options(q)" :key="opt.key" :value="opt.key" class="option-item">
                  <b>{{ opt.key }}</b>. {{ opt.text }}
                </el-checkbox>
              </el-checkbox-group>

              <el-input
                v-else-if="q.question_type === 'fill'"
                v-model="answers[q.id]"
                placeholder="请填写空缺内容；有多个空时按顺序用 | 分隔"
                class="code-input"
                :disabled="traceMode"
              />

              <el-input
                v-else
                v-model="answers[q.id]"
                type="textarea"
                :rows="6"
                :placeholder="q.question_type === 'fix' ? '请指出错误并写出修改后的正确代码' : '请输入作答内容'"
                class="code-input"
                :disabled="traceMode"
              />
            </div>
          </template>
        </div>

        <!-- 右侧：题号导航面板（答题卡） -->
        <div v-if="questions.length" class="exam-nav" :class="{ slim: !lockedExam }">
          <div class="nav-head">
            <div class="nav-head-text">
              <div class="nav-title">答题卡</div>
              <div class="nav-sub">点击题号快速跳转</div>
            </div>
            <div v-if="!traceMode" class="nav-font" :title="'调整题目字号（当前 ' + fontScalePercent + '）'">
              <button class="nf-btn" :disabled="fontScale <= 0.8" @click="decFont"><el-icon><ZoomOut /></el-icon></button>
              <span class="nf-val">{{ fontScalePercent }}</span>
              <button class="nf-btn" :disabled="fontScale >= 1.5" @click="incFont"><el-icon><ZoomIn /></el-icon></button>
            </div>
          </div>
          <div class="nav-stats">
            <span class="stat-item"><i class="dot done"></i>已答 {{ answeredCount }}</span>
            <span class="stat-item"><i class="dot undone"></i>未答 {{ questions.length - answeredCount }}</span>
            <span class="stat-item"><i class="dot marked"></i>标记 {{ markedCount }}</span>
          </div>
          <div v-if="!traceMode" class="nav-actions">
            <el-button
              size="small"
              :type="onlyMarked ? 'warning' : 'default'"
              :plain="!onlyMarked"
              :disabled="!markedCount"
              @click="onlyMarked = !onlyMarked"
            >
              {{ onlyMarked ? '显示全部' : '只看标记' }}
            </el-button>
          </div>
          <div class="nav-groups">
            <div v-for="g in filteredGroups" :key="g.type" class="nav-group">
              <div class="nav-group-title">{{ g.cn }}、{{ g.label }}</div>
              <div class="nav-nums">
                <button
                  v-for="item in g.items"
                  :key="item.q.id"
                  class="nav-num"
                  :class="{ done: isAnsweredQ(item.q), marked: isMarkedQ(item.q), active: isCurrentQ(item.q) }"
                  @click="jumpTo(item.q)"
                >{{ item.num }}</button>
              </div>
            </div>
            <div v-if="onlyMarked && !filteredGroups.length" class="nav-empty">
              暂无标记题目，点击题目右上角旗帜可标记不确定的题
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="exam-footer" :class="{ fullscreen: lockedExam }">
          <div class="footer-left">
            <template v-if="lockedExam">
              <el-icon class="ft-lock"><Lock /></el-icon>
              <span class="exam-footer-tip">考试未提交前不可关闭窗口或切换页面，作答已自动保存到本机</span>
            </template>
            <span v-else class="exam-footer-sub">共 {{ questions.length }} 题 · 已作答 {{ answeredCount }} 题</span>
          </div>
          <div class="footer-right">
            <el-button v-if="!lockedExam" @click="answerVisible = false">
              {{ traceMode ? '关闭' : '取消' }}
            </el-button>
            <el-button v-if="!traceMode" type="primary" size="large" :loading="submitting" @click="requestSubmit">
              提交试卷
            </el-button>
          </div>
        </div>
      </template>
    </el-dialog>

    <!-- 交卷确认：列出未作答题目 -->
    <el-dialog
      v-model="submitConfirmVisible"
      title="确认交卷"
      width="500px"
      class="submit-confirm-dialog"
      :close-on-click-modal="false"
      append-to-body
    >
      <div v-if="unansweredList.length" class="unanswered-box">
        <div class="unanswered-title">
          <el-icon color="#e6a23c"><Warning /></el-icon>
          你还有 <b>{{ unansweredList.length }}</b> 道题未作答
        </div>
        <ul class="unanswered-list">
          <li v-for="u in unansweredList" :key="u.num">
            <span class="un-num">第 {{ u.num }} 题</span>
            <span class="un-title">{{ u.title }}</span>
          </li>
        </ul>
        <p class="unanswered-tip">未作答的题目将记为 0 分，确认要提交试卷吗？</p>
      </div>
      <div v-else class="all-answered">
        <el-icon color="#67c23a" :size="18"><CircleCheck /></el-icon>
        所有题目均已作答，确认提交试卷吗？
      </div>
      <template #footer>
        <el-button @click="submitConfirmVisible = false">继续作答</el-button>
        <el-button type="danger" :loading="submitting" @click="confirmSubmit">确认交卷</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="resultVisible" title="AI 批阅结果" width="720px">
      <div v-if="result" class="result-box">
        <div class="result-score" :class="{ pass: result.is_pass }">
          {{ result.total_score }}<span>分</span>
        </div>
        <el-tag :type="result.is_pass ? 'success' : 'danger'" effect="dark" size="large">
          {{ result.is_pass ? '通过' : '未通过' }}
        </el-tag>
        <p class="result-summary">{{ result.summary }}</p>
        <el-alert
          v-if="result.is_pass"
          type="success"
          :closable="false"
          show-icon
          style="margin: 12px 0"
          title="恭喜你，已解锁终结性考试！"
          description="现在可以进入终结考试，检验本课程的学习成果。"
        />
        <el-alert
          v-else
          type="warning"
          :closable="false"
          show-icon
          style="margin: 12px 0"
          title="得分率未达到 60%，暂未解锁终结性考试"
          description="请继续完成 AI 定向补练，得分率达到 60% 后即可解锁。"
        />
        <div v-if="result.points?.length" class="result-points">
          <div class="rp-title">
            评分要点
            <span class="rp-sum">
              命中 {{ result.points.filter(p => p.status === 'hit').length }} / {{ result.points.length }} 条
            </span>
          </div>
          <div v-for="(p, i) in result.points" :key="i" :class="['rp-row', p.status]">
            <span class="rp-dot"></span>
            <div class="rp-main">
              <div class="rp-text">{{ p.point }}</div>
              <div class="rp-meta">
                <span class="rp-status">{{ p.status === 'hit' ? '已命中' : p.status === 'partial' ? '部分命中' : '未命中' }}</span>
                <span v-if="p.status !== 'hit' && p.error_type"> · 错因：{{ p.error_type }}</span>
                <span v-if="p.comment"> · {{ p.comment }}</span>
              </div>
            </div>
            <span class="rp-score">{{ p.got_score }}/{{ p.full_score }}</span>
          </div>
        </div>

        <div v-if="result.weak_points?.length" class="weak-points">
          薄弱知识点：{{ result.weak_points.join('、') }}
        </div>
        <div v-if="result.new_badges?.length" class="new-badges">
          <div class="badge-title">获得新徽章</div>
          <el-tag
            v-for="b in result.new_badges"
            :key="b.code"
            type="warning"
            effect="dark"
            style="margin: 4px 6px 4px 0"
          >{{ b.name }}</el-tag>
          <el-button link type="primary" @click="$router.push('/student/badges')">前往徽章中心</el-button>
        </div>
        <div v-if="result.next_paper" class="next-paper">
          <el-alert
            type="warning"
            :closable="false"
            title="本次得分率未达 60%，已为你生成 AI 定向补练卷"
            :description="result.next_paper.title"
          />
          <el-button type="warning" style="margin-top: 10px" @click="startNextPractice">
            立即开始补练
          </el-button>
        </div>
      </div>
      <template #footer>
        <el-button
          type="warning"
          plain
          @click="openReviewer"
        >进入 AI 考官复盘</el-button>
        <el-button v-if="result?.is_pass" type="success" @click="goFinalAfterResult">前往终结考试</el-button>
        <el-button type="primary" @click="resultVisible = false">知道了</el-button>
      </template>
    </el-dialog>

    <ReviewerChat
      v-model="reviewerVisible"
      :record-id="result?.record_id"
      :paper-title="currentPaper?.title || ''"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import {
  Refresh, Trophy, Notebook, DocumentChecked, EditPen, MagicStick, Lock, Timer, Warning, Flag, CircleCheck, ZoomIn, ZoomOut, Sunny
} from '@element-plus/icons-vue'
import { getPaperList, getPaperDetail, generateDailyPractice } from '@/api/paper'
import { submitAnswer, getAnswerRecords } from '@/api/answer'
import ReviewerChat from '@/components/ReviewerChat.vue'
import { getFinalExamPermission } from '@/api/stats'
import { useUserStore } from '@/stores/user'
import {
  studentCourseId, studentCourses, currentStudentCourse, loadStudentCourses
} from '@/utils/studentCourse'
import { saveDraft, loadDraft, clearDraft, allDrafts } from '@/utils/examDraft'

const userStore = useUserStore()
const route = useRoute()
const router = useRouter()
const course = computed(() => currentStudentCourse())

function paperTypeLabel(type) {
  return {
    daily_practice: '考前练习',
    practice: 'AI 定向补练',
    pre_test: '摸底模拟考',
    final_test: '终结性考试'
  }[type] || '在线答题'
}
const unlocked = ref(false)
const loading = ref(false)
const dailyPapers = ref([])
const preTestPapers = ref([])
const practicePapers = ref([])
const finalPapers = ref([])
const generatingDaily = ref(false)

const answerVisible = ref(false)
const currentPaper = ref(null)
const questions = ref([])
const answers = ref({})
const multiAnswers = ref({})
const loadingPaper = ref(false)
const submitting = ref(false)
const traceMode = ref(false)
const traceRecord = ref(null)
const recordByPaper = ref({})
const recordsAll = ref([])

// 考场规则与诚信承诺书（仅摸底 / 终结闭卷考试进入前展示）
const commitmentVisible = ref(false)
const pendingPaper = ref(null)
const agreed = ref(false)

// 正式闭卷考试类型：进入前需同意承诺书，进入后锁定不可退出
const LOCKED_TYPES = ['pre_test', 'final_test']

// 作答倒计时（教师在发布时设置的作答时长，单位：分钟）
const paperDuration = ref(0)
const remainingSeconds = ref(0)
const examStartAt = ref(0)
let countdownTimer = null

const isTimeLimited = computed(() => !traceMode.value && paperDuration.value > 0)

const countdownText = computed(() => {
  const s = Math.max(0, remainingSeconds.value)
  const mm = String(Math.floor(s / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return `${mm}:${ss}`
})

const timeUpSoon = computed(() => isTimeLimited.value && remainingSeconds.value <= 60)

const resultVisible = ref(false)
const result = ref(null)

// AI 考官复盘
const reviewerVisible = ref(false)
const hasMissedPoint = computed(() =>
  (result.value?.points || []).some(p => p.status !== 'hit')
)
function openReviewer() {
  reviewerVisible.value = true
}

// 正式考试（摸底 / 终结）提交前禁止退出、关闭
const lockedExam = computed(() =>
  answerVisible.value &&
  !traceMode.value &&
  LOCKED_TYPES.includes(currentPaper.value?.paper_type)
)

// 正式考试窗格更大更接近全屏；练习卷稍小但也比常规弹窗更宽敞
const dialogWidth = computed(() => (lockedExam.value ? '95%' : '1080px'))

const examTypeLabel = computed(() => paperTypeLabel(currentPaper.value?.paper_type))

const answeredCount = computed(() =>
  questions.value.filter(q => {
    if (q.question_type === 'multi') return (multiAnswers.value[q.id] || []).length > 0
    return String(answers.value[q.id] ?? '').trim() !== ''
  }).length
)

const answeredPercent = computed(() =>
  questions.value.length ? Math.round(answeredCount.value / questions.value.length * 100) : 0
)

// ===== 题目标记（仅自己可见，按试卷存入 localStorage，刷新不丢失）=====
const marked = ref(new Set())
const onlyMarked = ref(false)
const CN_NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

// ===== 单题逐道作答（仅摸底 / 终结正式考试）：一次只展示一道题 =====
const currentIndex = ref(0)
const isSingleView = computed(() => lockedExam.value)
const currentQuestion = computed(() => questions.value[currentIndex.value] || null)
const submitConfirmVisible = ref(false)
const isLastQuestion = computed(() => questions.value.length > 0 && currentIndex.value === questions.value.length - 1)

// ===== 字号调节：学生可放大/缩小题干与选项，偏好存本机 =====
const FONT_SCALE_KEY = 'exam_font_scale'
const fontScale = ref(Number(localStorage.getItem(FONT_SCALE_KEY)) || 1)
const fontScalePercent = computed(() => Math.round(fontScale.value * 100) + '%')
function clampScale(v) {
  return Math.min(1.5, Math.max(0.8, Math.round(v * 10) / 10))
}
function incFont() {
  fontScale.value = clampScale(fontScale.value + 0.1)
  localStorage.setItem(FONT_SCALE_KEY, String(fontScale.value))
}
function decFont() {
  fontScale.value = clampScale(fontScale.value - 0.1)
  localStorage.setItem(FONT_SCALE_KEY, String(fontScale.value))
}
function resetFont() {
  fontScale.value = 1
  localStorage.setItem(FONT_SCALE_KEY, '1')
}

// ===== 作答草稿（仅存本机）：中途退出/关闭后可恢复 =====
const userId = computed(() => userStore.user?.id)
let draftTimer = null
function persistDraft() {
  if (!lockedExam.value || !currentPaper.value?.id) return
  saveDraft(userId.value, currentPaper.value.id, {
    paper_id: currentPaper.value.id,
    paper_type: currentPaper.value.paper_type,
    title: currentPaper.value.title,
    course_id: studentCourseId.value,
    answers: { ...answers.value },
    multiAnswers: { ...multiAnswers.value },
    marked: [...marked.value],
    currentQuestionId: currentQuestion.value?.id
  })
}
function scheduleDraft() {
  if (draftTimer) clearTimeout(draftTimer)
  draftTimer = setTimeout(persistDraft, 400)
}
function restoreDraft(paperId) {
  const d = loadDraft(userId.value, paperId)
  if (!d) return false
  if (d.answers) answers.value = { ...d.answers }
  const mergedMulti = {}
  questions.value.forEach(q => {
    if (q.question_type === 'multi') {
      const saved = d.multiAnswers?.[q.id]
      mergedMulti[q.id] = Array.isArray(saved) ? saved.filter(Boolean) : []
    }
  })
  multiAnswers.value = mergedMulti
  marked.value = new Set(Array.isArray(d.marked) ? d.marked : [])
  const idx = questions.value.findIndex(q => q.id === d.currentQuestionId)
  currentIndex.value = idx >= 0 ? idx : 0
  return true
}

// 恢复上次未完成的考试（统一由登录引导弹窗 → 路由 ?resume= 触发，本页不再重复弹窗）
function resumePaper(draft) {
  if (!draft) return
  enterPaper({ id: draft.paper_id, title: draft.title, paper_type: draft.paper_type })
}
// 仅清理已真实提交（含 0 分）的过期草稿，避免恢复路径绕过"已作答"状态
function checkResume() {
  if (!userId.value) return
  const drafts = allDrafts(userId.value)
  drafts.forEach(d => {
    const rec = recordByPaper.value[d.paper_id]
    if (rec && isRealSubmission(rec) && ['pre_test', 'final_test'].includes(d.paper_type)) {
      clearDraft(userId.value, d.paper_id)
      localStorage.removeItem(startStorageKey(d.paper_id))
    }
  })
}

function markStorageKey(paperId) {
  return `exam_marks_${paperId}`
}

function loadMarks(paperId) {
  onlyMarked.value = false
  try {
    const arr = JSON.parse(localStorage.getItem(markStorageKey(paperId)) || '[]')
    marked.value = new Set(Array.isArray(arr) ? arr : [])
  } catch (_) {
    marked.value = new Set()
  }
}

function toggleMark(q) {
  const s = new Set(marked.value)
  if (s.has(q.id)) s.delete(q.id)
  else s.add(q.id)
  marked.value = s
  if (currentPaper.value?.id) {
    localStorage.setItem(markStorageKey(currentPaper.value.id), JSON.stringify([...s]))
  }
}

const markedCount = computed(() => marked.value.size)

function isAnsweredQ(q) {
  if (q.question_type === 'multi') return (multiAnswers.value[q.id] || []).length > 0
  return String(answers.value[q.id] ?? '').trim() !== ''
}

function isMarkedQ(q) {
  return marked.value.has(q.id)
}

// 按题型分组（按题目出现顺序），题号跨题型连续编号，分组标题用一、二、三…
const questionGroups = computed(() => {
  const groups = []
  let num = 1
  let gi = 0
  questions.value.forEach(q => {
    let g = groups.find(x => x.type === q.question_type)
    if (!g) {
      g = {
        type: q.question_type,
        label: typeLabel(q.question_type),
        cn: CN_NUMS[gi] || String(gi + 1),
        items: []
      }
      groups.push(g)
      gi++
    }
    g.items.push({ q, num })
    num++
  })
  return groups
})

// 勾选"只看标记"后，题号面板仅展示被标记的题目
const filteredGroups = computed(() => {
  if (!onlyMarked.value) return questionGroups.value
  return questionGroups.value
    .map(g => ({ ...g, items: g.items.filter(it => isMarkedQ(it.q)) }))
    .filter(g => g.items.length > 0)
})

function jumpTo(q) {
  const idx = questions.value.findIndex(x => x.id === q.id)
  if (idx >= 0) currentIndex.value = idx
  const el = document.getElementById('q-' + q.id)
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function isCurrentQ(q) {
  return currentQuestion.value?.id === q.id
}

function prevQuestion() {
  if (currentIndex.value > 0) currentIndex.value--
}

function nextQuestion() {
  if (currentIndex.value < questions.value.length - 1) currentIndex.value++
}

// 未作答题目清单（带跨题型连续题号），交卷前提示用
const unansweredList = computed(() => {
  const list = []
  let n = 0
  questions.value.forEach(q => {
    n++
    if (!isAnsweredQ(q)) list.push({ num: n, title: q.title })
  })
  return list
})

function requestSubmit() {
  if (!questions.value.length) {
    ElMessage.warning('该试卷暂无题目')
    return
  }
  submitConfirmVisible.value = true
}

function confirmSubmit() {
  submitConfirmVisible.value = false
  handleSubmit()
}

function handleBeforeUnload(e) {
  if (!lockedExam.value) return
  persistDraft() // 关闭/刷新前自动保存到本机
  e.preventDefault()
  e.returnValue = ''
}

onBeforeRouteLeave(() => {
  if (lockedExam.value) {
    persistDraft()
    ElMessage.warning('本次考试尚未提交，完成并提交试卷后才能离开')
    return false
  }
  return true
})

// 作答内容变化时自动保存草稿（仅正式闭卷考试）
watch([answers, multiAnswers, marked, currentIndex], () => {
  if (lockedExam.value) scheduleDraft()
}, { deep: true })

// 登录后从其他页面带 ?resume=<paperId> 跳转过来时，直接恢复该场考试
watch(
  () => route.query.resume,
  (id) => {
    if (!id || !userId.value) return
    const d = loadDraft(userId.value, Number(id))
    if (d) {
      router.replace({ query: {} })
      resumePaper(d)
    }
  },
  { immediate: true }
)

onMounted(() => window.addEventListener('beforeunload', handleBeforeUnload))
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
  clearCountdown()
})

function typeLabel(type) {
  return { single: '单选题', multi: '多选题', code: '编程题', fill: '程序填空题', fix: '程序改错题' }[type] || type
}

// 格式化后端返回的时间，避免直接显示 ISO 字符串
function formatDateTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function options(q) {
  return [
    { key: 'A', text: q.option_a },
    { key: 'B', text: q.option_b },
    { key: 'C', text: q.option_c },
    { key: 'D', text: q.option_d }
  ].filter(o => o.text)
}

function startStorageKey(paperId) {
  return `exam_start_${paperId}`
}

function clearCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
}

// 打开试卷即开始倒计时；刷新页面后按 localStorage 中的开始时间继续
function startCountdown(paperId, minutes) {
  clearCountdown()
  paperDuration.value = Number(minutes) || 0
  remainingSeconds.value = 0
  if (!paperDuration.value) return
  const key = startStorageKey(paperId)
  let start = Number(localStorage.getItem(key))
  if (!start || Number.isNaN(start)) {
    start = Date.now()
    localStorage.setItem(key, String(start))
  }
  examStartAt.value = start
  const totalMs = paperDuration.value * 60 * 1000
  const tick = () => {
    const left = Math.max(0, Math.round((start + totalMs - Date.now()) / 1000))
    remainingSeconds.value = left
    if (left <= 0) {
      clearCountdown()
      if (answerVisible.value && !traceMode.value && !submitting.value) {
        ElMessage.warning('作答时间到，系统已自动提交试卷')
        handleSubmit({ auto: true })
      }
    }
  }
  tick()
  countdownTimer = setInterval(tick, 1000)
}

/**
 * 已提交的摸底/终结卷只展示做题痕迹：
 * 取每条试卷的有效作答记录（同一试卷取最高分记录）
 */
async function loadRecords() {
  if (!studentCourseId.value) {
    recordByPaper.value = {}
    recordsAll.value = []
    return
  }
  const list = await getAnswerRecords({ course_id: studentCourseId.value }).catch(() => [])
  recordsAll.value = Array.isArray(list) ? list : []
  const map = {}
  ;(Array.isArray(list) ? list : []).forEach(r => {
    const prev = map[r.paper_id]
    if (!prev || Number(r.score) > Number(prev.score)) map[r.paper_id] = r
  })
  recordByPaper.value = map
}

function paperRecord(paper) {
  return recordByPaper.value[paper?.id] || null
}

// 真实提交：student_answers 非空。教师"打回重做"会把 student_answers 清空为 NULL，
// 因此 0 分的真实提交也算"已作答"，只有被打回的记录才允许重做
function isRealSubmission(rec) {
  if (!rec) return false
  return rec.student_answers != null && rec.student_answers !== ''
}
// 摸底/终结闭卷卷：有真实提交记录即视为已作答，只能查看做题痕迹
function isAnswered(paper) {
  const rec = paperRecord(paper)
  return !!rec && isRealSubmission(rec)
    && ['pre_test', 'final_test'].includes(paper.paper_type)
}

// ===== 达标激励：60% 达标环形进度 + 连续达标天数 =====
const PASS_LINE = 60
const RING_CIRCUMFERENCE = 2 * Math.PI * 52

// 只有摸底 / 定向补练的成绩决定终结考试是否解锁
const gateRecords = computed(() =>
  recordsAll.value.filter(r =>
    isRealSubmission(r) && ['pre_test', 'practice'].includes(r.paper_type)
  )
)

const bestRate = computed(() => {
  const scores = gateRecords.value.map(r => Number(r.score) || 0)
  return scores.length ? Math.min(100, Math.round(Math.max(...scores))) : 0
})

const ringPercent = computed(() =>
  Math.min(100, Math.round(bestRate.value / PASS_LINE * 100))
)
const barPercent = computed(() => Math.min(100, bestRate.value))
const ringCircumference = RING_CIRCUMFERENCE
const ringOffset = computed(() =>
  RING_CIRCUMFERENCE * (1 - ringPercent.value / 100)
)

const passCount = computed(() =>
  gateRecords.value.filter(r => Number(r.is_pass) === 1).length
)

const goalDesc = computed(() => {
  if (unlocked.value) return '你已达到 60% 达标线，终结性考试已解锁，尽快完成考试检验学习成果。'
  if (!gateRecords.value.length) return '完成摸底模拟考或 AI 定向补练，得分率达到 60% 即可解锁终结性考试。'
  const gap = Math.max(0, PASS_LINE - bestRate.value)
  return `距离达标还差 ${gap} 分，继续完成一套 AI 定向补练即可提升得分率。`
})

function dayKey(time) {
  const d = new Date(time)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

// 连续达标天数：从今天（今天未达标则从昨天）开始向前连续统计有达标提交的日期
const streakDays = computed(() => {
  const days = new Set()
  recordsAll.value.forEach(r => {
    if (Number(r.is_pass) === 1 && r.submit_time) days.add(dayKey(r.submit_time))
  })
  if (!days.size) return 0
  const cursor = new Date()
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  let n = 0
  while (days.has(dayKey(cursor))) {
    n++
    cursor.setDate(cursor.getDate() - 1)
  }
  return n
})

// 下一步行动：按摸底 / 补练 / 解锁 / 终结 的真实进度给出唯一建议
const nextAction = computed(() => {
  if (!course.value) return null
  const finalTodo = finalPapers.value.find(p => !isAnswered(p)) || finalPapers.value[0]
  if (finalPapers.value.length && finalPapers.value.every(p => isAnswered(p))) {
    return {
      action: 'badges',
      title: '本课程考试已全部完成',
      desc: '去徽章中心看看这一阶段收集到的成长徽章。',
      btn: '查看徽章'
    }
  }
  if (unlocked.value && finalTodo) {
    return {
      action: 'final',
      title: '终结考试已解锁',
      desc: '你已达标，建议尽快完成终结性考试。',
      btn: '去考终结考试'
    }
  }
  const preTodo = preTestPapers.value.find(p => !isAnswered(p))
  if (preTodo) {
    return {
      action: 'pre',
      title: '先完成摸底模拟考',
      desc: '摸底达到 60% 就能直接解锁终结考试。',
      btn: '去摸底'
    }
  }
  const practiceTodo = practicePapers.value[0]
  if (practiceTodo) {
    return {
      action: 'practice',
      title: '继续 AI 定向补练',
      desc: `当前最高得分率 ${bestRate.value}%，补练达标即可解锁终结考试。`,
      btn: '开始补练'
    }
  }
  return {
    action: 'daily',
    title: '先用考前练习热热身',
    desc: '熟悉题型与出题范围，表现优秀还能获得徽章。',
    btn: 'AI 生成考前练习'
  }
})

async function runNextAction() {
  const act = nextAction.value?.action
  if (!act) return
  if (act === 'badges') {
    router.push('/student/badges')
    return
  }
  if (act === 'daily') {
    handleGenerateDaily()
    return
  }
  const pool = act === 'final'
    ? finalPapers.value
    : act === 'pre'
      ? preTestPapers.value
      : practicePapers.value
  const paper = pool.find(p => !isAnswered(p)) || pool[0]
  if (!paper) {
    ElMessage.info('暂时没有可用试卷，请稍后点击刷新')
    return
  }
  openPaper(paper)
}

// 批阅结果弹窗中，达标后可直接进入终结考试
function goFinalAfterResult() {
  resultVisible.value = false
  const paper = finalPapers.value.find(p => !isAnswered(p)) || finalPapers.value[0]
  if (paper) openPaper(paper)
  else ElMessage.info('终结考试正在准备中，请稍后刷新')
}

async function loadPapers() {
  if (!studentCourseId.value) return
  const [daily, preTest, practice, final] = await Promise.all([
    getPaperList({
      course_id: studentCourseId.value,
      paper_type: 'daily_practice',
      student_id: userStore.user?.id
    }),
    getPaperList({
      course_id: studentCourseId.value,
      paper_type: 'pre_test',
      student_id: userStore.user?.id
    }),
    getPaperList({
      course_id: studentCourseId.value,
      paper_type: 'practice',
      student_id: userStore.user?.id
    }),
    unlocked.value
      ? getPaperList({
          course_id: studentCourseId.value,
          paper_type: 'final_test',
          student_id: userStore.user?.id
        })
      : Promise.resolve([])
  ])
  dailyPapers.value = Array.isArray(daily) ? daily : []
  preTestPapers.value = Array.isArray(preTest) ? preTest : []
  practicePapers.value = Array.isArray(practice) ? practice : []
  finalPapers.value = Array.isArray(final) ? final : []
}

async function loadPermission() {
  if (!studentCourseId.value) {
    unlocked.value = false
    return
  }
  try {
    const rows = await getFinalExamPermission({ course_id: studentCourseId.value })
    const row = Array.isArray(rows)
      ? rows.find(r => Number(r.course_id) === Number(studentCourseId.value))
      : rows
    unlocked.value = Number(row?.is_final_exam_unlock) === 1
  } catch (_) {
    unlocked.value = false
  }
}

async function loadAll() {
  if (!studentCourseId.value) return
  loading.value = true
  try {
    // 先取解锁状态，loadPapers 依赖 unlocked 决定是否请求终结卷，二者不能并发
    await loadPermission()
    await Promise.all([loadPapers(), loadRecords()])
    checkResume() // 记录加载完成后，检查是否有未完成的本机草稿
  } finally {
    loading.value = false
  }
}

/**
 * 重新同步课程后再加载试卷：
 * 学生可能刚通过课程码加入课程，页面内缓存的课程列表会过期，
 * 只刷新试卷会出现“已加入课程却提示未加入”的情况
 */
async function handleRefresh() {
  loading.value = true
  try {
    await loadStudentCourses()
    await loadAll()
  } finally {
    loading.value = false
  }
}

async function handleGenerateDaily() {
  if (!studentCourseId.value) {
    ElMessage.warning('请先选择课程')
    return
  }
  generatingDaily.value = true
  try {
    const res = await generateDailyPractice({ course_id: studentCourseId.value })
    ElMessage.success('考前练习已生成，严格依据课程资料范围')
    await loadPapers()
    if (res?.paper_id) {
      openPaper({ id: res.paper_id, title: res.title, paper_type: 'daily_practice' })
    }
  } finally {
    generatingDaily.value = false
  }
}

async function openPaper(paper) {
  if (paper.paper_type === 'final_test' && !unlocked.value) {
    ElMessage.warning('终结考试尚未解锁，请先完成练习并让得分率达到 60%')
    return
  }
  // 摸底 / 终结为闭卷正式考试：进入前必须阅读并同意考场规则
  if (!traceMode.value && LOCKED_TYPES.includes(paper.paper_type)) {
    // 存在未完成草稿 → 直接恢复作答，不再重复弹承诺书
    if (loadDraft(userId.value, paper.id)) {
      await enterPaper(paper)
      return
    }
    pendingPaper.value = paper
    agreed.value = false
    commitmentVisible.value = true
    return
  }
  await enterPaper(paper)
}

// 真正加载并打开作答窗格（承诺书同意后或练习卷直接进入）
async function enterPaper(paper) {
  // 已真实提交的闭卷考试不可再进入作答（防止草稿/恢复路径绕过"已作答"状态）
  if (LOCKED_TYPES.includes(paper.paper_type) && isAnswered(paper)) {
    ElMessage.info('该试卷已提交，仅可查看做题痕迹')
    clearDraft(userId.value, paper.id)
    openTrace(paper)
    return
  }
  traceMode.value = false
  traceRecord.value = null
  currentPaper.value = paper
  questions.value = []
  answers.value = {}
  multiAnswers.value = {}
  answerVisible.value = true
  loadingPaper.value = true
  try {
    const detail = await getPaperDetail(paper.id)
    currentPaper.value = { ...paper, duration: detail?.duration ?? 0 }
    questions.value = detail?.questions || []
    const initMulti = {}
    questions.value.forEach(q => {
      if (q.question_type === 'multi') initMulti[q.id] = []
    })
    multiAnswers.value = initMulti
    currentIndex.value = 0
    loadMarks(paper.id)
    // 有本机草稿则恢复上次作答（覆盖答案/标记/当前题）
    restoreDraft(paper.id)
    startCountdown(paper.id, detail?.duration)
  } finally {
    loadingPaper.value = false
  }
}

function agreeCommitment() {
  if (!agreed.value) return
  const paper = pendingPaper.value
  commitmentVisible.value = false
  pendingPaper.value = null
  if (paper) enterPaper(paper)
}

function disagreeCommitment() {
  commitmentVisible.value = false
  pendingPaper.value = null
  ElMessage.info('你需要同意考场规则后才能进入本次考试')
}

// 查看已提交试卷的做题痕迹（只读，不允许修改或重新提交）
async function openTrace(paper) {
  const rec = paperRecord(paper)
  if (!rec) {
    openPaper(paper)
    return
  }
  currentPaper.value = paper
  traceRecord.value = rec
  traceMode.value = true
  clearCountdown()
  paperDuration.value = 0
  questions.value = []
  answers.value = {}
  multiAnswers.value = {}
  answerVisible.value = true
  loadingPaper.value = true
  try {
    const detail = await getPaperDetail(paper.id)
    questions.value = detail?.questions || []
    let saved = {}
    try {
      saved = typeof rec.student_answers === 'string'
        ? JSON.parse(rec.student_answers || '{}')
        : (rec.student_answers || {})
    } catch (_) {
      saved = {}
    }
    const initAns = {}
    const initMulti = {}
    questions.value.forEach(q => {
      const val = saved[q.id] ?? saved[String(q.id)] ?? ''
      if (q.question_type === 'multi') {
        initMulti[q.id] = String(val) ? String(val).split(',').filter(Boolean) : []
      } else {
        initAns[q.id] = val
      }
    })
    answers.value = initAns
    multiAnswers.value = initMulti
    currentIndex.value = 0
    loadMarks(paper.id)
  } finally {
    loadingPaper.value = false
  }
}

async function handleSubmit(options = {}) {
  if (!questions.value.length) {
    ElMessage.warning('该试卷暂无题目')
    return
  }
  const payload = { ...answers.value }
  Object.keys(multiAnswers.value).forEach(id => {
    const list = multiAnswers.value[id]
    if (Array.isArray(list) && list.length) {
      payload[id] = [...list].sort().join(',')
    }
  })

  // 作答耗时（秒），仅在限时考试中记录
  const durationSeconds = examStartAt.value
    ? Math.max(0, Math.round((Date.now() - examStartAt.value) / 1000))
    : null

  submitting.value = true
  try {
    const res = await submitAnswer({
      paper_id: currentPaper.value.id,
      answers: payload,
      duration_seconds: durationSeconds
    })
    result.value = res
    resultVisible.value = true
    answerVisible.value = false
    clearCountdown()
    localStorage.removeItem(startStorageKey(currentPaper.value.id))
    clearDraft(userId.value, currentPaper.value.id) // 提交成功后清除本机草稿
    paperDuration.value = 0
    await loadAll()
    checkResume() // 清理过期草稿
  } finally {
    submitting.value = false
  }
}

function startNextPractice() {
  const next = result.value?.next_paper
  if (!next) return
  resultVisible.value = false
  openPaper({ id: next.paper_id, title: next.title, paper_type: 'practice' })
}

watch(answerVisible, visible => {
  if (!visible) clearCountdown()
})

watch(
  [studentCourseId, () => studentCourses.value.length],
  () => {
    if (studentCourseId.value) loadAll()
  },
  { immediate: true }
)

// 每次进入页面同步最新课程，避免加入课程后仍显示未加入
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

.goal-panel {
  position: relative;
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 20px 24px;
  margin-bottom: 22px;
  border-radius: 18px;
  border: 1px solid #dbe9fb;
  background: linear-gradient(120deg, #f4f9ff 0%, #eaf3fe 62%, #e2eefc 100%);
  box-shadow: 0 8px 22px rgba(63, 142, 240, 0.08);
  overflow: hidden;
}

.goal-panel::after {
  content: '';
  position: absolute;
  right: -70px;
  top: -90px;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.75), transparent 68%);
  pointer-events: none;
}

.goal-panel.achieved {
  border-color: #cdebd8;
  background: linear-gradient(120deg, #f2fbf5 0%, #e9f8ef 62%, #e1f5e9 100%);
  box-shadow: 0 8px 22px rgba(47, 168, 96, 0.1);
}

.goal-ring {
  position: relative;
  width: 118px;
  height: 118px;
  flex: none;
}

.ring-svg {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.ring-track {
  fill: none;
  stroke: rgba(63, 142, 240, 0.14);
  stroke-width: 10;
}

.goal-panel.achieved .ring-track {
  stroke: rgba(47, 168, 96, 0.16);
}

.ring-value {
  fill: none;
  stroke-width: 10;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.8s ease;
}

.ring-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.ring-num {
  font-size: 27px;
  font-weight: 800;
  line-height: 1;
  color: #1c3d63;
}

.ring-num span {
  font-size: 13px;
  margin-left: 1px;
  color: #5b7fa6;
}

.ring-label {
  margin-top: 7px;
  font-size: 11px;
  color: #7a90a8;
}

.goal-main {
  flex: 1;
  min-width: 0;
}

.goal-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 15px;
  font-weight: 600;
  color: #1c3d63;
}

.goal-title .el-icon {
  color: #3f8ef0;
}

.goal-panel.achieved .goal-title .el-icon {
  color: #2fa860;
}

.goal-status {
  margin-left: 4px;
  padding: 2px 10px;
  border-radius: 20px;
  font-size: 11px;
  font-weight: 500;
}

.goal-status.off {
  color: #3f7fc9;
  background: rgba(63, 142, 240, 0.12);
}

.goal-status.on {
  color: #1f8a4c;
  background: rgba(47, 168, 96, 0.14);
}

.goal-desc {
  margin-top: 7px;
  font-size: 12.5px;
  line-height: 1.7;
  color: #6d88a5;
}

.goal-bar {
  position: relative;
  height: 9px;
  margin-top: 14px;
  border-radius: 6px;
  background: rgba(63, 142, 240, 0.13);
  overflow: hidden;
}

.goal-panel.achieved .goal-bar {
  background: rgba(47, 168, 96, 0.14);
}

.goal-bar-fill {
  height: 100%;
  border-radius: 6px;
  background: linear-gradient(90deg, #8fc0f9, #3f8ef0);
  transition: width 0.6s ease;
}

.goal-panel.achieved .goal-bar-fill {
  background: linear-gradient(90deg, #7fdca0, #2fa860);
}

.goal-bar-line {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 60%;
  width: 2px;
  background: rgba(28, 61, 99, 0.28);
}

.goal-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.goal-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 12px;
  color: #5b7fa6;
  background: rgba(255, 255, 255, 0.78);
  border: 1px solid rgba(63, 142, 240, 0.14);
}

.goal-chip b {
  color: #1c3d63;
  font-weight: 700;
}

.goal-chip.warm {
  color: #b88230;
  border-color: rgba(230, 162, 60, 0.3);
  background: #fffaf0;
}

.goal-chip.warm b {
  color: #d48806;
}

.goal-action {
  position: relative;
  z-index: 1;
  flex: none;
  width: 218px;
  padding: 14px 16px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 6px 16px rgba(63, 142, 240, 0.1);
}

.goal-action-title {
  font-size: 13.5px;
  font-weight: 600;
  color: #1c3d63;
}

.goal-action-desc {
  margin: 6px 0 12px;
  font-size: 12px;
  line-height: 1.6;
  color: #7a90a8;
}

.goal-action .el-button {
  width: 100%;
}

@media (max-width: 900px) {
  .goal-panel {
    flex-direction: column;
    align-items: stretch;
    gap: 16px;
  }

  .goal-ring {
    margin: 0 auto;
  }

  .goal-action {
    width: auto;
  }
}

.paper-section {
  margin-bottom: 26px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 15px;
  font-weight: 600;
  color: #1c3d63;
  margin-bottom: 12px;
}

.section-tip {
  font-size: 12px;
  font-weight: 400;
  color: #8aa2ba;
  margin-left: 8px;
}

.next-paper {
  margin-top: 14px;
  text-align: left;
}

.section-desc {
  font-size: 12px;
  color: #8aa2ba;
  line-height: 1.7;
  margin: -4px 0 12px;
}

.daily-card {
  background: linear-gradient(135deg, #f5f9ff, #ffffff);
}

.new-badges {
  margin-top: 14px;
  padding: 12px;
  background: #fff8e6;
  border-radius: 8px;
  text-align: left;
}

.badge-title {
  font-size: 13px;
  font-weight: 600;
  color: #b88230;
  margin-bottom: 6px;
}

.paper-card {
  border: none;
  border-radius: 14px;
  margin-bottom: 16px;
}

.paper-title {
  font-size: 15px;
  font-weight: 600;
  color: #1c3d63;
  margin-bottom: 8px;
}

.paper-meta {
  font-size: 12px;
  color: #8aa2ba;
  margin-bottom: 14px;
}

.question {
  padding: 14px 0;
  border-bottom: 1px dashed #ebeef5;
}

.q-title {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 14px;
  color: #303133;
  margin-bottom: 10px;
}

.q-index {
  font-weight: 600;
}

.q-score {
  color: #909399;
  font-size: 12px;
}

.option-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-left: 20px;
}

.option-item {
  margin-right: 0;
}

.code-input {
  padding-left: 20px;
}

.result-box {
  text-align: center;
  padding: 12px 0;
}

.result-score {
  font-size: 46px;
  font-weight: 700;
  color: #f56c6c;
}

.result-score.pass {
  color: #67c23a;
}

.result-score span {
  font-size: 16px;
  margin-left: 4px;
}

.result-summary {
  color: #606266;
  margin: 16px 0;
  line-height: 1.7;
}

.weak-points {
  background: #fff7e6;
  color: #b88230;
  border-radius: 8px;
  padding: 10px 14px;
  font-size: 13px;
  text-align: left;
}

.empty-tip {
  text-align: center;
  color: #909399;
  padding: 30px 0;
}

.trace-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  margin-bottom: 8px;
  background: #f4f8ff;
  border: 1px solid #dbe8fa;
  border-radius: 8px;
}

.trace-tip {
  font-size: 12px;
  color: #7a90a8;
}

/* ===== 高级答题弹窗 ===== */
.exam-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.exam-head-main {
  display: flex;
  align-items: center;
  gap: 14px;
}

.exam-type-badge {
  padding: 8px 14px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.35);
  color: #fff;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 1px;
  white-space: nowrap;
  backdrop-filter: blur(4px);
}

.exam-title {
  font-size: 19px;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.4;
}

.exam-sub {
  margin-top: 4px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.78);
}

.exam-lock-tip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: 999px;
  background: #fff4e5;
  color: #c17a18;
  font-size: 12px;
  white-space: nowrap;
}

.exam-head-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.exam-countdown {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 999px;
  background: linear-gradient(135deg, #e9f2fe, #dbeafe);
  color: #2f6fcc;
  font-size: 12.5px;
  white-space: nowrap;
}

.exam-countdown b {
  font-size: 16px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 1px;
}

.exam-countdown.urgent {
  background: linear-gradient(135deg, #ffe9e9, #ffd5d5);
  color: #d93025;
  animation: countdown-pulse 1s ease-in-out infinite;
}

@keyframes countdown-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(217, 48, 37, 0.25); }
  50% { box-shadow: 0 0 0 6px rgba(217, 48, 37, 0); }
}

.exam-body {
  display: flex;
  max-height: 72vh;
  background: #f5f8fc;
}

.exam-body.fullscreen {
  max-height: none;
  height: 100%;
  width: 100%;
  min-height: 0;
  position: relative;
}

.exam-main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 22px 22px;
  display: flex;
  flex-direction: column;
}

.exam-body.fullscreen .exam-main {
  padding: 24px 28px 28px;
  margin-right: 380px;
}

.exam-nav {
  width: 260px;
  flex-shrink: 0;
  border-left: 1px solid #e3ebf5;
  background: #f7faff;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.exam-nav.slim {
  width: 210px;
}

/* 全屏：答题卡钉在页面右侧，顶到底撑满，不随内容变化 */
.exam-body.fullscreen .exam-nav {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 380px;
  border-left: 1px solid #d8e4f2;
  background: linear-gradient(180deg, #fbfdff 0%, #f3f8ff 100%);
}

/* 全屏时答题卡题号按钮放大 */
.exam-body.fullscreen .nav-head {
  padding: 20px 20px 12px;
}
.exam-body.fullscreen .nav-title {
  font-size: 17px;
}
.exam-body.fullscreen .nav-sub {
  font-size: 12.5px;
}
.exam-body.fullscreen .nav-stats {
  padding: 14px 20px;
  font-size: 13.5px;
  gap: 10px 16px;
}
.exam-body.fullscreen .nav-group-title {
  font-size: 13.5px;
  padding: 8px 4px;
}
.exam-body.fullscreen .nav-nums {
  gap: 9px;
}
.exam-body.fullscreen .nav-num {
  height: 42px;
  font-size: 15px;
  border-radius: 10px;
}
.exam-body.fullscreen .nav-groups {
  padding: 6px 16px 20px;
}

.exam-progress {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 16px;
  margin-bottom: 16px;
  background: #ffffff;
  border: 1px solid #e3ebf5;
  border-radius: 12px;
  box-shadow: 0 4px 14px rgba(31, 92, 158, 0.06);
  font-size: 13px;
  font-weight: 500;
  color: #5a6b80;
}

.exam-progress :deep(.el-progress) {
  flex: 1;
}

.progress-marked {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #e6a23c;
  font-weight: 600;
}

.question {
  padding: 22px 24px;
  border: 1px solid #e3ebf5;
  border-radius: 14px;
  background: #ffffff;
  margin-bottom: 16px;
  box-shadow: 0 4px 16px rgba(31, 92, 158, 0.05);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.question:hover {
  border-color: #c7d9ee;
  box-shadow: 0 8px 22px rgba(31, 92, 158, 0.08);
}

.question:last-child {
  margin-bottom: 0;
}

.question.marked {
  border-left: 3px solid #e6a23c;
}

.q-mark-btn {
  width: 30px;
  height: 30px;
  border: 1px solid #e3ebf5;
  border-radius: 8px;
  background: #fff;
  color: #b8c5d6;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  flex-shrink: 0;
  transition: all 0.2s ease;
}

.q-mark-btn:hover {
  color: #e6a23c;
  border-color: #f3d19e;
  background: #fff8eb;
}

.q-mark-btn.active {
  color: #fff;
  background: linear-gradient(135deg, #f5b24a, #e6a23c);
  border-color: #e6a23c;
  box-shadow: 0 3px 10px rgba(230, 162, 60, 0.35);
}

.q-title {
  align-items: center;
  gap: 10px;
  font-size: calc(16px * var(--efs, 1));
  color: #1c2b3d;
  line-height: 1.7;
}

.q-index {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: linear-gradient(135deg, #e9f2fe, #dbeafe);
  color: #1d5ba0;
  font-weight: 700;
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.q-text {
  flex: 1;
  white-space: pre-wrap;
}

.q-score {
  padding: 3px 10px;
  border-radius: 999px;
  background: #f4f8ff;
  color: #3f8ef0;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.option-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-left: 36px;
  margin-top: 12px;
}

.option-item {
  width: 100%;
  margin-right: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid #e6edf6;
  border-radius: 11px;
  background: #fbfcfe;
  cursor: pointer;
  transition: all 0.2s ease;
}

.option-item:hover {
  border-color: #bfd8f2;
  background: #f4f9ff;
  transform: translateX(2px);
}

.option-item.is-checked {
  border-color: #1d5ba0;
  background: #e9f2fe;
  box-shadow: 0 3px 12px rgba(29, 91, 160, 0.12);
}

.option-item :deep(.el-radio__label),
.option-item :deep(.el-checkbox__label) {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  white-space: normal;
  line-height: 1.65;
  color: #33475c;
  padding-left: 0;
}

.option-item :deep(.el-radio__input),
.option-item :deep(.el-checkbox__input) {
  display: none;
}

/* A/B/C/D 字母徽章 */
.opt-letter {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #eef3fb;
  color: #1d5ba0;
  font-weight: 700;
  font-size: calc(15px * var(--efs, 1));
  transition: all 0.2s ease;
}

.opt-text {
  flex: 1;
  font-size: calc(15px * var(--efs, 1));
}

.option-item.is-checked .opt-letter {
  background: linear-gradient(135deg, #1d5ba0, #3f8ef0);
  color: #fff;
  box-shadow: 0 3px 10px rgba(29, 91, 160, 0.35);
}

.code-input {
  padding-left: 40px;
  margin-top: 12px;
}

.code-input :deep(.el-textarea__inner) {
  font-size: 14.5px;
  line-height: 1.75;
  min-height: 150px;
  background: #fbfcfe;
  border-radius: 11px;
}

/* ===== 单题逐道作答（摸底 / 终结正式考试）===== */
.single-view {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: 18px;
}

.single-progress {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 20px;
  background: #ffffff;
  border: 1px solid #e3ebf5;
  border-radius: 12px;
  box-shadow: 0 4px 14px rgba(31, 92, 158, 0.06);
}

.sp-left {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.sp-badge {
  font-size: 22px;
  font-weight: 800;
  color: #174a86;
  letter-spacing: 0.5px;
}

.sp-total {
  font-size: 13.5px;
  color: #8aa0b6;
}

.sp-stats {
  display: flex;
  gap: 18px;
  font-size: 13px;
  color: #5a6b80;
}

.sp-stats span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.single-q {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 30px 36px;
  border-radius: 16px;
  box-shadow: 0 8px 28px rgba(31, 92, 158, 0.08);
}

.single-q .q-title {
  font-size: calc(18px * var(--efs, 1));
  gap: 12px;
}

.single-q .q-index {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  font-size: 16px;
}

.single-q .option-group {
  padding-left: 48px;
  gap: 12px;
  margin-top: 18px;
}

.single-q .option-item {
  padding: 16px 18px;
}

.single-q .opt-letter {
  width: 38px;
  height: 38px;
  font-size: calc(17px * var(--efs, 1));
}

.single-q .opt-text {
  font-size: calc(16px * var(--efs, 1));
}

.single-q .code-input {
  padding-left: 48px;
}

.single-q .code-input :deep(.el-textarea__inner) {
  min-height: 220px;
  font-size: calc(15px * var(--efs, 1));
}

.single-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.single-nav-mid {
  font-size: 14px;
  color: #5a6b80;
  font-weight: 500;
}

.last-hint {
  color: #e6a23c;
  font-weight: 600;
}

/* 底部操作栏：固定在底部，左侧提示 / 右侧提交 */
.exam-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.exam-footer.fullscreen {
  padding: 13px 28px;
  background: #ffffff;
  border-top: 1px solid #e3ecf6;
  box-shadow: 0 -6px 22px rgba(31, 92, 158, 0.08);
}

.footer-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.ft-lock {
  color: #e6a23c;
  font-size: 17px;
  flex-shrink: 0;
}

.exam-footer-tip {
  font-size: 13px;
  color: #9a6b1f;
  font-weight: 500;
}

.exam-footer-sub {
  font-size: 13px;
  color: #5a6b80;
}

.footer-right {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

/* ===== 考场规则与诚信承诺书 ===== */
.commitment-head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 4px 0;
}

.commitment-icon {
  width: 46px;
  height: 46px;
  border-radius: 12px;
  background: linear-gradient(135deg, #fff1e0, #ffe2c2);
  color: #d97706;
  font-size: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.commitment-title {
  font-size: 19px;
  font-weight: 700;
  color: #17324d;
}

.commitment-sub {
  margin-top: 4px;
  font-size: 12.5px;
  color: #8aa0b6;
}

.commitment-body {
  padding: 4px 0 0;
  max-height: 62vh;
  overflow-y: auto;
}

.commitment-paper-tag {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  margin-bottom: 14px;
  background: linear-gradient(135deg, #eef4ff, #e3edff);
  border: 1px solid #cfe0fb;
  border-radius: 10px;
  color: #1d5ba0;
  font-size: 13px;
}

.commitment-paper-tag b {
  color: #17324d;
}

.commitment-intro {
  font-size: 14px;
  color: #33475c;
  line-height: 1.85;
  margin: 0 0 16px;
}

.rule-section {
  margin-bottom: 14px;
  padding: 14px 16px;
  background: #fbfcfe;
  border: 1px solid #eaf1fb;
  border-radius: 12px;
}

.rule-section-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 15px;
  font-weight: 700;
  color: #17324d;
  margin-bottom: 8px;
}

.rule-cn {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  background: linear-gradient(135deg, #174a86, #1f5ea6);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.rule-list {
  margin: 0;
  padding-left: 22px;
  color: #3f5167;
  font-size: 13.5px;
  line-height: 1.85;
}

.rule-list li {
  margin-bottom: 5px;
}

.rule-list b {
  color: #d97706;
}

.commitment-warn {
  margin: 16px 0 0;
}

.commitment-check {
  display: flex;
  align-items: center;
  margin-top: 16px;
  padding: 13px 16px;
  background: #f5f8fc;
  border: 1px solid #e3ebf5;
  border-radius: 10px;
  font-size: 13.5px;
  color: #24364b;
  font-weight: 500;
}

.commitment-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}

/* ===== 右侧题号导航面板（答题卡）===== */
.nav-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 16px 16px 10px;
  border-bottom: 1px solid #eaf1fb;
  background: #fff;
  flex-shrink: 0;
}

.nav-head-text {
  flex: 1;
  min-width: 0;
}

.nav-title {
  font-size: 15px;
  font-weight: 700;
  color: #17324d;
}

.nav-sub {
  margin-top: 3px;
  font-size: 11.5px;
  color: #8aa0b6;
}

/* 答题卡右上角：字号调节 */
.nav-font {
  display: flex;
  align-items: center;
  gap: 1px;
  padding: 3px;
  background: #f4f8ff;
  border: 1px solid #e0eaf6;
  border-radius: 999px;
  flex-shrink: 0;
}

.nf-btn {
  width: 26px;
  height: 26px;
  border: none;
  background: transparent;
  color: #1d5ba0;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  transition: all 0.15s ease;
}

.nf-btn:hover:not(:disabled) {
  background: #dde9f9;
}

.nf-btn:disabled {
  color: #c2cfdd;
  cursor: not-allowed;
}

.nf-val {
  min-width: 38px;
  text-align: center;
  font-size: 12px;
  font-weight: 700;
  color: #1d5ba0;
}

.nav-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 12px 16px;
  font-size: 12.5px;
  color: #5a6b80;
}

.stat-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  display: inline-block;
}

.dot.done { background: #67c23a; }
.dot.undone { background: #d7dfe9; border: 1px solid #b9c6d8; }
.dot.marked { background: #e6a23c; }

.nav-actions {
  padding: 0 16px 10px;
}

.nav-groups {
  padding: 4px 12px 16px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.nav-group {
  margin-bottom: 12px;
}

.nav-group-title {
  font-size: 12.5px;
  font-weight: 700;
  color: #6b7f96;
  padding: 6px 4px;
  letter-spacing: 0.5px;
}

.nav-nums {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 7px;
}

.nav-num {
  height: 32px;
  border: 1px solid #d5e0ee;
  border-radius: 8px;
  background: #fff;
  color: #6b7f96;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.18s ease;
}

.nav-num:hover {
  border-color: #3f8ef0;
  color: #3f8ef0;
  transform: translateY(-1px);
}

.nav-num.done {
  background: #e8f5e9;
  border-color: #9fd6a2;
  color: #2e9e3a;
}

.nav-num.marked {
  border-color: #e6a23c;
  color: #d4881a;
  box-shadow: inset 0 -3px 0 #e6a23c;
}

.nav-num.marked.done {
  background: linear-gradient(135deg, #e8f5e9, #fff6e8);
}

.nav-num.active {
  border-color: #1d5ba0 !important;
  background: linear-gradient(135deg, #1d5ba0, #2f7fd0) !important;
  color: #ffffff !important;
  font-weight: 700;
  box-shadow: 0 4px 12px rgba(29, 91, 160, 0.4);
  transform: translateY(-1px);
}

.nav-empty {
  padding: 18px 8px;
  text-align: center;
  font-size: 12.5px;
  color: #9bb0c7;
  line-height: 1.7;
}
</style>

<!-- el-dialog 会 teleport 到 body，其内部元素需用非 scoped 样式覆盖 -->
<style>
.exam-dialog {
  max-width: 96vw;
  border-radius: 16px;
}

.exam-dialog .el-dialog__header {
  background: linear-gradient(125deg, #102f57 0%, #174a86 52%, #1f5ea6 100%);
  padding: 22px 26px 18px;
  margin: 0;
}

.exam-dialog .el-dialog__headerbtn {
  top: 18px;
  right: 20px;
}

.exam-dialog .el-dialog__headerbtn .el-dialog__close {
  color: rgba(255, 255, 255, 0.85);
  font-size: 20px;
}

.exam-dialog .el-dialog__headerbtn:hover .el-dialog__close {
  color: #ffffff;
}

.exam-dialog .el-dialog__body {
  padding: 0;
  background: #f5f8fc;
}

.exam-dialog .el-dialog__footer {
  padding: 16px 26px;
  background: #ffffff;
  border-top: 1px solid #e6eaf0;
}

/* 正式考试（摸底 / 终结）全屏铺满屏幕 */
.exam-dialog.is-fullscreen {
  width: 100% !important;
  max-width: 100% !important;
  border-radius: 0;
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

/* 全屏时遮罩完全覆盖，不露出背后页面 */
.exam-dialog + .el-overlay,
.el-overlay:has(.exam-dialog.is-fullscreen) {
  background: #0d1b2e;
}

.exam-dialog.is-fullscreen .el-dialog__body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  padding: 0;
}

/* 全屏时底部操作栏去默认内边距，由 .exam-footer.fullscreen 自己撑满 */
.exam-dialog.is-fullscreen .el-dialog__footer {
  padding: 0;
  border-top: none;
  background: transparent;
}

/* 恢复上次考试弹窗（append-to-body，非 scoped） */
.resume-dialog {
  border-radius: 14px;
}

.resume-tip {
  margin: 0 0 12px;
  font-size: 14px;
  color: #5a6b80;
}

.resume-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  margin-bottom: 10px;
  background: #fff8eb;
  border: 1px solid #f3d19e;
  border-radius: 10px;
}

.resume-info {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.resume-title {
  font-size: 14px;
  font-weight: 600;
  color: #4a3a1a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.resume-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

/* 交卷确认弹窗（el-dialog teleport 到 body，用非 scoped 样式） */
.submit-confirm-dialog {
  border-radius: 14px;
}

.unanswered-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 700;
  color: #1c2b3d;
  margin-bottom: 12px;
}

.unanswered-list {
  max-height: 260px;
  overflow-y: auto;
  margin: 0 0 12px;
  padding: 10px 14px;
  background: #fff8eb;
  border: 1px solid #f3d19e;
  border-radius: 10px;
  list-style: none;
}

.unanswered-list li {
  display: flex;
  gap: 10px;
  padding: 6px 0;
  font-size: 13.5px;
  color: #5a4a2a;
  border-bottom: 1px dashed #f0dcae;
}

.unanswered-list li:last-child {
  border-bottom: none;
}

.un-num {
  flex-shrink: 0;
  font-weight: 700;
  color: #b8821a;
  min-width: 58px;
}

.un-title {
  color: #6b5a3a;
  line-height: 1.6;
}

.unanswered-tip {
  font-size: 13px;
  color: #c17a18;
  margin: 0;
}

.all-answered {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 15px;
  color: #2e9e3a;
  padding: 8px 0;
}

.commitment-dialog {
  max-width: 92vw;
  border-radius: 16px;
}

.commitment-dialog .el-dialog__header {
  padding: 20px 24px 6px;
  margin: 0;
}

.commitment-dialog .el-dialog__body {
  padding: 8px 24px 4px;
}

.commitment-dialog .el-dialog__footer {
  padding: 12px 24px 20px;
  border-top: none;
  background: #ffffff;
}

/* 成绩页的评分要点 */
.result-points {
  margin: 14px 0 6px;
  padding: 14px 16px;
  border-radius: 12px;
  background: #f7fafd;
  border: 1px solid #e3ecf5;
  max-height: 320px;
  overflow-y: auto;
}
.rp-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 14px;
  font-weight: 700;
  color: #1c3d63;
  margin-bottom: 10px;
}
.rp-sum {
  font-size: 12px;
  font-weight: 500;
  color: #8ba3bd;
}
.rp-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 8px;
  background: #fff;
  border-left: 3px solid #ccd8e5;
}
.rp-row + .rp-row {
  margin-top: 8px;
}
.rp-row.hit { border-left-color: #67c23a; }
.rp-row.partial { border-left-color: #e6a23c; }
.rp-row.miss { border-left-color: #f56c6c; }
.rp-dot {
  width: 7px;
  height: 7px;
  margin-top: 7px;
  border-radius: 50%;
  background: #c7d3e0;
  flex: none;
}
.rp-row.hit .rp-dot { background: #67c23a; }
.rp-row.partial .rp-dot { background: #e6a23c; }
.rp-row.miss .rp-dot { background: #f56c6c; }
.rp-main { flex: 1; min-width: 0; }
.rp-text {
  font-size: 13.5px;
  color: #22354a;
  line-height: 1.6;
}
.rp-meta {
  margin-top: 4px;
  font-size: 12px;
  color: #8ba3bd;
  line-height: 1.6;
}
.rp-status { color: #55708c; }
.rp-score {
  flex: none;
  font-size: 12.5px;
  font-weight: 600;
  color: #2f6fd0;
}
</style>
