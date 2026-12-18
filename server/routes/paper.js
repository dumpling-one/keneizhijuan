/**
 * 试卷接口
 * 🔴 AI 触发：调用变式出题智能体生成试卷
 */
const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const pool = require('../utils/db');
const { success, fail } = require('../utils/response');
const { auth } = require('../middleware/auth');
const { generatePaper, extractQuestions } = require('../agents/doubao');
const { extractText } = require('../utils/fileText');
const { gatherCourseResources } = require('../utils/resourceText');
const { isAIEnabled } = require('../utils/aiConfig');
const { deletePaperCascade } = require('../utils/paperSync');
const { saveFile, deleteFile, readFile } = require('../utils/storage');

const PAPER_DIR = path.join(__dirname, '../../uploads/papers');
try {
  if (!fs.existsSync(PAPER_DIR)) fs.mkdirSync(PAPER_DIR, { recursive: true });
} catch (err) {
  // 云端函数文件系统只读时忽略，试卷文件实际存对象存储
  console.warn('本地试卷目录不可写，已忽略:', err.message);
}

const paperUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

function decodeFileName(name) {
  try {
    const decoded = Buffer.from(name, 'latin1').toString('utf8');
    return decoded.includes('\uFFFD') ? name : decoded;
  } catch {
    return name;
  }
}

