/**
 * 学生作答审阅接口（教师端 / leader 端）
 * 功能：按 课程大类 → 课程小类+授课教师 → 班级 → 学生 级联筛选，
 *       查看学生作答的试卷内容；支持"打回重做"与"彻底删除"。
 *   - 打回重做：删除该生的作答记录，学生端可重新作答（适用所有试卷类型）
 *   - 彻底删除：仅 daily_practice（考前练习）/ practice（AI定向补练）允许，删除试卷及其所有题目与作答记录
 */
const express = require('express');
const router = express.Router();
const pool = require('../utils/db');
const { success, fail } = require('../utils/response');
const { auth } = require('../middleware/auth');
const { deletePaperCascade } = require('../utils/paperSync');
const { awardForSubmission, syncStudentBadges } = require('./badge');

// 仅允许教师/leader 访问
router.use(auth, (req, res, next) => {
  if (!['leader', 'teacher'].includes(req.user.role)) {
    return fail(res, '仅教师或课程组长可访问', 403);
  }
  next();
});

// 权限校验：teacher 仅能操作自己授课的课程
async function canAccessCourse(user, courseId) {
  if (user.role === 'leader') return true;
  const [c] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [courseId]);
  return c.length > 0 && c[0].teacher_id === user.id;
}

/**
 * GET /api/review/course-tree
 * 课程大类 → 课程小类（含授课教师名）树形结构
 */
router.get('/course-tree', async (req, res) => {
  try {
    let sql = `
      SELECT c.id, c.course_name, c.category_name, c.class_name, c.teacher_id, c.semester, u.name AS teacher_name
      FROM course c
      LEFT JOIN "user" u ON c.teacher_id = u.id
    `;
    const params = [];
    if (req.user.role === 'teacher') {
      sql += ' WHERE c.teacher_id = ?';
      params.push(req.user.id);
    }
    sql += ' ORDER BY c.category_name, c.id';
    const [rows] = await pool.query(sql, params);

    // 按大类分组
    const tree = [];
    const map = new Map();
    for (const r of rows) {
      const cat = r.category_name || '未分类';
      if (!map.has(cat)) {
        const node = { category: cat, courses: [] };
        map.set(cat, node);
        tree.push(node);
      }
      map.get(cat).courses.push({
        id: r.id,
        course_name: r.course_name,
        class_name: r.class_name,
        teacher_name: r.teacher_name || '',
        semester: r.semester || ''
      });
    }
    success(res, tree);
  } catch (err) {
    console.error(err);
    fail(res, '查询课程失败');
  }
});

/**
 * GET /api/review/classes?course_id=xx
 * 指定课程下的班级列表（去重）
 */
router.get('/classes', async (req, res) => {
  const { course_id } = req.query;
  if (!course_id) return fail(res, '请指定课程');
  try {
    if (!(await canAccessCourse(req.user, course_id))) return fail(res, '无权限', 403);
    const [rows] = await pool.query(
      `SELECT DISTINCT u.class_name
       FROM student_course sc
       JOIN "user" u ON sc.student_id = u.id
       WHERE sc.course_id = ? AND u.class_name IS NOT NULL AND u.class_name <> ''
       ORDER BY u.class_name`,
      [course_id]
    );
    success(res, rows.map(r => r.class_name));
  } catch (err) {
    console.error(err);
    fail(res, '查询班级失败');
  }
});

/**
 * GET /api/review/students?course_id=xx&class_name=xx
 * 指定课程（可叠加班级）下的学生列表
 */
router.get('/students', async (req, res) => {
  const { course_id, class_name } = req.query;
  if (!course_id) return fail(res, '请指定课程');
  try {
    if (!(await canAccessCourse(req.user, course_id))) return fail(res, '无权限', 403);
    let sql = `
      SELECT u.id, u.account, u.name, u.class_name
      FROM student_course sc
      JOIN "user" u ON sc.student_id = u.id
      WHERE sc.course_id = ?
    `;
    const params = [course_id];
    if (class_name) {
      sql += ' AND u.class_name = ?';
      params.push(class_name);
    }
    sql += ' ORDER BY u.class_name, u.account';
    const [rows] = await pool.query(sql, params);
    success(res, rows);
  } catch (err) {
    console.error(err);
    fail(res, '查询学生失败');
  }
});

