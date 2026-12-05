/**
 * 课程接口
 */
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const pool = require('../utils/db');
const { success, fail } = require('../utils/response');
const { auth } = require('../middleware/auth');
const { syncStudentBadges } = require('../utils/paperSync');
const { isAIEnabled } = require('../utils/aiConfig');
const { generateCourseIntro } = require('../agents/doubao');
const { deleteFile } = require('../utils/storage');

/**
 * POST /api/course/ai-intro
 * AI 生成 / 润色课程简介（leader、teacher 可用）
 * body: { course_name, category_name?, draft?, mode: 'generate' | 'polish' }
 */
router.post('/ai-intro', auth, async (req, res) => {
  if (!['leader', 'teacher'].includes(req.user.role)) {
    return fail(res, '无权限使用该功能', 403);
  }
  const { course_name, category_name, draft, mode } = req.body;
  if (!course_name || !String(course_name).trim()) {
    return fail(res, '请先填写课程名称');
  }
  const finalMode = mode === 'polish' ? 'polish' : 'generate';
  if (finalMode === 'polish' && !String(draft || '').trim()) {
    return fail(res, '请先在课程简介中写一句话，AI 将据此润色');
  }

  try {
    if (!(await isAIEnabled())) {
      return fail(res, 'AI 服务已关闭，请联系课程组长开启');
    }
    const intro = await generateCourseIntro({
      courseName: String(course_name).trim(),
      categoryName: category_name ? String(category_name).trim() : '',
      draft: String(draft || '').trim(),
      mode: finalMode
    });
    if (!intro) return fail(res, 'AI 暂时不可用，请稍后重试');
    success(res, { intro });
  } catch (err) {
    console.error('AI 课程简介生成失败:', err.message);
    fail(res, 'AI 课程简介生成失败，请稍后重试');
  }
});

/**
 * POST /api/course/create
 * 创建课程（leader 和 teacher 可创建）
 */
router.post('/create', auth, async (req, res) => {
  const { category_name, course_name, class_name, semester, teacher_id, course_intro } = req.body;
  if (!category_name || !course_name || !semester) {
    return fail(res, '请填写课程大类、小类名称和学期');
  }
  if ([...String(category_name).trim()].length > 20) {
    return fail(res, '课程大类不能超过 20 个字符');
  }
  if ([...String(course_name).trim()].length > 10) {
    return fail(res, '课程名称不能超过 10 个字符');
  }

  try {
    // 教师创建课程时默认绑定自己；组长必须指定授课教师
    let finalTeacherId = req.user.role === 'teacher' ? req.user.id : teacher_id;
    if (!finalTeacherId) {
      return fail(res, '请选择授课教师');
    }
    if (req.user.role === 'teacher' && Number(finalTeacherId) !== req.user.id) {
      return fail(res, '只能创建自己授课的课程');
    }

    const [teachers] = await pool.query(
      `SELECT id FROM "user" WHERE id = ? AND role = 'teacher'`,
      [finalTeacherId]
    );
    if (teachers.length === 0) {
      return fail(res, '授课教师不存在，请先在用户管理中导入教师');
    }

    let courseCode;
    // 数据库唯一索引保证不重复；若随机碰撞则自动换码重试
    for (let attempt = 0; attempt < 5; attempt++) {
      courseCode = 'J' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();
      try {
        await pool.query(
          'INSERT INTO course (category_name, course_name, class_name, semester, teacher_id, course_code, course_intro) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [String(category_name).trim(), String(course_name).trim(), String(class_name || '').trim() || null, semester, finalTeacherId, courseCode, course_intro || null]
        );
        break;
      } catch (err) {
        if (err.code !== 'ER_DUP_ENTRY' || attempt === 4) throw err;
      }
    }
    success(res, { course_code: courseCode }, `课程创建成功，课程加入码：${courseCode}`);
  } catch (err) {
    console.error(err);
    fail(res, '创建失败');
  }
});

/**
 * PUT /api/course/:id
 * 编辑课程（组长可编辑全部，教师只能编辑自己的课程）
 */