// 清洗解析出的文本：去掉控制字符与常见乱码痕迹，压缩多余空行，便于模型稳定识别题目
function cleanExtractedText(text) {
  return String(text || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/锟斤拷|烫烫烫|屯屯屯/g, '')
    .replace(/\uFFFD/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// 校验试卷存在及操作权限
async function getPaperForEdit(user, paperId) {
  const [rows] = await pool.query(
    'SELECT p.*, c.teacher_id FROM paper p JOIN course c ON p.course_id = c.id WHERE p.id = ?',
    [paperId]
  );
  if (rows.length === 0) return { error: '试卷不存在' };
  if (user.role === 'teacher' && rows[0].teacher_id !== user.id) return { error: '无权限' };
  if (user.role === 'student') return { error: '无权限' };
  return { paper: rows[0] };
}

/**
 * POST /api/paper/create
 * 手动创建试卷骨架（教师手动录入或AI生成前先创建）
 */
router.post('/create', auth, async (req, res) => {
  const { course_id, paper_type, title } = req.body;
  if (!course_id || !paper_type || !title) return fail(res, '请填写完整');
  if (!['pre_test', 'practice', 'final_test'].includes(paper_type)) return fail(res, '试卷类型不合法');

  try {
    if (req.user.role === 'teacher') {
      const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [course_id]);
      if (courses.length === 0 || courses[0].teacher_id !== req.user.id) {
        return fail(res, '无权限');
      }
    }

    const [result] = await pool.query(
      'INSERT INTO paper (course_id, paper_type, title, create_by) VALUES (?, ?, ?, ?) RETURNING id',
      [course_id, paper_type, title, req.user.id]
    );
    success(res, { id: result.insertId }, '试卷创建成功');
  } catch (err) {
    fail(res, '创建失败');
  }
});

/**
 * POST /api/paper/daily-practice
 * 学生生成「考前练习」：严格依据课程资料；无资料时依据课程简介
 * 不计入考试成绩，不参与终结考试解锁
 */
router.post('/daily-practice', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可生成考前练习');
  if (!(await isAIEnabled())) return fail(res, 'AI 出题服务已关闭，请联系课程组长开启');
  const { course_id } = req.body;
  if (!course_id) return fail(res, '请指定课程');

  try {
    const [courses] = await pool.query('SELECT * FROM course WHERE id = ?', [course_id]);
    if (!courses.length) return fail(res, '课程不存在');
    const course = courses[0];

    const [joined] = await pool.query(
      'SELECT id FROM student_course WHERE student_id = ? AND course_id = ?',
      [req.user.id, course_id]
    );
    if (!joined.length) return fail(res, '你尚未加入该课程');

    // 汇总课程资料正文（支持 pptx/pdf/docx 等），无资料时用课程简介兜底
    const { text: resourceText, hasResources } = await gatherCourseResources(course_id);
    const sourceText = hasResources
      ? resourceText
      : `【课程名称】${course.course_name}\n【课程简介】${course.course_intro || '暂无课程简介，请围绕课程名称所对应的基础内容出题'}\n（当前未上传课程资料，必须严格依据课程名称与课程简介出题，禁止超纲）`;

    const [kps] = await pool.query(
      'SELECT id, name FROM knowledge_point WHERE course_id = ? AND parent_id <> 0',
      [course_id]
    );

    const result = await generatePaper(
      kps,
      { simple: 0.4, middle: 0.4, hard: 0.2 },
      'daily_practice',
      sourceText
    );
    if (!result || !Array.isArray(result.questions) || !result.questions.length) {
      return fail(res, '练习生成失败，请稍后重试');
    }

    const title = `考前练习 - ${new Date().toLocaleString('zh-CN')}`;
    const [paperRes] = await pool.query(
      `INSERT INTO paper (course_id, paper_type, title, student_id, create_by, is_publish)
       VALUES (?, 'daily_practice', ?, ?, ?, 1) RETURNING id`,
      [course_id, title, req.user.id, req.user.id]
    );
    const paperId = paperRes.insertId;

    for (const q of result.questions) {
      const score = q.question_type === 'code' ? 10 : q.question_type === 'multi' ? 4 : q.question_type === 'fill' ? 4 : q.question_type === 'fix' ? 6 : 3;
      await pool.query(
        `INSERT INTO question (paper_id, difficulty, question_type, title, option_a, option_b, option_c, option_d, answer, analysis, score)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [paperId, q.difficulty, q.question_type, q.title,
         q.option_a || null, q.option_b || null, q.option_c || null, q.option_d || null,
         q.answer, q.analysis, score]
      );
    }

    success(res, { paper_id: paperId, title }, '考前练习已生成');
  } catch (err) {
    console.error('生成考前练习失败:', err);
    fail(res, '生成考前练习失败');
  }
});

/**
 * POST /api/paper/upload-manual
 * 手动创建试卷：可上传本地试卷文件，创建后由教师手动录入题目
 */
router.post('/upload-manual', auth, paperUpload.single('file'), async (req, res) => {
  const { course_id, paper_type, title } = req.body;
  const fileName = req.file ? decodeFileName(req.file.originalname) : null;
  const finalTitle = (title || '').trim() || (fileName ? fileName.replace(/\.[^.]+$/, '') : '');

  if (!course_id || !paper_type || !finalTitle) return fail(res, '请填写完整');
  if (!['pre_test', 'practice', 'final_test'].includes(paper_type)) return fail(res, '试卷类型不合法');

  try {
    if (req.user.role === 'teacher') {
      const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [course_id]);
      if (courses.length === 0 || courses[0].teacher_id !== req.user.id) {
        return fail(res, '无权限');
      }
    }

    let filePath = null;
    if (req.file) {
      const stored = await saveFile(req.file.buffer, fileName || req.file.originalname, 'papers');
      filePath = stored.key;
    }

    const [result] = await pool.query(
      'INSERT INTO paper (course_id, paper_type, title, file_name, file_path, create_by) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
      [course_id, paper_type, finalTitle, fileName, filePath, req.user.id]
    );
    success(res, { id: result.insertId, file_name: fileName }, '试卷创建成功');
  } catch (err) {
    console.error(err);
    fail(res, '创建失败');
  }
});

/**
 * POST /api/paper/:id/questions
 * 手动新增题目
 */
router.post('/:id/questions', auth, async (req, res) => {
  const check = await getPaperForEdit(req.user, req.params.id);
  if (check.error) return fail(res, check.error);

  const { question_type, difficulty, title, option_a, option_b, option_c, option_d, answer, analysis, score, knowledge_point_id } = req.body;
  if (!question_type || !difficulty || !title) return fail(res, '请填写题型、难度和题干');
  if (!['single', 'multi', 'code', 'fill', 'fix'].includes(question_type)) return fail(res, '题型不合法');
  if (!['simple', 'middle', 'hard'].includes(difficulty)) return fail(res, '难度不合法');

  try {
    const finalScore = Number(score) > 0 ? Number(score) : (question_type === 'code' ? 10 : question_type === 'multi' ? 4 : question_type === 'fill' ? 4 : question_type === 'fix' ? 6 : 3);
    const [result] = await pool.query(
      `INSERT INTO question (paper_id, knowledge_point_id, difficulty, question_type, title,
        option_a, option_b, option_c, option_d, answer, analysis, score)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [req.params.id, knowledge_point_id || null, difficulty, question_type, title,
       option_a || null, option_b || null, option_c || null, option_d || null,
       answer || null, analysis || null, finalScore]
    );
    success(res, { id: result.insertId }, '题目已添加');
  } catch (err) {
    console.error(err);
    fail(res, '添加失败');
  }
});

/**
 * PUT /api/paper/:id/questions/:qid
 * 手动修改题目
 */
router.put('/:id/questions/:qid', auth, async (req, res) => {
  const check = await getPaperForEdit(req.user, req.params.id);
  if (check.error) return fail(res, check.error);

  const { question_type, difficulty, title, option_a, option_b, option_c, option_d, answer, analysis, score } = req.body;
  if (!question_type || !difficulty || !title) return fail(res, '请填写题型、难度和题干');

  try {
    const [rows] = await pool.query(
      'SELECT id FROM question WHERE id = ? AND paper_id = ?',
      [req.params.qid, req.params.id]
    );
    if (rows.length === 0) return fail(res, '题目不存在');

    const finalScore = Number(score) > 0 ? Number(score) : (question_type === 'code' ? 10 : question_type === 'multi' ? 4 : question_type === 'fill' ? 4 : question_type === 'fix' ? 6 : 3);
    await pool.query(
      `UPDATE question SET question_type = ?, difficulty = ?, title = ?, option_a = ?, option_b = ?,
        option_c = ?, option_d = ?, answer = ?, analysis = ?, score = ? WHERE id = ?`,
      [question_type, difficulty, title, option_a || null, option_b || null, option_c || null,
       option_d || null, answer || null, analysis || null, finalScore, req.params.qid]
    );
    success(res, null, '题目已更新');
  } catch (err) {
    console.error(err);
    fail(res, '修改失败');
  }
});

/**
 * DELETE /api/paper/:id/questions/:qid
 * 手动删除题目
 */
router.delete('/:id/questions/:qid', auth, async (req, res) => {
  const check = await getPaperForEdit(req.user, req.params.id);
  if (check.error) return fail(res, check.error);
  try {
    await pool.query('DELETE FROM question WHERE id = ? AND paper_id = ?', [req.params.qid, req.params.id]);
    success(res, null, '题目已删除');
  } catch (err) {
    fail(res, '删除失败');
  }
});

/**
 * POST /api/paper/:id/generate-ai
 * 🔴 调用豆包变式出题智能体，为试卷生成题目
 */
router.post('/:id/generate-ai', auth, async (req, res) => {
  try {
    if (!(await isAIEnabled())) return fail(res, 'AI 出题服务已关闭，请联系课程组长开启');
    const [papers] = await pool.query('SELECT * FROM paper WHERE id = ?', [req.params.id]);
    if (papers.length === 0) return fail(res, '试卷不存在');
    const paper = papers[0];

    // 教师权限检查
    if (req.user.role === 'teacher') {
      const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [paper.course_id]);
      if (courses.length === 0 || courses[0].teacher_id !== req.user.id) {
        return fail(res, '无权限');
      }
    }

    // 获取课程知识点
    const [points] = await pool.query(
      'SELECT id, name FROM knowledge_point WHERE course_id = ? AND parent_id != 0',
      [paper.course_id]
    );

    // 汇总课程资料正文作为出题范围（无资料时传空串，由 AI 依据知识点出题）
    const { text: resourceText } = await gatherCourseResources(paper.course_id);

    // 🔴 调用豆包变式出题智能体
    const result = await generatePaper(points, {}, paper.paper_type, resourceText);

    if (!result || !result.questions) {
      return fail(res, 'AI 出题失败，请重试');
    }

    // 清空旧题目
    await pool.query('DELETE FROM question WHERE paper_id = ?', [paper.id]);

    // 保存新题目
    for (const q of result.questions) {
      const score = q.question_type === 'code' ? 10 : q.question_type === 'multi' ? 4 : q.question_type === 'fill' ? 4 : q.question_type === 'fix' ? 6 : 3;
      const kp = points.find(p => p.name === q.knowledge_point);
      await pool.query(
        `INSERT INTO question (paper_id, knowledge_point_id, difficulty, question_type, 
           title, option_a, option_b, option_c, option_d, answer, analysis, score) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        [paper.id, kp?.id || null, q.difficulty, q.question_type,
         q.title, q.option_a || null, q.option_b || null, q.option_c || null, q.option_d || null,
         q.answer, q.analysis, score]
      );
    }

    success(res, { questionCount: result.questions.length }, 'AI 出题完成');
  } catch (err) {
    console.error(err);
    fail(res, 'AI 调用失败');
  }
});

// 统一权限校验：leader 全部课程；teacher 仅限自己授课的课程
async function canManageCourse(req, courseId) {
  if (req.user.role === 'leader') return true;
  const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [courseId]);
  return courses.length > 0 && courses[0].teacher_id === req.user.id;
}

/**
 * POST /api/paper/generate-custom
 * AI 一键生成：按填写的范围与各题型数量/分值编题（不写库，返回题目供预览修改）
 */
router.post('/generate-custom', auth, async (req, res) => {
  try {
    if (!(await isAIEnabled())) return fail(res, 'AI 出题服务已关闭，请联系课程组长开启');
    const { course_id, paper_type, title, range, counts, scores } = req.body;
    if (!course_id || !paper_type || !title) return fail(res, '缺少参数：course_id / paper_type / title');
    if (!(await canManageCourse(req, course_id))) return fail(res, '无权限');

    const c = counts || {};
    const s = scores || {};
    const customCounts = {
      single: Number(c.single) || 0,
      multi: Number(c.multi) || 0,
      code: Number(c.code) || 0,
      fill: Number(c.fill) || 0,
      fix: Number(c.fix) || 0
    };
    const customScores = {
      single: Number(s.single) || 3,
      multi: Number(s.multi) || 4,
      code: Number(s.code) || 10,
      fill: Number(s.fill) || 4,
      fix: Number(s.fix) || 6
    };
    if (Object.values(customCounts).reduce((a, b) => a + b, 0) <= 0) {
      return fail(res, '题目总数必须大于 0');
    }

    // 建试卷骨架（题目尚未落库）
    const [created] = await pool.query(
      'INSERT INTO paper (course_id, paper_type, title, create_by) VALUES (?, ?, ?, ?) RETURNING id',
      [course_id, paper_type, title, req.user.id]
    );
    const paperId = created.insertId;

    // 获取课程知识点作为出题参考
    const [kps] = await pool.query(
      'SELECT id, name FROM knowledge_point WHERE course_id = ? ORDER BY id',
      [course_id]
    );

    // 汇总课程资料正文作为出题范围（无资料时用课程简介兜底）
    const { text: resourceText, hasResources, resourceNames } = await gatherCourseResources(course_id);
    let contextText = resourceText;
    if (!hasResources) {
      const [courses] = await pool.query('SELECT course_name, course_intro FROM course WHERE id = ?', [course_id]);
      const c = courses[0] || {};
      contextText = `【课程名称】${c.course_name || ''}\n【课程简介】${c.course_intro || '暂无'}\n（未上传课程资料，请严格依据课程名称、课程简介及下方填写范围出题，禁止超纲）`;
    }

    const result = await generatePaper(kps, {}, paper_type, contextText, {
      customCounts,
      scores: customScores,
      range: range || ''
    });

    // 以传入分值为准回填每题分值，并计算总分
    const questions = (result.questions || []).map(q => ({
      ...q,
      score: customScores[q.question_type] || 0
    }));
    const totalScore = questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0);

    success(res, { paper_id: paperId, questions, total_score: totalScore, used_resources: resourceNames });
  } catch (err) {
    console.error(err);
    fail(res, 'AI 出题失败');
  }
});

/**
 * POST /api/paper/upload-parse
 * 手动创建：上传试卷文件 → AI 自动整理提取题目（不写库，返回题目供预览修改）
 */
router.post('/upload-parse', auth, paperUpload.single('file'), async (req, res) => {
  try {
    const { course_id, paper_type, title } = req.body;
    if (!course_id || !paper_type || !title) return fail(res, '缺少参数：course_id / paper_type / title');
    if (!req.file) return fail(res, '请上传试卷文件');
    if (!(await canManageCourse(req, Number(course_id)))) return fail(res, '无权限');

    const file_name = decodeFileName(req.file.originalname);
    const stored = await saveFile(req.file.buffer, file_name, 'papers');
    const file_path = stored.key;
    const [created] = await pool.query(
      'INSERT INTO paper (course_id, paper_type, title, file_name, file_path, create_by) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
      [course_id, paper_type, title, file_name, file_path, req.user.id]
    );
    const paperId = created.insertId;

    const text = cleanExtractedText(await extractText(req.file.buffer, path.extname(file_name)));
    if (!text.trim()) {
      return fail(res, '未能从该文件中识别到习题文本，请确认文件为可读取的文字版习题（扫描件/图片暂不支持）');
    }
    const result = await extractQuestions(text, file_name);
    success(res, { paper_id: paperId, questions: result.questions || [] });
  } catch (err) {
    console.error(err);
    fail(res, 'AI 整理题目失败');
  }
});

/**
 * POST /api/paper/:id/questions/bulk
 * 预览/修改确认后批量保存题目：清空旧题 → 批量写入新题 → 更新总分
 */
router.post('/:id/questions/bulk', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const { questions } = req.body;
    if (!Array.isArray(questions) || questions.length === 0) return fail(res, '题目列表不能为空');

    const [papers] = await pool.query('SELECT * FROM paper WHERE id = ?', [id]);
    if (papers.length === 0) return fail(res, '试卷不存在');
    if (!(await canManageCourse(req, papers[0].course_id))) return fail(res, '无权限');

    await pool.query('DELETE FROM question WHERE paper_id = ?', [id]);

    const values = questions.map(q => [
      id,
      q.question_type,
      q.difficulty || 'middle',
      q.title,
      q.option_a || null, q.option_b || null, q.option_c || null, q.option_d || null,
      q.answer,
      q.analysis,
      Number(q.score) || 0
    ]);
    await pool.query(
      'INSERT INTO question (paper_id, question_type, difficulty, title, option_a, option_b, option_c, option_d, answer, analysis, score) VALUES ?',
      [values]
    );
    const totalScore = values.reduce((sum, v) => sum + v[10], 0);
    success(res, { questionCount: questions.length, total_score: totalScore }, '题目保存成功');
  } catch (err) {
    console.error(err);
    fail(res, '题目保存失败');
  }
});

/**
 * GET /api/paper/list?course_id=xx&paper_type=xx
 * 试卷列表（权限过滤）
 */
router.get('/list', auth, async (req, res) => {
  const { course_id, paper_type, student_id } = req.query;
  try {
    let sql = 'SELECT * FROM paper WHERE 1=1';
    const params = [];

    if (course_id) { sql += ' AND course_id = ?'; params.push(course_id); }
    if (paper_type) { sql += ' AND paper_type = ?'; params.push(paper_type); }
    if (student_id) { sql += ' AND (student_id IS NULL OR student_id = ?)'; params.push(student_id); }

    // 权限隔离
    if (req.user.role === 'teacher') {
      sql += ' AND course_id IN (SELECT id FROM course WHERE teacher_id = ?)';
      params.push(req.user.id);
    } else if (req.user.role === 'student') {
      sql += ' AND course_id IN (SELECT course_id FROM student_course WHERE student_id = ?)';
      params.push(req.user.id);
      sql += ' AND is_publish = 1';
      sql += ' AND (student_id IS NULL OR student_id = ?)';
      params.push(req.user.id);
      sql += ` AND (paper_type <> 'final_test' OR EXISTS (
        SELECT 1 FROM student_course_permission scp
        WHERE scp.student_id = ? AND scp.course_id = paper.course_id AND scp.is_final_exam_unlock = 1
      ))`;
      params.push(req.user.id);
    }

    sql += ' ORDER BY id DESC';
    const [rows] = await pool.query(sql, params);

    // 获取题目数量
    for (const row of rows) {
      const [counts] = await pool.query('SELECT COUNT(*) AS cnt FROM question WHERE paper_id = ?', [row.id]);
      row.question_count = counts[0].cnt;
    }

    success(res, rows);
  } catch (err) {
    fail(res, '查询失败');
  }
});

/**
 * GET /api/paper/:id
 * 试卷详情（含题目）
 */
router.get('/:id', auth, async (req, res) => {
  try {
    const [papers] = await pool.query('SELECT * FROM paper WHERE id = ?', [req.params.id]);
    if (papers.length === 0) return fail(res, '试卷不存在');
    const paper = papers[0];

    // 学生端检查课程、试卷归属、发布状态与终结考试权限
    if (req.user.role === 'student') {
      if (paper.is_publish !== 1) return fail(res, '试卷未发布');

      const [joined] = await pool.query(
        'SELECT id FROM student_course WHERE student_id = ? AND course_id = ?',
        [req.user.id, paper.course_id]
      );
      if (!joined.length) return fail(res, '你尚未加入该课程', 403);
      if (paper.student_id !== null && Number(paper.student_id) !== req.user.id) {
        return fail(res, '无权查看该试卷', 403);
      }

      if (paper.paper_type === 'final_test') {
        const [perm] = await pool.query(
          'SELECT is_final_exam_unlock FROM student_course_permission WHERE student_id = ? AND course_id = ?',
          [req.user.id, paper.course_id]
        );
        if (!perm.length || perm[0].is_final_exam_unlock !== 1) {
          return fail(res, '您尚未达标，无法参加终结考试', 403);
        }
      }
    }

    const [questions] = await pool.query(
      `SELECT * FROM question WHERE paper_id = ? ORDER BY CASE question_type WHEN 'single' THEN 1 WHEN 'multi' THEN 2 WHEN 'code' THEN 3 ELSE 4 END, id`,
      [paper.id]
    );

    // 学生端隐藏答案和解析
    if (req.user.role === 'student' && !req.query.preview) {
      questions.forEach(q => {
        q.answer = null;
        q.analysis = null;
      });
    }

    success(res, { ...paper, questions });
  } catch (err) {
    fail(res, '查询失败');
  }
});

/**
 * PUT /api/paper/:id/publish
 * 发布试卷
 */
router.put('/:id/publish', auth, async (req, res) => {
  const { start_time, end_time } = req.body;

  // 作答时长（分钟），留空/非法值表示不限时
  let duration = null;
  if (req.body.duration !== undefined && req.body.duration !== null && req.body.duration !== '') {
    const d = parseInt(req.body.duration, 10);
    if (Number.isFinite(d) && d > 0) duration = Math.min(d, 600);
  }

  // 强制约束：必须设置作答时间才能发布
  if (!duration) return fail(res, '请先设置作答时间（分钟）后再发布试卷');

  // 统一转换为 MySQL DATETIME 格式，兼容 ISO 字符串和 Date 对象
  const toDateTime = (value) => {
    if (!value) return null;
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(value)) {
      return value;
    }
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  try {
    await pool.query(
      'UPDATE paper SET is_publish = 1, start_time = ?, end_time = ?, duration = ?, publish_time = NOW() WHERE id = ?',
      [toDateTime(start_time), toDateTime(end_time), duration, req.params.id]
    );
    success(res, null, '试卷已发布');
  } catch (err) {
    console.error('发布试卷失败:', err.message);
    fail(res, '发布失败：' + err.message);
  }
});

/**
 * PUT /api/paper/:id/schedule
 * 修改考试时间（开始时间 / 截止时间 / 作答时长），不改变发布状态
 */
router.put('/:id/schedule', auth, async (req, res) => {
  if (!['leader', 'teacher'].includes(req.user.role)) return fail(res, '无权限');
  const { start_time, end_time } = req.body;
  const d = parseInt(req.body.duration, 10);
  if (!Number.isFinite(d) || d <= 0) return fail(res, '请设置有效的作答时间（1-600 分钟）');
  const duration = Math.min(d, 600);

  const toDateTime = (value) => {
    if (!value) return null;
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(value)) {
      return value;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  };

  try {
    const [papers] = await pool.query(
      'SELECT p.id, c.teacher_id FROM paper p JOIN course c ON p.course_id = c.id WHERE p.id = ?',
      [req.params.id]
    );
    if (!papers.length) return fail(res, '试卷不存在');
    if (req.user.role === 'teacher' && papers[0].teacher_id !== req.user.id) {
      return fail(res, '无权限操作该试卷', 403);
    }
    await pool.query(
      'UPDATE paper SET start_time = ?, end_time = ?, duration = ? WHERE id = ?',
      [toDateTime(start_time), toDateTime(end_time), duration, req.params.id]
    );
    success(res, { start_time, end_time, duration }, '考试时间已更新');
  } catch (err) {
    console.error('修改考试时间失败:', err.message);
    fail(res, '修改失败');
  }
});

/**
 * PUT /api/paper/:id/unpublish
 * 撤回发布
 */
router.put('/:id/unpublish', auth, async (req, res) => {
  try {
    await pool.query('UPDATE paper SET is_publish = 0, publish_time = NULL WHERE id = ?', [req.params.id]);
    success(res, null, '已撤回');
  } catch (err) {
    fail(res, '操作失败');
  }
});

/**
 * DELETE /api/paper/:id
 * 删除试卷
 */
router.delete('/:id', auth, async (req, res) => {
  try {
    if (!['leader', 'teacher'].includes(req.user.role)) return fail(res, '无权限', 403);

    const [papers] = await pool.query('SELECT course_id, file_path FROM paper WHERE id = ?', [req.params.id]);
    if (!papers.length) return fail(res, '试卷不存在', 404);

    if (req.user.role === 'teacher') {
      const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [papers[0].course_id]);
      if (!courses.length || courses[0].teacher_id !== req.user.id) return fail(res, '无权限', 403);
    }

    const result = await deletePaperCascade(req.params.id);

    if (papers[0].file_path) {
      try {
        await deleteFile(papers[0].file_path);
      } catch (_) {}
    }
    success(res, { affected_students: result ? result.studentIds.length : 0 }, '删除成功');
  } catch (err) {
    console.error('删除试卷失败:', err);
    fail(res, '删除失败');
  }
});

module.exports = router;