/**
 * GET /api/review/records?course_id=xx&class_name=xx&student_id=xx&paper_type=xx
 * 学生作答记录列表（按课程/班级/学生/试卷类型筛选）
 */
router.get('/records', async (req, res) => {
  const { course_id, class_name, student_id, paper_type } = req.query;
  if (!course_id) return fail(res, '请指定课程');
  try {
    if (!(await canAccessCourse(req.user, course_id))) return fail(res, '无权限', 403);

    let sql = `
      SELECT spr.id AS record_id, spr.student_id, spr.score, spr.is_pass, spr.submit_time,
             spr.review_status, spr.confirmed_at,
             p.id AS paper_id, p.title AS paper_title, p.paper_type,
             u.name AS student_name, u.account AS student_account, u.class_name
      FROM student_paper_record spr
      JOIN paper p ON spr.paper_id = p.id
      JOIN "user" u ON spr.student_id = u.id
      WHERE p.course_id = ?
    `;
    const params = [course_id];
    if (class_name) { sql += ' AND u.class_name = ?'; params.push(class_name); }
    if (student_id) { sql += ' AND spr.student_id = ?'; params.push(student_id); }
    if (paper_type) { sql += ' AND p.paper_type = ?'; params.push(paper_type); }
    sql += ' ORDER BY spr.submit_time DESC';

    const [rows] = await pool.query(sql, params);
    success(res, rows);
  } catch (err) {
    console.error(err);
    fail(res, '查询作答记录失败');
  }
});

/**
 * PUT /api/review/record/:id/question-score
 * 教师/组长人工修正单题得分，总分、通过状态、终结考试资格与徽章同步更新
 * body: { question_id, score }
 */
router.put('/record/:id/question-score', async (req, res) => {
  const recordId = req.params.id;
  const { question_id } = req.body;
  const newScore = Number(req.body.score);

  try {
    const [records] = await pool.query(
      `SELECT spr.*, p.paper_type, p.course_id
       FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id
       WHERE spr.id = ?`,
      [recordId]
    );
    if (records.length === 0) return fail(res, '作答记录不存在');
    const rec = records[0];
    if (!(await canAccessCourse(req.user, rec.course_id))) return fail(res, '无权限', 403);
    if (!question_id || !Number.isFinite(newScore) || newScore < 0) return fail(res, '分数不合法');

    const [questions] = await pool.query(
      'SELECT * FROM question WHERE paper_id = ? ORDER BY id',
      [rec.paper_id]
    );
    const idx = questions.findIndex(q => Number(q.id) === Number(question_id));
    if (idx < 0) return fail(res, '题目不存在');
    const fullScore = Number(questions[idx].score) || 0;
    if (newScore > fullScore) return fail(res, `分数不能超过该题满分 ${fullScore} 分`);

    let feedback = {};
    try { feedback = JSON.parse(rec.ai_feedback || '{}') || {}; } catch (_) { feedback = {}; }
    let details = Array.isArray(feedback.score_details) ? feedback.score_details : [];
    details = questions.map((q, i) => {
      const d = details[i] || {};
      return {
        ...d,
        score: Number(d.score) || 0,
        comment: d.comment || d.feedback || ''
      };
    });

    details[idx].score = newScore;
    details[idx].is_correct = newScore >= fullScore;
    const mark = `教师人工改分：${newScore}/${fullScore}`;
    details[idx].comment = details[idx].comment ? `${details[idx].comment}；${mark}` : mark;

    const total = Math.round(details.reduce((sum, d) => sum + (Number(d.score) || 0), 0) * 100) / 100;
    // 与提交批阅保持一致：按试卷总分 60% 作为达标线
    const paperTotal = questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0);
    const isPass = total >= (paperTotal > 0 ? paperTotal * 0.6 : 60) ? 1 : 0;
    feedback.score_details = details;
    feedback.manual_adjusted = true;

    await pool.query(
      'UPDATE student_paper_record SET score = ?, is_pass = ?, ai_feedback = ? WHERE id = ?',
      [total, isPass, JSON.stringify(feedback), recordId]
    );

    // 先按最新总分重算资格/回收不成立徽章，再补发已达成的徽章
    const revoked = await syncAfterPaperInvalidated(
      rec.student_id, rec.paper_id, rec.course_id, rec.paper_type
    );
    const earned = await awardForSubmission(
      rec.student_id,
      { id: rec.paper_id, paper_type: rec.paper_type },
      total,
      isPass
    );

    const [perm] = await pool.query(
      'SELECT is_final_exam_unlock FROM student_course_permission WHERE student_id = ? AND course_id = ?',
      [rec.student_id, rec.course_id]
    );

    success(res, {
      record_id: Number(recordId),
      score: total,
      is_pass: isPass,
      unlocked: !!(perm.length && perm[0].is_final_exam_unlock === 1),
      revoked_badges: revoked,
      new_badges: earned
    }, '分数已修改，成绩与解锁状态已同步');
  } catch (err) {
    console.error(err);
    fail(res, '修改分数失败');
  }
});

