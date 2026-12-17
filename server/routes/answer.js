/**
 * 答题接口
 * 🔴 AI 触发：提交答卷调用豆包批阅智能体
 */
const express = require('express');
const router = express.Router();
const pool = require('../utils/db');
const { success, fail } = require('../utils/response');
const { auth } = require('../middleware/auth');
const { gradePaperDetailed, generatePaper } = require('../agents/doubao');
const { awardForSubmission } = require('./badge');

/**
 * POST /api/answer/submit
 * 🔴 提交答卷，触发豆包试卷批阅智能体
 * body: { paper_id, answers: { question_id: answer } }
 */
router.post('/submit', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可提交答卷');
  
  const { paper_id, answers } = req.body;
  if (!paper_id || !answers) return fail(res, '参数不完整');

  // 作答耗时（秒），前端从打开试卷开始计时，提交时上报
  let durationSeconds = null;
  if (req.body.duration_seconds !== undefined && req.body.duration_seconds !== null) {
    const d = parseInt(req.body.duration_seconds, 10);
    if (Number.isFinite(d) && d >= 0) durationSeconds = Math.min(d, 86400);
  }

  try {
    // 获取试卷和题目
    const [papers] = await pool.query('SELECT * FROM paper WHERE id = ?', [paper_id]);
    if (papers.length === 0) return fail(res, '试卷不存在');
    const paper = papers[0];

    // 终结考试权限检查
    if (paper.paper_type === 'final_test') {
      const [perm] = await pool.query(
        'SELECT is_final_exam_unlock FROM student_course_permission WHERE student_id = ? AND course_id = ?',
        [req.user.id, paper.course_id]
      );
      if (!perm.length || perm[0].is_final_exam_unlock !== 1) {
        return fail(res, '您尚未达标，无法参加终结考试', 403);
      }
    }

    // 检查是否已提交过：pre_test/final_test 若已有真实提交(student_answers 非空)则禁止重做；
    // 仅教师"打回重做"(student_answers 被清空为 NULL)的记录允许重新作答并覆盖
    const [exist] = await pool.query(
      'SELECT id, score, student_answers FROM student_paper_record WHERE student_id = ? AND paper_id = ? ORDER BY id DESC',
      [req.user.id, paper_id]
    );
    const isPractice = ['practice', 'daily_practice'].includes(paper.paper_type);
    const realSubmission = exist.find(r => r.student_answers != null && r.student_answers !== '');
    if (realSubmission && !isPractice) {
      return fail(res, '您已提交过此试卷');
    }

    const [questions] = await pool.query('SELECT * FROM question WHERE paper_id = ?', [paper_id]);

    // 构建批阅输入
    const paperForGrade = {
      type: paper.paper_type,
      questions: questions.map(q => ({
        id: q.id, type: q.question_type, question_type: q.question_type, title: q.title,
        options: [q.option_a, q.option_b, q.option_c, q.option_d].filter(Boolean),
        answer: q.answer, score: q.score
      }))
    };

    // 🔴 要点级批阅：客观题规则判分，主观题由模型逐条给出要点与错因
    const gradeResult = await gradePaperDetailed(paperForGrade, answers);

    // 达标线按试卷总分折算（得分率 60%），避免非 100 分试卷永远无法达标
    const paperTotalScore = questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0);
    const passLine = paperTotalScore > 0 ? paperTotalScore * 0.6 : 60;
    const isPass = gradeResult.total_score >= passLine ? 1 : 0;

    // 若该生存在被打回（student_answers 为空）的记录，则覆盖更新；否则插入新记录
    const redoTarget = !isPractice
      ? exist.find(r => r.student_answers == null || r.student_answers === '')
      : null;
    let recordId;
    if (redoTarget) {
      await pool.query(
        `UPDATE student_paper_record 
         SET score = ?, student_answers = ?, ai_feedback = ?, is_pass = ?, duration_seconds = ?, submit_time = NOW(),
             review_status = 'pending', confirmed_at = NULL, confirmed_by = NULL
         WHERE id = ?`,
        [gradeResult.total_score, JSON.stringify(answers), JSON.stringify(gradeResult), isPass, durationSeconds, redoTarget.id]
      );
      recordId = redoTarget.id;
    } else {
      const [insert] = await pool.query(
        `INSERT INTO student_paper_record 
           (student_id, paper_id, score, student_answers, ai_feedback, is_pass, duration_seconds, review_status) 
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending') RETURNING id`,
        [req.user.id, paper_id, gradeResult.total_score,
         JSON.stringify(answers), JSON.stringify(gradeResult), isPass, durationSeconds]
      );
      recordId = insert.insertId;
    }

    // 更新知识点掌握记录（失败不阻断成绩返回）
    try {
      await updateKnowledgeMaster(req.user.id, questions, answers, gradeResult.score_details);
    } catch (kmErr) {
      console.error('更新知识点掌握失败:', kmErr.message);
    }

    // 摸底卷或定向补练卷达标，解锁终结考试
    if ((paper.paper_type === 'pre_test' || paper.paper_type === 'practice') && isPass === 1) {
      await pool.query(
        `INSERT INTO student_course_permission (student_id, course_id, is_final_exam_unlock, unlock_time) 
         VALUES (?, ?, 1, NOW()) 
         ON CONFLICT (student_id, course_id) DO UPDATE SET is_final_exam_unlock = 1, unlock_time = NOW()`,
        [req.user.id, paper.course_id]
      );
    }

    // 摸底或补练卷未达标，自动触发生成下一套定向补练卷（失败不阻断成绩返回）
    let nextPaper = null;
    if ((paper.paper_type === 'pre_test' || paper.paper_type === 'practice') && isPass === 0) {
      try {
        nextPaper = await generateNextPracticePaper(req.user.id, paper.course_id);
      } catch (genErr) {
        console.error('生成下一份定向补练卷失败:', genErr.message);
      }
    }

    // 如果是终结考试，生成对比报告
    if (paper.paper_type === 'final_test') {
      const [preRecords] = await pool.query(
        `SELECT score FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id 
         WHERE spr.student_id = ? AND p.course_id = ? AND p.paper_type = 'pre_test' 
         ORDER BY spr.submit_time DESC LIMIT 1`,
        [req.user.id, paper.course_id]
      );
      if (preRecords.length > 0) {
        const preScore = preRecords[0].score;
        const finalScore = gradeResult.total_score;
        const report = {
          pre_score: preScore,
          final_score: finalScore,
          improvement: finalScore - preScore,
          rate: ((finalScore - preScore) / Math.max(preScore, 1) * 100).toFixed(1) + '%',
          text: finalScore >= preScore 
            ? `摸底 ${preScore} 分 → 终结 ${finalScore} 分，进步 ${finalScore - preScore} 分（提升 ${((finalScore - preScore) / Math.max(preScore, 1) * 100).toFixed(1)}%），恭喜通过！`
            : `摸底 ${preScore} 分 → 终结 ${finalScore} 分，请继续加强薄弱知识点练习`
        };
        await pool.query(
          'UPDATE student_paper_record SET compare_report = ? WHERE id = ?',
          [JSON.stringify(report), recordId]
        );
        gradeResult.compare_report = report;
      }
    }

    // 徽章评估：考前练习激励 + 学习里程碑（失败不阻断成绩返回）
    let newBadges = [];
    try {
      newBadges = await awardForSubmission(req.user.id, paper, gradeResult.total_score, isPass);
    } catch (badgeErr) {
      console.error('徽章评估失败:', badgeErr.message);
    }

    success(res, {
      record_id: recordId,
      total_score: gradeResult.total_score,
      is_pass: isPass,
      details: gradeResult.score_details,
      points: gradeResult.points || [],
      review_status: 'pending',
      graded_by: gradeResult.graded_by || 'rule',
      summary: gradeResult.summary,
      weak_points: gradeResult.weak_knowledge_points,
      next_paper: nextPaper,
      compare_report: gradeResult.compare_report || null,
      new_badges: newBadges
    }, isPass ? '恭喜你，终结性考试已解锁！' : '本次得分率未达到 60%，暂未解锁终结性考试，请继续完成 AI 定向补练');
  } catch (err) {
    console.error(err);
    fail(res, '提交失败');
  }
});

