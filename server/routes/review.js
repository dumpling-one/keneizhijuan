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
      feedback: scoreDetails[idx]?.comment || scoreDetails[idx]?.feedback || ''
    }));

    success(res, {
      record: {
        id: record.id,
        score: record.score,
        is_pass: record.is_pass,
        submit_time: record.submit_time,
        student_name: record.student_name,
        student_account: record.student_account,
        class_name: record.class_name
      },
      paper: {
        id: record.paper_id,
        title: record.paper_title,
        paper_type: record.paper_type,
        course_id: record.course_id
      },
      questions: merged,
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

    // 分数归零 + 清空作答与反馈，保留记录让学生端可见"0 分待重做"
    await pool.query(
      `UPDATE student_paper_record 
       SET score = 0, is_pass = 0, student_answers = NULL, ai_feedback = NULL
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
    }, '已打回，分数已归零，学生可重新作答');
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

module.exports = router;