/**
 * GET /api/review/record/:id
 * 单次作答详情：作答记录 + 试卷信息 + 题目（合并学生答案与 AI 批阅）
 */
router.get('/record/:id', async (req, res) => {
  const recordId = req.params.id;
  try {
    const [records] = await pool.query(
      `SELECT spr.*, p.title AS paper_title, p.paper_type, p.course_id,
              u.name AS student_name, u.account AS student_account, u.class_name
       FROM student_paper_record spr
       JOIN paper p ON spr.paper_id = p.id
       JOIN "user" u ON spr.student_id = u.id
       WHERE spr.id = ?`,
      [recordId]
    );
    if (records.length === 0) return fail(res, '作答记录不存在');
    const record = records[0];

    if (!(await canAccessCourse(req.user, record.course_id))) return fail(res, '无权限', 403);

    const [questions] = await pool.query(
      'SELECT * FROM question WHERE paper_id = ? ORDER BY id',
      [record.paper_id]
    );

    // 解析学生答案与 AI 反馈
    let studentAnswers = {};
    try { studentAnswers = JSON.parse(record.student_answers || '{}'); } catch (_) {}
    let aiFeedback = null;
    try { aiFeedback = JSON.parse(record.ai_feedback || 'null'); } catch (_) {}
    const scoreDetails = (aiFeedback && aiFeedback.score_details) || [];
    const allPoints = Array.isArray(aiFeedback?.points) ? aiFeedback.points : [];

    const merged = questions.map((q, idx) => ({
      id: q.id,
      question_type: q.question_type,
      difficulty: q.difficulty,
      title: q.title,
      option_a: q.option_a, option_b: q.option_b, option_c: q.option_c, option_d: q.option_d,
      answer: q.answer,
      analysis: q.analysis,
      score: q.score,
      student_answer: studentAnswers[q.id] ?? studentAnswers[String(q.id)] ?? '',
      // AI 批阅的逐题结果（若有）
      got_score: scoreDetails[idx]?.score ?? null,
      is_correct: scoreDetails[idx]?.is_correct ?? null,
      feedback: scoreDetails[idx]?.comment || scoreDetails[idx]?.feedback || '',
      // 要点清单：教师端按条核对、修改，学生端按条展示
      points: allPoints.filter(p => Number(p.question_id) === Number(q.id))
    }));

    const pointStats = { hit: 0, partial: 0, miss: 0 };
    allPoints.forEach(p => {
      if (pointStats[p.status] !== undefined) pointStats[p.status] += 1;
    });

    success(res, {
      record: {
        id: record.id,
        score: record.score,
        is_pass: record.is_pass,
        submit_time: record.submit_time,
        student_name: record.student_name,
        student_account: record.student_account,
        class_name: record.class_name,
        review_status: record.review_status || 'pending',
        confirmed_at: record.confirmed_at || null
      },
      paper: {
        id: record.paper_id,
        title: record.paper_title,
        paper_type: record.paper_type,
        course_id: record.course_id
      },
      questions: merged,
      points: allPoints,
      point_stats: pointStats,
      graded_by: aiFeedback?.graded_by || 'rule',
      summary: aiFeedback?.summary || '',
      weak_points: aiFeedback?.weak_knowledge_points || []
    });
  } catch (err) {
    console.error(err);
    fail(res, '查询作答详情失败');
  }
});

