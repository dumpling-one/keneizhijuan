/**
 * 学情接口 + 权限接口 + 答疑接口
 */
const express = require('express');
const router = express.Router();
const pool = require('../utils/db');
const { success, fail } = require('../utils/response');
const fs = require('fs');
const path = require('path');
const { auth } = require('../middleware/auth');
const { answerQuestion } = require('../agents/doubao');
const { extractText } = require('../utils/fileText');
const { readFile } = require('../utils/storage');

// ========== 权限接口 ==========

/**
 * GET /api/permission/final-exam?course_id=xx
 * 查询学生终结考试解锁权限
 */
router.get('/permission/final-exam', auth, async (req, res) => {
  const { course_id } = req.query;
  try {
    const [rows] = await pool.query(
      `SELECT spe.*, c.course_name
       FROM student_course_permission spe
       JOIN course c ON spe.course_id = c.id
       WHERE spe.student_id = ? ${course_id ? 'AND spe.course_id = ' + pool.escape(course_id) : ''}`,
      [req.user.id]
    );
    success(res, rows);
  } catch (err) {
    fail(res, '查询失败');
  }
});

// ========== 学情接口 ==========

/**
 * 统一拼接首页统计与名单查询的课程范围条件
 * 教师只看自己所授课程；leader 可按授课教师再筛选
 */
function buildScope(user, filters = {}) {
  const where = [];
  const params = [];
  if (user.role === 'teacher') {
    where.push('c.teacher_id = ?');
    params.push(user.id);
  } else if (filters.teacher_id) {
    where.push('c.teacher_id = ?');
    params.push(filters.teacher_id);
  }
  if (filters.course_id) { where.push('c.id = ?'); params.push(filters.course_id); }
  if (filters.semester) { where.push('c.semester = ?'); params.push(filters.semester); }
  if (filters.class_name) { where.push('u.class_name = ?'); params.push(filters.class_name); }
  return { clause: where.length ? ` AND ${where.join(' AND ')}` : '', params };
}

// 最近一次摸底未满 60 分的学生（按学生 + 课程取最新一条）
async function queryFailStudents(user, filters = {}) {
  const { clause, params } = buildScope(user, filters);
  const [rows] = await pool.query(`
    SELECT u.id AS student_id, u.name AS student_name, u.account, u.class_name,
           c.id AS course_id, c.course_name, c.semester,
           tu.name AS teacher_name,
           spr.score, spr.submit_time, p.title AS paper_title
    FROM student_paper_record spr
    JOIN paper p ON p.id = spr.paper_id
    JOIN course c ON c.id = p.course_id
    JOIN "user" u ON u.id = spr.student_id
    LEFT JOIN "user" tu ON tu.id = c.teacher_id
    WHERE p.paper_type = 'pre_test' AND spr.score < 60
      AND spr.review_status = 'confirmed'
      AND spr.id = (
        SELECT spr2.id FROM student_paper_record spr2
        JOIN paper p2 ON p2.id = spr2.paper_id
        WHERE spr2.student_id = spr.student_id AND p2.course_id = c.id
          AND p2.paper_type = 'pre_test' AND spr2.review_status = 'confirmed'
        ORDER BY spr2.submit_time DESC, spr2.id DESC LIMIT 1
      )
      ${clause}
    ORDER BY spr.score ASC, u.class_name, u.name
  `, params);
  return rows;
}

// 尚未解锁终结考试的 学生 + 课程
async function queryUnlockStudents(user, filters = {}) {
  const { clause, params } = buildScope(user, filters);
  const [rows] = await pool.query(`
    SELECT u.id AS student_id, u.name AS student_name, u.account, u.class_name,
           c.id AS course_id, c.course_name, c.semester, tu.name AS teacher_name
    FROM student_course sc
    JOIN course c ON c.id = sc.course_id
    JOIN "user" u ON u.id = sc.student_id
    LEFT JOIN "user" tu ON tu.id = c.teacher_id
    LEFT JOIN student_course_permission spe
      ON spe.student_id = sc.student_id AND spe.course_id = sc.course_id
    WHERE (spe.is_final_exam_unlock IS NULL OR spe.is_final_exam_unlock = 0)
      ${clause}
    ORDER BY u.class_name, u.name
  `, params);
  return rows;
}