// 更新知识点掌握情况
async function updateKnowledgeMaster(studentId, questions, answers, scoreDetails) {
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const detail = scoreDetails[i];
    const kpId = q.knowledge_point_id;
    if (!kpId) continue;

    const isWrong = !detail.is_correct;
    const answerResult = isWrong ? 'wrong' : 'right';
    const [exist] = await pool.query(
      'SELECT * FROM knowledge_master WHERE student_id = ? AND knowledge_point_id = ?',
      [studentId, kpId]
    );
    if (exist.length > 0) {
      await pool.query(
        `UPDATE knowledge_master
         SET answer_result = ?, practice_count = practice_count + 1,
             wrong_count = wrong_count + ?, last_practice_time = NOW()
         WHERE id = ?`,
        [answerResult, isWrong ? 1 : 0, exist[0].id]
      );
    } else {
      await pool.query(
        `INSERT INTO knowledge_master (student_id, knowledge_point_id, difficulty, answer_result, practice_count, wrong_count)
         VALUES (?, ?, ?, ?, 1, ?)`,
        [studentId, kpId, q.difficulty, answerResult, isWrong ? 1 : 0]
      );
    }
  }
}

// 自动生成下一套定向补练卷
async function generateNextPracticePaper(studentId, courseId) {
  // 获取该学生错误频次最高的知识点
  const [weakKps] = await pool.query(
    `SELECT kp.id, kp.name, SUM(km.wrong_count) AS wrong_count
     FROM knowledge_master km JOIN knowledge_point kp ON km.knowledge_point_id = kp.id
     WHERE km.student_id = ? AND km.wrong_count > 0
     GROUP BY kp.id, kp.name
     ORDER BY wrong_count DESC LIMIT 15`,
    [studentId]
  );

  // 🔴 调用变式出题智能体
  const result = await generatePaper(weakKps, { simple: 0.2, middle: 0.4, hard: 0.4 }, 'practice');

  if (!result || !result.questions) return null;

  const title = `定向补练卷 - ${new Date().toLocaleString('zh-CN')}`;
  const [paperRes] = await pool.query(
    `INSERT INTO paper (course_id, paper_type, title, student_id, create_by, is_publish) 
     VALUES (?, 'practice', ?, ?, ?, 1) RETURNING id`,
    [courseId, title, studentId, studentId]
  );
  const paperId = paperRes.insertId;

  // 知识点名称 -> id 映射，用于把 AI 出题标注的知识点回写到 question 表（否则题目无知识点归属，薄弱点统计丢失）
  const kpNameToId = new Map(weakKps.map(k => [String(k.name), k.id]));
  for (const q of result.questions) {
    const score = q.question_type === 'code' ? 10 : q.question_type === 'multi' ? 4 : 3;
    const kpId = kpNameToId.get(String(q.knowledge_point)) || null;
    await pool.query(
      `INSERT INTO question (paper_id, difficulty, question_type, title, option_a, option_b, option_c, option_d, answer, analysis, score, knowledge_point_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [paperId, q.difficulty, q.question_type, q.title,
       q.option_a || null, q.option_b || null, q.option_c || null, q.option_d || null,
       q.answer, q.analysis, score, kpId]
    );
  }

  return { paper_id: paperId, title };
}

/**
 * GET /api/answer/records?course_id=xx
 * 我的答卷记录
 */
router.get('/records', auth, async (req, res) => {
  const { course_id } = req.query;
  try {
    let sql = `
      SELECT spr.*, p.title, p.paper_type
      FROM student_paper_record spr
      JOIN paper p ON spr.paper_id = p.id
      WHERE spr.student_id = ?
    `;
    const params = [req.user.id];
    if (course_id) { sql += ' AND p.course_id = ?'; params.push(course_id); }
    sql += ' ORDER BY spr.submit_time DESC';
    
    const [rows] = await pool.query(sql, params);
    success(res, rows);
  } catch (err) {
    fail(res, '查询失败');
  }
});

/**
 * GET /api/answer/record/:id
 * 答卷详情
 */
router.get('/record/:id', auth, async (req, res) => {
  try {
    const [records] = await pool.query(
      `SELECT spr.*, p.title, p.paper_type, p.course_id
       FROM student_paper_record spr
       JOIN paper p ON spr.paper_id = p.id
       WHERE spr.id = ? AND spr.student_id = ?`,
      [req.params.id, req.user.id]
    );
    if (records.length === 0) return fail(res, '记录不存在');
    success(res, records[0]);
  } catch (err) {
    fail(res, '查询失败');
  }
});

module.exports = router;