/**
 * 成绩作废后的数据链同步：
 * 1. 按剩余有效成绩（>=60 分）重算终结考试资格
 * 2. 回收由被打回试卷产生的徽章
 * 3. 学生重新作答达标后，提交接口会再次发放徽章
 */
async function syncAfterPaperInvalidated(studentId, paperId, courseId, paperType) {
  const [beforeRows] = await pool.query(
    'SELECT badge_code FROM student_badge WHERE student_id = ?',
    [studentId]
  );

  const removeBadge = async (code) => {
    await pool.query(
      'DELETE FROM student_badge WHERE student_id = ? AND badge_code = ? AND source_paper_id = ?',
      [studentId, code, paperId]
    );
  };

  // 剩余仍达标的摸底/补练卷（被打回记录已归零，不会被计入）
  const [passingRows] = await pool.query(
    `SELECT p.paper_type FROM student_paper_record spr
     JOIN paper p ON p.id = spr.paper_id
     WHERE spr.student_id = ? AND p.course_id = ?
       AND p.paper_type IN ('pre_test', 'practice') AND spr.score >= 60`,
    [studentId, courseId]
  );
  const stillUnlocked = passingRows.length > 0;

  if (stillUnlocked) {
    await pool.query(
      `INSERT INTO student_course_permission (student_id, course_id, is_final_exam_unlock, unlock_time)
       VALUES (?, ?, 1, NOW())
       ON CONFLICT (student_id, course_id) DO UPDATE SET
         unlock_time = CASE WHEN student_course_permission.is_final_exam_unlock = 1 THEN student_course_permission.unlock_time ELSE NOW() END,
         is_final_exam_unlock = 1`,
      [studentId, courseId]
    );
  } else {
    await pool.query(
      `INSERT INTO student_course_permission (student_id, course_id, is_final_exam_unlock, unlock_time)
       VALUES (?, ?, 0, NULL)
       ON CONFLICT (student_id, course_id) DO UPDATE SET is_final_exam_unlock = 0, unlock_time = NULL`,
      [studentId, courseId]
    );
    await removeBadge('final_unlock');
  }

  if (paperType === 'pre_test') {
    const [otherPre] = await pool.query(
      `SELECT spr.id FROM student_paper_record spr
       JOIN paper p ON p.id = spr.paper_id
       WHERE spr.student_id = ? AND p.course_id = ? AND p.paper_type = 'pre_test' AND spr.score >= 60
       LIMIT 1`,
      [studentId, courseId]
    );
    if (otherPre.length === 0) await removeBadge('pre_test_pass');
  }

  if (paperType === 'final_test') {
    const [otherFinal] = await pool.query(
      `SELECT spr.id FROM student_paper_record spr
       JOIN paper p ON p.id = spr.paper_id
       WHERE spr.student_id = ? AND p.course_id = ? AND p.paper_type = 'final_test' AND spr.score >= 60
       LIMIT 1`,
      [studentId, courseId]
    );
    if (otherFinal.length === 0) await removeBadge('final_pass');
  }

  if (paperType === 'daily_practice') {
    const [statRows] = await pool.query(
      `SELECT COUNT(*) AS cnt, COALESCE(MAX(spr.score), 0) AS best
       FROM student_paper_record spr JOIN paper p ON p.id = spr.paper_id
       WHERE spr.student_id = ? AND p.paper_type = 'daily_practice' AND spr.score > 0`,
      [studentId]
    );
    const { cnt, best } = statRows[0];
    if (cnt < 1) await removeBadge('first_practice');
    if (cnt < 3) await removeBadge('practice_3');
    if (cnt < 10) await removeBadge('practice_10');
    if (best < 90) await removeBadge('practice_excellent');
    if (best < 100) await removeBadge('practice_perfect');
  }

  // 最终以学生全局有效数据为准统一核对：撤销不再成立的徽章，补发仍成立的徽章
  // （可覆盖 source_paper_id 为空或指向其他试卷的历史徽章记录）
  await syncStudentBadges(studentId);

  const [afterRows] = await pool.query(
    'SELECT badge_code FROM student_badge WHERE student_id = ?',
    [studentId]
  );
  const afterSet = new Set(afterRows.map(r => r.badge_code));
  return beforeRows.map(r => r.badge_code).filter(code => !afterSet.has(code));
}