/**
 * GET /api/stats/dashboard
 * 首页数据看板（按权限隔离）
 */
router.get('/stats/dashboard', auth, async (req, res) => {
  try {
    const scope = buildScope(req.user);

    // 加入课程人数（去重学生）
    const [joinRows] = await pool.query(`
      SELECT COUNT(DISTINCT sc.student_id) AS cnt
      FROM student_course sc
      JOIN course c ON c.id = sc.course_id
      JOIN "user" u ON u.id = sc.student_id
      WHERE 1 = 1 ${scope.clause}
    `, scope.params);

    // 不及格 / 未解锁名单（人数与弹窗名单保持一致口径）
    const [failRows, unlockRows] = await Promise.all([
      queryFailStudents(req.user),
      queryUnlockStudents(req.user)
    ]);

    // 终结性考试平均分
    const [finalAvg] = await pool.query(`
      SELECT AVG(spr.score) AS avg_score
      FROM student_paper_record spr
      JOIN paper p ON p.id = spr.paper_id
      JOIN course c ON c.id = p.course_id
      WHERE p.paper_type = 'final_test' AND spr.review_status = 'confirmed' ${scope.clause}
    `, scope.params);

    success(res, {
      join_count: joinRows[0].cnt || 0,
      fail_count: new Set(failRows.map(r => r.student_id)).size,
      unlock_count: new Set(unlockRows.map(r => r.student_id)).size,
      final_avg: Number(Number(finalAvg[0].avg_score || 0).toFixed(1)),
      student_count: joinRows[0].cnt || 0
    });
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * GET /api/stats/trend?days=7
 * 近 N 天作答趋势：提交次数 + 平均得分率（按权限范围）
 */
router.get('/stats/trend', auth, async (req, res) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 7, 1), 30);
    const scope = buildScope(req.user);
    const [rows] = await pool.query(`
      SELECT to_char(d.day, 'MM-DD') AS label,
             to_char(d.day, 'YYYY-MM-DD') AS date,
             COUNT(spr.id)::int AS submissions,
             COALESCE(ROUND(AVG(
               CASE WHEN qs.total > 0 THEN spr.score / qs.total * 100 END
             ), 1), 0) AS avg_rate
      FROM generate_series(CURRENT_DATE - (?::int - 1), CURRENT_DATE, interval '1 day') AS d(day)
      LEFT JOIN student_paper_record spr ON spr.submit_time::date = d.day::date AND spr.review_status = 'confirmed'
      LEFT JOIN paper p ON p.id = spr.paper_id
      LEFT JOIN (SELECT paper_id, SUM(score) AS total FROM question GROUP BY paper_id) qs
        ON qs.paper_id = p.id
      LEFT JOIN course c ON c.id = p.course_id${scope.clause}
      GROUP BY d.day
      ORDER BY d.day
    `, [days, ...scope.params]);
    success(res, rows);
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * GET /api/stats/insight?type=fail|unlock
 * 首页统计卡片下钻名单（leader）
 * 支持 course_id / teacher_id / semester / class_name 过滤
 */
router.get('/stats/insight', auth, async (req, res) => {
  const { type, course_id, teacher_id, semester, class_name } = req.query;
  if (!['fail', 'unlock'].includes(type)) return fail(res, '参数不合法');
  try {
    const filters = {
      course_id: course_id || undefined,
      teacher_id: teacher_id || undefined,
      semester: semester || undefined,
      class_name: class_name || undefined
    };
    const list = type === 'fail'
      ? await queryFailStudents(req.user, filters)
      : await queryUnlockStudents(req.user, filters);
    success(res, {
      type,
      total: list.length,
      student_count: new Set(list.map(r => r.student_id)).size,
      list
    });
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * GET /api/stats/class?course_id=xx
 * 班级学情总览
 */
router.get('/stats/class', auth, async (req, res) => {
  const { course_id, class_name } = req.query;
  if (!course_id) return fail(res, '请指定课程');

  try {
    if (req.user.role === 'teacher') {
      const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [course_id]);
      if (courses.length === 0 || courses[0].teacher_id !== req.user.id) return fail(res, '无权限');
    }

    // 学生列表及成绩
    const studentParams = [course_id];
    let studentSql = `
      SELECT u.id, u.account, u.name, u.class_name,
             spe.is_final_exam_unlock
      FROM student_course sc
      JOIN "user" u ON sc.student_id = u.id
      LEFT JOIN student_course_permission spe ON sc.student_id = spe.student_id AND sc.course_id = spe.course_id
      WHERE sc.course_id = ?
    `;
    if (class_name) {
      studentSql += ' AND u.class_name = ?';
      studentParams.push(class_name);
    }
    studentSql += ' ORDER BY u.name';
    const [students] = await pool.query(studentSql, studentParams);

    // 获取每个学生的摸底/终结成绩
    for (const s of students) {
      const [preTest] = await pool.query(`
        SELECT spr.score FROM student_paper_record spr
        JOIN paper p ON spr.paper_id = p.id
        WHERE spr.student_id = ? AND p.course_id = ? AND p.paper_type = 'pre_test'
          AND spr.review_status = 'confirmed'
        ORDER BY spr.submit_time DESC LIMIT 1
      `, [s.id, course_id]);
      s.pre_test_score = preTest[0]?.score || null;

      const [finalTest] = await pool.query(`
        SELECT spr.score FROM student_paper_record spr
        JOIN paper p ON spr.paper_id = p.id
        WHERE spr.student_id = ? AND p.course_id = ? AND p.paper_type = 'final_test'
          AND spr.review_status = 'confirmed'
        ORDER BY spr.submit_time DESC LIMIT 1
      `, [s.id, course_id]);
      s.final_test_score = finalTest[0]?.score || null;

      const [practiceScores] = await pool.query(`
        SELECT spr.score FROM student_paper_record spr
        JOIN paper p ON spr.paper_id = p.id
        WHERE spr.student_id = ? AND p.course_id = ? AND p.paper_type = 'practice'
          AND spr.review_status = 'confirmed'
        ORDER BY spr.submit_time ASC
      `, [s.id, course_id]);
      s.practice_scores = practiceScores.map(p => p.score);
      s.practice_count = s.practice_scores.length;
      // practice_scores 按提交时间升序，末位即最近一次补练分，供班级学情"最近补练分"列使用
      s.last_practice_score = s.practice_scores.length ? s.practice_scores[s.practice_scores.length - 1] : null;

      // 考前练习次数（daily_practice）
      const [dailyCnt] = await pool.query(`
        SELECT COUNT(*) AS cnt FROM student_paper_record spr
        JOIN paper p ON spr.paper_id = p.id
        WHERE spr.student_id = ? AND p.course_id = ? AND p.paper_type = 'daily_practice'
          AND spr.review_status = 'confirmed'
      `, [s.id, course_id]);
      s.daily_practice_count = Number(dailyCnt[0]?.cnt || 0);

      // 最近一次有记录作答耗时的试卷（教师发布时设置了作答时长）
      const [durationRows] = await pool.query(`
        SELECT spr.duration_seconds FROM student_paper_record spr
        JOIN paper p ON spr.paper_id = p.id
        WHERE spr.student_id = ? AND p.course_id = ?
          AND spr.duration_seconds IS NOT NULL
        ORDER BY spr.submit_time DESC LIMIT 1
      `, [s.id, course_id]);
      s.answer_duration_seconds = durationRows.length ? durationRows[0].duration_seconds : null;
    }

    // 薄弱知识点统计（必须限定知识点所属课程，避免学生选了多门课时串入其他课程的知识点）
    const weakParams = [course_id, course_id];
    let weakSql = `
      SELECT kp.name,
             SUM(km.wrong_count) AS error_count,
             COUNT(DISTINCT km.student_id) AS student_count
      FROM knowledge_master km
      JOIN knowledge_point kp ON km.knowledge_point_id = kp.id
      WHERE km.student_id IN (SELECT student_id FROM student_course WHERE course_id = ?)
        AND kp.course_id = ?
        AND km.wrong_count > 0
    `;
    if (class_name) {
      weakSql += ' AND km.student_id IN (SELECT id FROM "user" WHERE class_name = ?)';
      weakParams.push(class_name);
    }
    weakSql += ' GROUP BY kp.id, kp.name ORDER BY error_count DESC LIMIT 10';
    const [weakKps] = await pool.query(weakSql, weakParams);

    success(res, { students, weak_knowledge_points: weakKps });
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * GET /api/stats/student/:id?course_id=xx
 * 学生个人学情详情
 */
router.get('/stats/student/:id', auth, async (req, res) => {
  const { course_id } = req.query;
  const studentId = req.params.id;

  try {
    // 权限检查
    if (req.user.role === 'teacher') {
      const [joined] = await pool.query(`
        SELECT 1 FROM student_course sc
        JOIN course c ON sc.course_id = c.id
        WHERE sc.student_id = ? ${course_id ? 'AND sc.course_id = ' + pool.escape(course_id) : ''}
          AND c.teacher_id = ?
      `, [studentId, req.user.id]);
      if (joined.length === 0) return fail(res, '无权限查看该学生');
    } else if (req.user.role === 'student' && req.user.id !== parseInt(studentId)) {
      return fail(res, '只能查看自己的学情');
    }

    const [users] = await pool.query('SELECT id, account, name FROM "user" WHERE id = ?', [studentId]);
    if (users.length === 0) return fail(res, '学生不存在');

    // 所有答卷
    let recordSql = `
      SELECT spr.*, p.title, p.paper_type, p.course_id
      FROM student_paper_record spr
      JOIN paper p ON spr.paper_id = p.id
      WHERE spr.student_id = ?
    `;
    const params = [studentId];
    if (course_id) { recordSql += ' AND p.course_id = ?'; params.push(course_id); }
    recordSql += ' ORDER BY spr.submit_time DESC';
    const [records] = await pool.query(recordSql, params);

    // 薄弱知识点（按累计错误次数排序，只取真正错过的）
    const [weakKps] = await pool.query(`
      SELECT kp.name,
             SUM(km.wrong_count) AS error_count,
             SUM(km.practice_count) AS practice_count
      FROM knowledge_master km
      JOIN knowledge_point kp ON km.knowledge_point_id = kp.id
      WHERE km.student_id = ? AND km.wrong_count > 0
      GROUP BY kp.id, kp.name
      ORDER BY error_count DESC LIMIT 10
    `, [studentId]);

    success(res, {
      student: users[0],
      records,
      weak_knowledge_points: weakKps
    });
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * GET /api/stats/ranking?course_id=xx&paper_type=xx&class_name=xx
 * 成绩排名
 */
router.get('/stats/ranking', auth, async (req, res) => {
  const { course_id, paper_type, class_name } = req.query;
  if (!course_id) return fail(res, '请指定课程');

  try {
    if (req.user.role === 'teacher') {
      const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [course_id]);
      if (courses.length === 0 || courses[0].teacher_id !== req.user.id) return fail(res, '无权限');
    }

    let sql = `
      SELECT ROW_NUMBER() OVER (ORDER BY t.score DESC, t.submit_time ASC) AS rank_num, t.* FROM (
        SELECT spr.score, u.id AS student_id, u.name AS student_name, u.account,
               p.title AS paper_title, p.paper_type, spr.submit_time
        FROM student_paper_record spr
        JOIN paper p ON spr.paper_id = p.id
        JOIN "user" u ON spr.student_id = u.id
        WHERE p.course_id = ?
          AND spr.review_status = 'confirmed'
    `;
    const params = [course_id];
    if (paper_type) { sql += ' AND p.paper_type = ?'; params.push(paper_type); }
    else { sql += " AND p.paper_type <> 'daily_practice'"; } // 考前练习不计入成绩排名
    if (class_name) { sql += ' AND u.class_name = ?'; params.push(class_name); }

    // 每个学生取最新一次
    sql += `
        AND spr.id = (
          SELECT spr2.id FROM student_paper_record spr2
          JOIN paper p2 ON spr2.paper_id = p2.id
          WHERE spr2.student_id = spr.student_id AND p2.course_id = p.course_id
            ${paper_type ? 'AND p2.paper_type = ' + pool.escape(paper_type) : "AND p2.paper_type <> 'daily_practice'"}
          ORDER BY spr2.submit_time DESC LIMIT 1
        )
    `;
    sql += ` ORDER BY spr.score DESC, spr.submit_time ASC
      ) t
    `;

    const [rows] = await pool.query(sql, params);
    success(res, rows);
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

// ========== 智学小卷答疑接口（会话记忆仅保留 7 天） ==========

const CHAT_RETENTION_DAYS = 7;

/** 清理当前学生超过 7 天的消息，以及 7 天未活跃的会话 */
async function purgeExpiredChat(studentId) {
  // 单条提问/回答满 7 天后从记忆中移除
  await pool.query(
    `DELETE FROM chat_record
     WHERE student_id = ? AND create_time < (NOW() - INTERVAL '${CHAT_RETENTION_DAYS} days')`,
    [studentId]
  );

  // 超过 7 天没有新消息的会话整体清除
  const [expired] = await pool.query(
    `SELECT id FROM chat_conversation
     WHERE student_id = ? AND updated_at < (NOW() - INTERVAL '${CHAT_RETENTION_DAYS} days')`,
    [studentId]
  );
  if (!expired.length) return;
  const ids = expired.map(e => e.id);
  const placeholders = ids.map(() => '?').join(',');
  await pool.query(`DELETE FROM chat_record WHERE conversation_id IN (${placeholders})`, ids);
  await pool.query(`DELETE FROM chat_conversation WHERE id IN (${placeholders})`, ids);
}

async function hasJoinedCourse(studentId, courseId) {
  const [joined] = await pool.query(
    'SELECT id FROM student_course WHERE student_id = ? AND course_id = ?',
    [studentId, courseId]
  );
  return joined.length > 0;
}

/**
 * GET /api/chat/conversations
 * 当前学生的会话记忆列表（7 天保留由服务端约束，不要求课程）
 */
router.get('/chat/conversations', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可使用答疑');
  const courseId = Number(req.query.course_id) || null;

  try {
    if (courseId && !(await hasJoinedCourse(req.user.id, courseId))) {
      return fail(res, '未加入该课程');
    }
    await purgeExpiredChat(req.user.id);

    let sql = `SELECT c.id, c.title, c.create_time, c.updated_at, c.session_type, c.record_id,
              (SELECT COUNT(*) FROM chat_record r
                WHERE r.conversation_id = c.id
                  AND r.create_time >= (NOW() - INTERVAL '${CHAT_RETENTION_DAYS} days')) AS message_count,
              (SELECT LEFT(r.message, 80) FROM chat_record r
                WHERE r.conversation_id = c.id
                  AND r.create_time >= (NOW() - INTERVAL '${CHAT_RETENTION_DAYS} days')
                ORDER BY r.id DESC LIMIT 1) AS preview
       FROM chat_conversation c
       WHERE c.student_id = ?
         AND c.updated_at >= (NOW() - INTERVAL '${CHAT_RETENTION_DAYS} days')`;
    const params = [req.user.id];
    if (courseId) {
      sql += ' AND c.course_id = ?';
      params.push(courseId);
    }
    sql += ' ORDER BY c.updated_at DESC LIMIT 100';

    const [rows] = await pool.query(sql, params);
    success(res, rows);
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * POST /api/chat/conversations
 * 新建会话（智能体不绑定具体课程）
 */
router.post('/chat/conversations', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可使用答疑');
  const courseId = Number(req.body.course_id) || null;

  try {
    if (courseId && !(await hasJoinedCourse(req.user.id, courseId))) {
      return fail(res, '未加入该课程');
    }
    await purgeExpiredChat(req.user.id);

    const [result] = await pool.query(
      'INSERT INTO chat_conversation (student_id, course_id, title) VALUES (?, ?, ?) RETURNING id',
      [req.user.id, courseId, '新的对话']
    );
    const [rows] = await pool.query(
      `SELECT id, title, create_time, updated_at
       FROM chat_conversation WHERE id = ?`,
      [result.insertId]
    );
    success(res, rows[0], '已新建对话');
  } catch (err) {
    console.error(err);
    fail(res, '新建对话失败');
  }
});

/**
 * GET /api/chat/conversations/:id/messages
 * 获取会话消息（超过 7 天自动清除）
 */
router.get('/chat/conversations/:id/messages', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可使用答疑');
  try {
    const [conversations] = await pool.query(
      'SELECT * FROM chat_conversation WHERE id = ? AND student_id = ?',
      [req.params.id, req.user.id]
    );
    if (!conversations.length) return fail(res, '对话不存在');
    const conv = conversations[0];

    const [expired] = await pool.query(
      `SELECT id FROM chat_conversation
       WHERE id = ? AND updated_at < (NOW() - INTERVAL '${CHAT_RETENTION_DAYS} days')`,
      [conv.id]
    );
    if (expired.length) {
      await purgeExpiredChat(req.user.id);
      return fail(res, '该对话已超过 7 天，记忆已自动清除');
    }

    const [messages] = await pool.query(
      `SELECT id, role, message, create_time FROM chat_record
       WHERE conversation_id = ?
         AND create_time >= (NOW() - INTERVAL '${CHAT_RETENTION_DAYS} days')
       ORDER BY id ASC`,
      [conv.id]
    );
    success(res, { conversation: conv, messages });
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * POST /api/chat/send
 * 发送提问并保存到当前会话（通用学习助手，不绑定课程）
 * body: { message, conversation_id?, course_id? }
 */
router.post('/chat/send', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可使用答疑');

  const courseId = Number(req.body.course_id) || null;
  const message = String(req.body.message || '').trim().slice(0, 4000);
  let conversationId = Number(req.body.conversation_id) || null;
  if (!message) return fail(res, '请填写问题');

  try {
    if (courseId && !(await hasJoinedCourse(req.user.id, courseId))) {
      return fail(res, '未加入该课程');
    }
    await purgeExpiredChat(req.user.id);

    if (conversationId) {
      const [owned] = await pool.query(
        'SELECT id FROM chat_conversation WHERE id = ? AND student_id = ?',
        [conversationId, req.user.id]
      );
      if (!owned.length) return fail(res, '对话不存在或已过期');
    } else {
      const [created] = await pool.query(
        'INSERT INTO chat_conversation (student_id, course_id, title) VALUES (?, ?, ?) RETURNING id',
        [req.user.id, courseId, message.replace(/\s+/g, ' ').slice(0, 30)]
      );
      conversationId = created.insertId;
    }

    const parts = ['【助手定位】你是面向学生的通用学习助手，可以回答任意学科、学习方法与练习题相关的问题。'];

    // 仅在显式传入课程时附带课程资料上下文
    if (courseId) {
      const [courseRows] = await pool.query(
        'SELECT course_name, course_intro FROM course WHERE id = ?',
        [courseId]
      );
      const course = courseRows[0] || {};
      const [resources] = await pool.query(
        'SELECT file_name, file_path, file_type FROM course_resource WHERE course_id = ? AND is_available = 1 LIMIT 6',
        [courseId]
      );
      if (course.course_name) parts.push(`【课程名称】${course.course_name}`);
      if (course.course_intro) parts.push(`【课程简介】${course.course_intro}`);
      if (resources.length) {
        parts.push(`【课程资料清单】${resources.map(r => r.file_name).join('、')}`);
        for (const r of resources) {
          try {
            const buf = await readFile(r.file_path);
            const text = buf ? await extractText(buf, r.file_type) : '';
            if (text && text.trim()) parts.push(`【资料节选·${r.file_name}】\n${text.slice(0, 1200)}`);
          } catch (_) {}
        }
      }
    }

    // 会话内的最近上下文，保证多轮连续对话
    const [history] = await pool.query(
      `SELECT role, message FROM chat_record
       WHERE conversation_id = ?
         AND create_time >= (NOW() - INTERVAL '${CHAT_RETENTION_DAYS} days')
       ORDER BY id DESC LIMIT 6`,
      [conversationId]
    );
    if (history.length) {
      parts.push(`【本会话最近对话】\n${history.reverse().map(h => `${h.role === 'user' ? '学生' : '小智'}：${h.message}`).join('\n')}`);
    }
    const contextText = parts.filter(Boolean).join('\n\n').slice(0, 9000);

    // 保存用户消息并更新会话时间
    await pool.query(
      `INSERT INTO chat_record (conversation_id, student_id, course_id, message, role) VALUES (?, ?, ?, ?, 'user')`,
      [conversationId, req.user.id, courseId, message]
    );
    const titleText = message.replace(/\s+/g, ' ').slice(0, 30);
    await pool.query(
      `UPDATE chat_conversation
       SET updated_at = NOW(), title = CASE WHEN title = '新的对话' THEN ? ELSE title END
       WHERE id = ?`,
      [titleText, conversationId]
    );

    // 调用答疑智能体
    const answer = await answerQuestion(message, contextText);

    await pool.query(
      `INSERT INTO chat_record (conversation_id, student_id, course_id, message, role) VALUES (?, ?, ?, ?, 'assistant')`,
      [conversationId, req.user.id, courseId, answer]
    );
    await pool.query('UPDATE chat_conversation SET updated_at = NOW() WHERE id = ?', [conversationId]);

    const [convRows] = await pool.query(
      'SELECT id, title, updated_at FROM chat_conversation WHERE id = ?',
      [conversationId]
    );
    success(res, {
      conversation_id: conversationId,
      answer,
      title: convRows[0]?.title || titleText
    });
  } catch (err) {
    console.error(err);
    fail(res, '答疑失败');
  }
});

/**
 * DELETE /api/chat/conversations/:id
 * 删除会话（主动清除记忆）
 */
router.delete('/chat/conversations/:id', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可使用答疑');
  try {
    const [owned] = await pool.query(
      'SELECT id FROM chat_conversation WHERE id = ? AND student_id = ?',
      [req.params.id, req.user.id]
    );
    if (!owned.length) return fail(res, '对话不存在');
    await pool.query('DELETE FROM chat_record WHERE conversation_id = ?', [req.params.id]);
    await pool.query('DELETE FROM chat_conversation WHERE id = ?', [req.params.id]);
    success(res, null, '对话已删除');
  } catch (err) {
    console.error(err);
    fail(res, '删除失败');
  }
});

/**
 * GET /api/chat/history?course_id=xx
 * 兼容旧接口：返回最近一个会话的消息
 */
router.get('/chat/history', auth, async (req, res) => {
  const { course_id } = req.query;
  try {
    let sql = `SELECT c.id FROM chat_conversation c
               WHERE c.student_id = ? AND c.updated_at >= (NOW() - INTERVAL '${CHAT_RETENTION_DAYS} days')`;
    const params = [req.user.id];
    if (course_id) { sql += ' AND c.course_id = ?'; params.push(course_id); }
    sql += ' ORDER BY c.updated_at DESC LIMIT 1';
    const [convs] = await pool.query(sql, params);
    if (!convs.length) return success(res, []);
    const [rows] = await pool.query(
      `SELECT * FROM chat_record
       WHERE conversation_id = ?
         AND create_time >= (NOW() - INTERVAL '${CHAT_RETENTION_DAYS} days')
       ORDER BY id ASC`,
      [convs[0].id]
    );
    success(res, rows);
  } catch (err) {
    fail(res, '查询失败');
  }
});

module.exports = router;