router.put('/:id', auth, async (req, res) => {
  const courseId = req.params.id;
  const { category_name, course_name, class_name, semester, teacher_id, course_intro } = req.body;
  if (!category_name || !course_name || !semester) {
    return fail(res, '请填写课程大类、小类名称和学期');
  }
  if ([...String(course_name).trim()].length > 10) {
    return fail(res, '课程名称不能超过 10 个字符');
  }

  try {
    const [courses] = await pool.query('SELECT * FROM course WHERE id = ?', [courseId]);
    if (courses.length === 0) return fail(res, '课程不存在');
    const course = courses[0];

    if (req.user.role === 'teacher' && course.teacher_id !== req.user.id) {
      return fail(res, '无权限编辑该课程');
    }

    let finalTeacherId = course.teacher_id;
    if (req.user.role === 'leader' && teacher_id) {
      const [teachers] = await pool.query(
        `SELECT id FROM "user" WHERE id = ? AND role = 'teacher'`,
        [teacher_id]
      );
      if (teachers.length === 0) return fail(res, '授课教师不存在');
      finalTeacherId = teacher_id;
    }

    await pool.query(
      'UPDATE course SET category_name = ?, course_name = ?, class_name = ?, semester = ?, teacher_id = ?, course_intro = ? WHERE id = ?',
      [String(category_name).trim(), String(course_name).trim(), class_name || null, semester, finalTeacherId, course_intro || null, courseId]
    );
    success(res, null, '课程修改成功');
  } catch (err) {
    console.error(err);
    fail(res, '修改失败');
  }
});

/**
 * GET /api/course/list
 * 课程列表（自动权限过滤）
 */
router.get('/list', auth, async (req, res) => {
  try {
    let sql = `
      SELECT c.*, u.name AS teacher_name, 
        (SELECT COUNT(*) FROM student_course sc WHERE sc.course_id = c.id) AS student_count,
        (
          SELECT STRING_AGG(DISTINCT TRIM(su.class_name), ',' ORDER BY TRIM(su.class_name))
          FROM student_course sc
          JOIN "user" su ON su.id = sc.student_id AND su.role = 'student'
          WHERE sc.course_id = c.id
            AND su.class_name IS NOT NULL
            AND TRIM(su.class_name) <> ''
        ) AS student_class_names
      FROM course c
      LEFT JOIN "user" u ON c.teacher_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'teacher') {
      sql += ' AND c.teacher_id = ?';
      params.push(req.user.id);
    } else if (req.user.role === 'student') {
      sql += ' AND c.id IN (SELECT course_id FROM student_course WHERE student_id = ?)';
      params.push(req.user.id);
    }
    // leader 看全部

    sql += ' ORDER BY c.id DESC';
    const [rows] = await pool.query(sql, params);
    for (const row of rows) {
      const configuredClassName = String(row.class_name || '').trim();
      const detectedClassNames = row.student_class_names ? row.student_class_names.split(',') : [];
      row.class_names = configuredClassName ? [configuredClassName] : detectedClassNames;
      delete row.student_class_names;
    }
    success(res, rows);
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * GET /api/course/:id
 * 课程详情
 */
router.get('/:id', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT c.*, u.name AS teacher_name
      FROM course c LEFT JOIN "user" u ON c.teacher_id = u.id
      WHERE c.id = ?
    `, [req.params.id]);
    if (rows.length === 0) return fail(res, '课程不存在');
    success(res, rows[0]);
  } catch (err) {
    fail(res, '查询失败');
  }
});

/**
 * POST /api/course/join
 * 学生加入课程
 * body: { course_code }
 */
router.post('/join', auth, async (req, res) => {
  if (req.user.role !== 'student') {
    return fail(res, '仅学生可以加入课程');
  }
  const { course_code } = req.body;
  if (!course_code) return fail(res, '请输入课程码');

  try {
    const [courses] = await pool.query('SELECT id FROM course WHERE course_code = ?', [course_code.toUpperCase()]);
    if (courses.length === 0) {
      return fail(res, '课程码错误');
    }
    const courseId = courses[0].id;

    // 检查是否已加入
    const [exist] = await pool.query(
      'SELECT id FROM student_course WHERE student_id = ? AND course_id = ?',
      [req.user.id, courseId]
    );
    if (exist.length > 0) {
      return fail(res, '已加入该课程');
    }

    await pool.query('INSERT INTO student_course (student_id, course_id) VALUES (?, ?)', [req.user.id, courseId]);
    // 初始化终结考试权限
    await pool.query(
      'INSERT INTO student_course_permission (student_id, course_id, is_final_exam_unlock) VALUES (?, ?, 0) ON CONFLICT (student_id, course_id) DO UPDATE SET is_final_exam_unlock = 0',
      [req.user.id, courseId]
    );

    // 返回课程信息
    const [course] = await pool.query('SELECT * FROM course WHERE id = ?', [courseId]);
    success(res, course[0], '加入成功');
  } catch (err) {
    console.error(err);
    fail(res, '加入失败');
  }
});