/**
 * POST /api/review/redo/:recordId
 * 打回重做：保留作答记录但分数归零、清空作答内容与批阅反馈，学生端显示 0 分并可重新作答
 * 适用所有试卷类型；同时收回该卷带来的终结考试资格与徽章
 */
router.post('/redo/:recordId', async (req, res) => {
  const recordId = req.params.recordId;
  try {
    const [records] = await pool.query(
      `SELECT spr.id, spr.student_id, spr.paper_id, p.course_id, p.title, p.paper_type
       FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id
       WHERE spr.id = ?`,
      [recordId]
    );
    if (records.length === 0) return fail(res, '作答记录不存在');
    const rec = records[0];
    if (!(await canAccessCourse(req.user, rec.course_id))) return fail(res, '无权限', 403);

    // 分数归零 + 清空作答与反馈，并把核验状态退回待核验，使该成绩不再计入统计
    await pool.query(
      `UPDATE student_paper_record 
       SET score = 0, is_pass = 0, student_answers = NULL, ai_feedback = NULL,
           review_status = 'pending', confirmed_at = NULL, confirmed_by = NULL
       WHERE id = ?`,
      [recordId]
    );

    // 同步终结考试资格与徽章，保证整条数据链一致
    const revoked = await syncAfterPaperInvalidated(
      rec.student_id, rec.paper_id, rec.course_id, rec.paper_type
    );

    success(res, {
      record_id: Number(recordId),
      paper_id: rec.paper_id,
      student_id: rec.student_id,
      revoked_badges: revoked
    }, '已打回：成绩已清零并退回待核验，学生可重新作答');
  } catch (err) {
    console.error(err);
    fail(res, '打回重做失败');
  }
});

/**
 * DELETE /api/review/paper/:paperId
 * 彻底删除试卷（含所有题目 + 所有学生作答记录），不留任何数据
 * 仅允许 daily_practice（考前练习）/ practice（AI定向补练）类型
 */
router.delete('/paper/:paperId', auth, async (req, res) => {
  const paperId = req.params.paperId;
  try {
    const [papers] = await pool.query('SELECT * FROM paper WHERE id = ?', [paperId]);
    if (papers.length === 0) return fail(res, '试卷不存在');
    const paper = papers[0];

    if (req.user.role !== 'leader' && req.user.role !== 'teacher') {
      return fail(res, '无权限', 403);
    }
    if (!['daily_practice', 'practice'].includes(paper.paper_type)) {
      return fail(res, '仅考前练习或 AI 定向补练卷允许彻底删除', 403);
    }
    if (!(await canAccessCourse(req.user, paper.course_id))) return fail(res, '无权限', 403);

    const result = await deletePaperCascade(paperId);
    success(res, { paper_id: paperId, affected_students: result ? result.studentIds.length : 0 }, '试卷已彻底删除');
  } catch (err) {
    console.error(err);
    fail(res, '彻底删除失败');
  }
});

/** 按要点重算逐题得分与总分：每题得分 = 该题要点得分之和（不超过该题满分） */
function recomputeByPoints(questions, baseDetails, points) {
  const details = questions.map((q, i) => {
    const full = Number(q.score) || 0;
    const own = points.filter(p => Number(p.question_id) === Number(q.id));
    const sum = own.reduce((acc, p) => acc + (Number(p.got_score) || 0), 0);
    const score = Math.max(0, Math.min(Math.round(sum * 10) / 10, full));
    return {
      ...(baseDetails[i] || {}),
      question_id: q.id,
      question_type: q.question_type,
      max_score: full,
      score,
      is_correct: score >= full
    };
  });
  const total = Math.round(details.reduce((acc, d) => acc + (Number(d.score) || 0), 0) * 10) / 10;
  return { details, total };
}

/**
 * PUT /api/review/record/:id/points
 * 教师核对要点后保存：可逐条修改得分与命中状态，系统按要点重算题目得分与总分
 * body: { points: [{ question_id, index, got_score, status }] }
 */
router.put('/record/:id/points', async (req, res) => {
  const recordId = req.params.id;
  const input = Array.isArray(req.body?.points) ? req.body.points : null;
  if (!input) return fail(res, '参数不完整');

  try {
    const [records] = await pool.query(
      `SELECT spr.*, p.paper_type, p.course_id
       FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id
       WHERE spr.id = ?`,
      [recordId]
    );
    if (records.length === 0) return fail(res, '作答记录不存在');
    const rec = records[0];
    if (!(await canAccessCourse(req.user, rec.course_id))) return fail(res, '无权限', 403);

    const [questions] = await pool.query('SELECT * FROM question WHERE paper_id = ? ORDER BY id', [rec.paper_id]);
    const maxById = {};
    questions.forEach(q => { maxById[q.id] = Number(q.score) || 0; });

    let feedback = {};
    try { feedback = JSON.parse(rec.ai_feedback || '{}') || {}; } catch (_) { feedback = {}; }
    const oldPoints = Array.isArray(feedback.points) ? feedback.points : [];

    const points = oldPoints.map(p => {
      const incoming = input.find(x =>
        Number(x.question_id) === Number(p.question_id) && Number(x.index) === Number(p.index)
      );
      if (!incoming) return p;
      const full = Math.min(Number(p.full_score) || maxById[p.question_id] || 0, maxById[p.question_id] || 0);
      const got = Math.max(0, Math.min(Number(incoming.got_score) || 0, full));
      const status = got >= full ? 'hit' : got > 0 ? 'partial' : 'miss';
      return { ...p, got_score: Math.round(got * 10) / 10, status, edited_by_teacher: true };
    });

    const { details, total } = recomputeByPoints(questions, feedback.score_details || [], points);
    const paperTotal = questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0);
    const isPass = total >= (paperTotal > 0 ? paperTotal * 0.6 : 60) ? 1 : 0;

    const nextFeedback = {
      ...feedback,
      points,
      score_details: details,
      manual_adjusted: true,
      points_reviewed_at: new Date().toISOString()
    };

    await pool.query(
      'UPDATE student_paper_record SET score = ?, is_pass = ?, ai_feedback = ? WHERE id = ?',
      [total, isPass, JSON.stringify(nextFeedback), recordId]
    );

    const stats = { hit: 0, partial: 0, miss: 0 };
    points.forEach(p => { if (stats[p.status] !== undefined) stats[p.status] += 1; });

    success(res, {
      record_id: Number(recordId),
      score: total,
      is_pass: isPass,
      review_status: rec.review_status || 'pending',
      points,
      point_stats: stats
    }, '要点已保存，核验成绩后才计入统计');
  } catch (err) {
    console.error(err);
    fail(res, '保存要点失败');
  }
});

/**
 * POST /api/review/record/:id/confirm
 * 核验成绩：教师核对完成后写入正式成绩，参与统计与徽章、考试资格判定
 */