/**
 * GET /api/course/:id/students
 * 获取课程的学生列表（组长 / 授课教师）
 */
router.get('/:id/students', auth, async (req, res) => {
  if (!['leader', 'teacher'].includes(req.user.role)) {
    return fail(res, '无权限查看', 403);
  }
  const courseId = req.params.id;

  try {
    const [courses] = await pool.query('SELECT id, teacher_id FROM course WHERE id = ?', [courseId]);
    if (!courses.length) return fail(res, '课程不存在');
    if (req.user.role === 'teacher' && Number(courses[0].teacher_id) !== Number(req.user.id)) {
      return fail(res, '无权限查看');
    }

    const [rows] = await pool.query(`
      SELECT u.id, u.account, u.name, u.class_name, sc.join_time
      FROM student_course sc
      JOIN "user" u ON sc.student_id = u.id
      WHERE sc.course_id = ?
      ORDER BY (u.class_name IS NULL OR TRIM(u.class_name) = ''), u.class_name, u.name
    `, [courseId]);
    success(res, rows);
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * POST /api/course/:id/students
 * 按学号（账号）把学生直接加入课程
 * body: { account }
 */
router.post('/:id/students', auth, async (req, res) => {
  if (!['leader', 'teacher'].includes(req.user.role)) {
    return fail(res, '无权限操作', 403);
  }
  const courseId = req.params.id;
  const account = String(req.body.account || '').trim();
  if (!account) return fail(res, '请输入学生学号');

  try {
    const [courses] = await pool.query('SELECT id, teacher_id, course_name FROM course WHERE id = ?', [courseId]);
    if (!courses.length) return fail(res, '课程不存在');
    if (req.user.role === 'teacher' && Number(courses[0].teacher_id) !== Number(req.user.id)) {
      return fail(res, '无权限管理该课程');
    }

    const [students] = await pool.query(
      `SELECT id, account, name, class_name FROM "user" WHERE account = ? AND role = 'student' LIMIT 1`,
      [account]
    );
    if (!students.length) return fail(res, '未找到该学号对应的学生');
    const student = students[0];

    const [exist] = await pool.query(
      'SELECT id FROM student_course WHERE student_id = ? AND course_id = ?',
      [student.id, courseId]
    );
    if (exist.length) return fail(res, '该学生已在本课程中');

    await pool.query(
      'INSERT INTO student_course (student_id, course_id) VALUES (?, ?)',
      [student.id, courseId]
    );
    await pool.query(
      'INSERT INTO student_course_permission (student_id, course_id, is_final_exam_unlock) VALUES (?, ?, 0) ON CONFLICT (student_id, course_id) DO UPDATE SET is_final_exam_unlock = 0',
      [student.id, courseId]
    );

    success(res, student, `已将 ${student.name} 加入「${courses[0].course_name}」`);
  } catch (err) {
    console.error(err);
    fail(res, '添加学生失败');
  }
});

/**
 * DELETE /api/course/:id/students
 * 批量将学生踢出课程
 * body: { student_ids: [] }
 */
router.delete('/:id/students', auth, async (req, res) => {
  if (!['leader', 'teacher'].includes(req.user.role)) {
    return fail(res, '无权限操作', 403);
  }
  const courseId = req.params.id;
  const ids = Array.from(new Set(
    (Array.isArray(req.body.student_ids) ? req.body.student_ids : [])
      .map(Number)
      .filter(n => Number.isInteger(n) && n > 0)
  ));
  if (!ids.length) return fail(res, '请选择要踢出的学生');

  try {
    const [courses] = await pool.query('SELECT id, teacher_id FROM course WHERE id = ?', [courseId]);
    if (!courses.length) return fail(res, '课程不存在');
    if (req.user.role === 'teacher' && Number(courses[0].teacher_id) !== Number(req.user.id)) {
      return fail(res, '无权限管理该课程');
    }

    const [result] = await pool.query(
      'DELETE FROM student_course WHERE course_id = ? AND student_id IN (?)',
      [courseId, ids]
    );
    await pool.query(
      'DELETE FROM student_course_permission WHERE course_id = ? AND student_id IN (?)',
      [courseId, ids]
    );

    // 课程权限变化后重算相关学生的徽章
    for (const sid of ids) {
      try { await syncStudentBadges(sid); } catch (_) {}
    }

    success(res, { removed: result.affectedRows }, `已踢出 ${result.affectedRows} 名学生`);
  } catch (err) {
    console.error(err);
    fail(res, '踢出学生失败');
  }
});

/**
 * DELETE /api/course/:id
 * 删除课程（仅 leader）
 */
router.delete('/:id', auth, async (req, res) => {
  const courseId = req.params.id;
  const conn = await pool.getConnection();
  try {
    const [courses] = await conn.query('SELECT id, teacher_id FROM course WHERE id = ?', [courseId]);
    if (courses.length === 0) {
      conn.release();
      return fail(res, '课程不存在');
    }

    if (req.user.role === 'teacher' && courses[0].teacher_id !== req.user.id) {
      conn.release();
      return fail(res, '无权限删除');
    }
    if (req.user.role !== 'leader' && req.user.role !== 'teacher') {
      conn.release();
      return fail(res, '无权限');
    }

    // 先取出资源文件，事务提交后删除磁盘文件
    const [resources] = await conn.query(
      'SELECT file_path FROM course_resource WHERE course_id = ?', [courseId]
    );
    const [paperFiles] = await conn.query(
      'SELECT file_path FROM paper WHERE course_id = ? AND file_path IS NOT NULL', [courseId]
    );
    const [paperIdRows] = await conn.query('SELECT id FROM paper WHERE course_id = ?', [courseId]);
    const paperIds = paperIdRows.map(r => r.id);
    const [studentRows] = await conn.query(
      `SELECT student_id FROM student_course WHERE course_id = ?
       UNION
       SELECT spr.student_id FROM student_paper_record spr
       JOIN paper p ON p.id = spr.paper_id WHERE p.course_id = ?`,
      [courseId, courseId]
    );
    const affectedStudentIds = studentRows.map(r => r.student_id);

    await conn.beginTransaction();
    // 题目、答卷记录、试卷
    await conn.query(
      'DELETE FROM question WHERE paper_id IN (SELECT id FROM paper WHERE course_id = ?)', [courseId]
    );
    await conn.query(
      'DELETE FROM student_paper_record WHERE paper_id IN (SELECT id FROM paper WHERE course_id = ?)', [courseId]
    );
    if (paperIds.length) {
      // 由本课程试卷产生的徽章先收回，课程删除后统一重算
      await conn.query('DELETE FROM student_badge WHERE source_paper_id IN (?)', [paperIds]);
    }
    await conn.query('DELETE FROM paper WHERE course_id = ?', [courseId]);
    // 知识点掌握情况、知识点
    await conn.query(
      'DELETE FROM knowledge_master WHERE knowledge_point_id IN (SELECT id FROM knowledge_point WHERE course_id = ?)', [courseId]
    );
    await conn.query('DELETE FROM knowledge_point WHERE course_id = ?', [courseId]);
    // 答疑、课程权限、选课、资源
    await conn.query('DELETE FROM chat_record WHERE course_id = ?', [courseId]);
    await conn.query('DELETE FROM student_course_permission WHERE course_id = ?', [courseId]);
    await conn.query('DELETE FROM student_course WHERE course_id = ?', [courseId]);
    await conn.query('DELETE FROM course_resource WHERE course_id = ?', [courseId]);
    await conn.query('DELETE FROM course WHERE id = ?', [courseId]);
    await conn.commit();

    // 删除对象存储上的资源文件
    for (const r of resources) {
      try { await deleteFile(r.file_path); } catch (_) {}
    }
    for (const p of paperFiles) {
      try { await deleteFile(p.file_path); } catch (_) {}
    }

    // 课程删除后按学生剩余数据重算徽章（撤回不再成立的徽章）
    for (const sid of affectedStudentIds) {
      await syncStudentBadges(sid);
    }

    success(res, null, '课程及全部关联数据已删除');
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error(err);
    fail(res, '删除失败');
  } finally {
    conn.release();
  }
});

module.exports = router;