router.post('/record/:id/confirm', async (req, res) => {
  const recordId = req.params.id;
  try {
    const [records] = await pool.query(
      `SELECT spr.*, p.paper_type, p.course_id
       FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id
       WHERE spr.id = ?`,
      [recordId]
    );
    if (records.length === 0) return fail(res, '作答记录不存在');
    const rec = records[0];
    if (!(await canAccessCourse(req.user, rec.course_id))) return fail(res, '无权限', 403);

    let feedback = {};
    try { feedback = JSON.parse(rec.ai_feedback || '{}') || {}; } catch (_) { feedback = {}; }

    // 已核验的答卷不重复处理，直接给出明确提示
    if (rec.review_status === 'confirmed') {
      return success(res, {
        record_id: Number(recordId),
        score: Number(rec.score) || 0,
        is_pass: rec.is_pass,
        review_status: 'confirmed',
        already: true,
        revoked_badges: [],
        new_badges: []
      }, '该答卷已完成核验，成绩已生效，无需重复操作');
    }

    if (!Array.isArray(feedback.points) || feedback.points.length === 0) {
      return fail(res, '该答卷还没有要点批阅结果，无法核验');
    }

    await pool.query(
      `UPDATE student_paper_record
       SET review_status = 'confirmed', confirmed_at = NOW(), confirmed_by = ?
       WHERE id = ?`,
      [req.user.id, recordId]
    );

    // 确认后重新核对徽章与考试资格（教师可能已调整分数）
    const revoked = await syncAfterPaperInvalidated(
      rec.student_id, rec.paper_id, rec.course_id, rec.paper_type
    );
    const earned = await awardForSubmission(
      rec.student_id,
      { id: rec.paper_id, paper_type: rec.paper_type },
      Number(rec.score) || 0,
      rec.is_pass === 1
    );

    success(res, {
      record_id: Number(recordId),
      score: Number(rec.score) || 0,
      is_pass: rec.is_pass,
      review_status: 'confirmed',
      revoked_badges: revoked,
      new_badges: earned
    }, '已完成核验，成绩已生效并计入统计');
  } catch (err) {
    console.error(err);
    fail(res, '核验失败');
  }
});

/**
 * POST /api/review/records/confirm-batch
 * 批量核验：把选中的待核验答卷一次性置为已生效
 * body: { record_ids: number[] }
 */
router.post('/records/confirm-batch', async (req, res) => {
  const ids = Array.isArray(req.body?.record_ids)
    ? [...new Set(req.body.record_ids.map(Number).filter(n => Number.isInteger(n) && n > 0))]
    : [];
  if (!ids.length) return fail(res, '请选择要核验的答卷');

  const result = { confirmed_count: 0, already_count: 0, denied_count: 0, skipped: [] };
  try {
    for (const id of ids) {
      const [records] = await pool.query(
        `SELECT spr.*, p.paper_type, p.course_id
         FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id
         WHERE spr.id = ?`,
        [id]
      );
      if (records.length === 0) {
        result.skipped.push({ record_id: id, reason: '答卷不存在' });
        continue;
      }
      const rec = records[0];
      if (!(await canAccessCourse(req.user, rec.course_id))) {
        result.denied_count += 1;
        continue;
      }
      if (rec.review_status === 'confirmed') {
        result.already_count += 1;
        continue;
      }

      let feedback = {};
      try { feedback = JSON.parse(rec.ai_feedback || '{}') || {}; } catch (_) { feedback = {}; }
      if (!Array.isArray(feedback.points) || feedback.points.length === 0) {
        result.skipped.push({ record_id: id, reason: '尚无评分要点' });
        continue;
      }

      await pool.query(
        `UPDATE student_paper_record
         SET review_status = 'confirmed', confirmed_at = NOW(), confirmed_by = ?
         WHERE id = ?`,
        [req.user.id, id]
      );
      await syncAfterPaperInvalidated(rec.student_id, rec.paper_id, rec.course_id, rec.paper_type);
      await awardForSubmission(
        rec.student_id,
        { id: rec.paper_id, paper_type: rec.paper_type },
        Number(rec.score) || 0,
        rec.is_pass === 1
      );
      result.confirmed_count += 1;
    }

    let msg;
    if (result.confirmed_count > 0) {
      msg = `已核验 ${result.confirmed_count} 份答卷`;
      if (result.already_count) msg += `，${result.already_count} 份此前已生效`;
      if (result.skipped.length) msg += `，${result.skipped.length} 份因缺少要点跳过`;
    } else if (result.already_count > 0) {
      msg = '所选答卷均已完成核验，无需重复操作';
    } else {
      msg = '没有可核验的答卷';
    }
    success(res, result, msg);
  } catch (err) {
    console.error(err);
    fail(res, '批量核验失败');
  }
});

/**
 * POST /api/review/record/:id/ai-review
 * 重新调用模型生成要点（教师对 AI 结论不满意时可重跑），不改变确认状态
 */
router.post('/record/:id/ai-review', async (req, res) => {
  const recordId = req.params.id;
  try {
    const [records] = await pool.query(
      `SELECT spr.*, p.paper_type, p.course_id
       FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id
       WHERE spr.id = ?`,
      [recordId]
    );
    if (records.length === 0) return fail(res, '作答记录不存在');
    const rec = records[0];
    if (!(await canAccessCourse(req.user, rec.course_id))) return fail(res, '无权限', 403);

    const [questions] = await pool.query('SELECT * FROM question WHERE paper_id = ? ORDER BY id', [rec.paper_id]);
    let answers = {};
    try { answers = JSON.parse(rec.student_answers || '{}') || {}; } catch (_) {}

    const paperForGrade = {
      type: rec.paper_type,
      questions: questions.map(q => ({
        id: q.id, type: q.question_type, question_type: q.question_type, title: q.title,
        options: [q.option_a, q.option_b, q.option_c, q.option_d].filter(Boolean),
        answer: q.answer, score: q.score, analysis: q.analysis
      }))
    };

    const { gradePaperDetailed } = require('../agents/doubao');
    const result = await gradePaperDetailed(paperForGrade, answers);

    let feedback = {};
    try { feedback = JSON.parse(rec.ai_feedback || '{}') || {}; } catch (_) { feedback = {}; }
    const nextFeedback = {
      ...feedback,
      ...result,
      manual_adjusted: false,
      points_regenerated_at: new Date().toISOString()
    };

    const paperTotal = questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0);
    const isPass = Number(result.total_score) >= (paperTotal > 0 ? paperTotal * 0.6 : 60) ? 1 : 0;

    await pool.query(
      'UPDATE student_paper_record SET score = ?, is_pass = ?, ai_feedback = ? WHERE id = ?',
      [result.total_score, isPass, JSON.stringify(nextFeedback), recordId]
    );

    success(res, {
      record_id: Number(recordId),
      score: result.total_score,
      is_pass: isPass,
      points: result.points || [],
      graded_by: result.graded_by,
      summary: result.summary || ''
    }, 'AI 已重新生成要点，请核对后核验成绩');
  } catch (err) {
    console.error(err);
    fail(res, 'AI 重新批阅失败');
  }
});

/**
 * GET /api/review/record/:id/reviewer-sessions
 * 查看该答卷下学生的 AI 考官复盘记录（教师看自己学生，组长看全部）
 */
router.get('/record/:id/reviewer-sessions', async (req, res) => {
  const recordId = req.params.id;
  try {
    const [records] = await pool.query(
      `SELECT spr.student_id, p.course_id, u.name AS student_name
       FROM student_paper_record spr
       JOIN paper p ON spr.paper_id = p.id
       JOIN "user" u ON spr.student_id = u.id
       WHERE spr.id = ?`,
      [recordId]
    );
    if (records.length === 0) return fail(res, '作答记录不存在');
    const rec = records[0];
    if (!(await canAccessCourse(req.user, rec.course_id))) return fail(res, '无权限', 403);

    const [sessions] = await pool.query(
      `SELECT id, title, create_time, updated_at, conclusion
       FROM chat_conversation
       WHERE record_id = ? AND session_type = 'reviewer'
       ORDER BY updated_at DESC`,
      [recordId]
    );

    const result = [];
    for (const s of sessions) {
      let conclusion = null;
      try { conclusion = s.conclusion ? JSON.parse(s.conclusion) : null; } catch (_) {}
      const [messages] = await pool.query(
        `SELECT id, role, message, judgement, round_no, create_time
         FROM chat_record WHERE conversation_id = ? ORDER BY id`,
        [s.id]
      );
      result.push({
        id: s.id,
        title: s.title,
        create_time: s.create_time,
        updated_at: s.updated_at,
        conclusion,
        student_name: rec.student_name,
        messages: messages.map(m => ({
          id: m.id,
          role: m.role,
          content: m.message,
          judgement: m.judgement || null,
          round_no: m.round_no || 0
        }))
      });
    }

    success(res, { student_name: rec.student_name, sessions: result });
  } catch (err) {
    console.error(err);
    fail(res, '查询复盘记录失败');
  }
});

module.exports = router;
