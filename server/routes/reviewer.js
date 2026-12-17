/**
 * 模拟考官复盘接口（学生端）
 * 逐题复盘：就每一道题问"为什么这样选"，判断真懂 / 半懂 / 未懂
 * 🔴 AI 负责：追问生成、掌握度判断、是否继续、小结；会话留存、权限、掌握度回写走规则
 */
const express = require('express');
const router = express.Router();
const pool = require('../utils/db');
const { success, fail } = require('../utils/response');
const { auth } = require('../middleware/auth');
const { generateReviewerOpening, judgeReviewerTurn } = require('../agents/doubao');

const MAX_ROUND = 6; // 整场复盘的回答轮次上限
const MAX_ROUND_PER_TOPIC = 2; // 单题最多追问次数

async function canAccessCourse(user, courseId) {
  if (user.role === 'leader') return true;
  if (user.role === 'student') {
    const [rows] = await pool.query(
      'SELECT id FROM student_course WHERE student_id = ? AND course_id = ?',
      [user.id, courseId]
    );
    return rows.length > 0;
  }
  const [c] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [courseId]);
  return c.length > 0 && c[0].teacher_id === user.id;
}

async function loadRecord(recordId) {
  const [records] = await pool.query(
    `SELECT spr.*, p.title, p.course_id, p.paper_type
     FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id
     WHERE spr.id = ?`,
    [recordId]
  );
  return records[0] || null;
}

async function loadQuestions(paperId) {
  const [rows] = await pool.query(
    `SELECT id, title, question_type, option_a, option_b, option_c, option_d,
            answer, analysis, knowledge_point_id, difficulty
     FROM question WHERE paper_id = ? ORDER BY id`,
    [paperId]
  );
  return rows;
}

async function loadMessages(conversationId) {
  const [rows] = await pool.query(
    `SELECT id, role, message, judgement, round_no, topic_index, create_time
     FROM chat_record WHERE conversation_id = ? ORDER BY id`,
    [conversationId]
  );
  return rows.map(m => ({
    id: m.id,
    role: m.role,
    content: m.message,
    judgement: m.judgement || null,
    round_no: m.round_no || 0,
    topic_index: m.topic_index || 0
  }));
}

/**
 * 构建逐题复盘主题
 * 排序：答对的题优先（验证是否蒙对）→ 未命中 → 部分命中
 */
function buildReviewTopics(record, questions, answers) {
  let feedback = {};
  try { feedback = JSON.parse(record.ai_feedback || '{}') || {}; } catch (_) { feedback = {}; }
  const allPoints = Array.isArray(feedback.points) ? feedback.points : [];

  const topics = questions.map((q, i) => {
    const ans = answers[q.id] ?? answers[String(q.id)] ?? '';
    const isCode = q.question_type === 'code';
    const correct = String(q.answer || '').trim().toUpperCase();
    const mine = String(ans || '').trim().toUpperCase();
    const isRight = !isCode && correct && mine && correct === mine;
    const own = allPoints.filter(p => Number(p.question_id) === Number(q.id));

    let status;
    if (own.length) {
      if (own.every(p => p.status === 'hit')) status = 'hit';
      else if (own.every(p => p.status === 'miss')) status = 'miss';
      else status = 'partial';
    } else {
      status = isRight ? 'hit' : 'miss';
    }

    return {
      index: i,
      no: i + 1,
      question_id: q.id,
      type: q.question_type,
      title: q.title,
      options: [q.option_a, q.option_b, q.option_c, q.option_d].filter(Boolean),
      student_answer: ans || '',
      correct_answer: q.answer || '',
      analysis: q.analysis || '',
      knowledge_point_id: q.knowledge_point_id || null,
      status,
      points: own.map(p => ({
        point: p.point,
        status: p.status,
        comment: p.comment || '',
        error_type: p.error_type || ''
      }))
    };
  });

  const order = { hit: 0, miss: 1, partial: 2 };
  return topics.sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3) || a.no - b.no);
}

/** 小结后回写知识点掌握度：本题真懂记 right，否则记 wrong */
async function writeBackMastery(studentId, topics) {
  let updated = 0;
  for (const t of topics) {
    if (!t.knowledge_point_id) continue;
    const answerResult = t.status === 'hit' ? 'right' : 'wrong';
    const [exist] = await pool.query(
      'SELECT id FROM knowledge_master WHERE student_id = ? AND knowledge_point_id = ?',
      [studentId, t.knowledge_point_id]
    );
    if (exist.length > 0) {
      await pool.query(
        `UPDATE knowledge_master
         SET answer_result = ?, practice_count = practice_count + 1,
             wrong_count = wrong_count + ?, last_practice_time = NOW()
         WHERE id = ?`,
        [answerResult, answerResult === 'right' ? 0 : 1, exist[0].id]
      );
    } else {
      await pool.query(
        `INSERT INTO knowledge_master (student_id, knowledge_point_id, difficulty, answer_result, practice_count, wrong_count)
         VALUES (?, ?, ?, ?, 1, ?)`,
        [studentId, t.knowledge_point_id, t.difficulty || 'middle', answerResult, answerResult === 'right' ? 0 : 1]
      );
    }
    updated += 1;
  }
  return updated;
}

const JUDGEMENT_LABEL = { solid: '真懂', partial: '半懂', none: '未懂' };

function publicTopic(t, total, idx) {
  if (!t) return null;
  return {
    index: idx,
    no: t.no,
    question_id: t.question_id,
    type: t.type,
    title: t.title,
    options: t.options,
    student_answer: t.student_answer,
    status: t.status,
    total
  };
}

/**
 * POST /api/reviewer/start
 * 开启逐题复盘：历史答卷（没有要点）同样可以复盘
 */
router.post('/start', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可发起复盘', 403);
  const recordId = Number(req.body.record_id);
  if (!recordId) return fail(res, '请指定答卷');

  try {
    const record = await loadRecord(recordId);
    if (!record) return fail(res, '答卷不存在');
    if (Number(record.student_id) !== Number(req.user.id)) return fail(res, '无权限', 403);

    let answers = {};
    try { answers = JSON.parse(record.student_answers || '{}') || {}; } catch (_) { answers = {}; }
    const questions = await loadQuestions(record.paper_id);
    const topics = buildReviewTopics(record, questions, answers);
    if (topics.length === 0) return fail(res, '这份答卷没有可复盘的题目');

    const [existing] = await pool.query(
      `SELECT * FROM chat_conversation
       WHERE record_id = ? AND student_id = ? AND session_type = 'reviewer'
       ORDER BY updated_at DESC LIMIT 1`,
      [recordId, req.user.id]
    );

    if (existing.length) {
      const conv = existing[0];
      const messages = await loadMessages(conv.id);
      let conclusion = null;
      try { conclusion = conv.conclusion ? JSON.parse(conv.conclusion) : null; } catch (_) {}
      const idx = Math.min(Number(conv.current_topic) || 0, topics.length - 1);
      const answered = messages.filter(m => m.role === 'user').length;
      return success(res, {
        conversation_id: conv.id,
        question: messages.find(m => m.role === 'assistant')?.content || '',
        messages,
        topic: publicTopic(topics[idx], topics.length, idx),
        topics_total: topics.length,
        round: answered + 1,
        max_round: MAX_ROUND,
        resumed: true,
        finished: !!conclusion,
        conclusion
      });
    }

    const opening = await generateReviewerOpening({ topic: topics[0] });
    const title = `AI 考官复盘 · ${record.title || '本次答卷'}`.slice(0, 100);
    const [insert] = await pool.query(
      `INSERT INTO chat_conversation (student_id, course_id, title, session_type, record_id, current_topic)
       VALUES (?, ?, ?, 'reviewer', ?, 0) RETURNING id`,
      [req.user.id, record.course_id, title, recordId]
    );
    const conversationId = insert.insertId;

    await pool.query(
      `INSERT INTO chat_record (conversation_id, student_id, course_id, message, role, round_no, topic_index)
       VALUES (?, ?, ?, ?, 'assistant', 1, 0)`,
      [conversationId, req.user.id, record.course_id, opening.question]
    );

    success(res, {
      conversation_id: conversationId,
      question: opening.question,
      topic: publicTopic(topics[0], topics.length, 0),
      topics_total: topics.length,
      round: 1,
      max_round: MAX_ROUND,
      resumed: false
    }, '复盘已开始');
  } catch (err) {
    console.error(err);
    fail(res, '开启复盘失败');
  }
});

/**
 * POST /api/reviewer/turn
 * 学生回答：判断本题掌握度，给出解析，答完一题进入下一题
 */
router.post('/turn', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可参与复盘', 403);
  const conversationId = Number(req.body.conversation_id);
  const message = String(req.body.message || '').trim();
  if (!conversationId) return fail(res, '请指定复盘会话');
  if (!message) return fail(res, '请输入你的回答');
  if (message.length > 2000) return fail(res, '回答过长，请精简后再提交');

  try {
    const [convs] = await pool.query(
      `SELECT * FROM chat_conversation
       WHERE id = ? AND student_id = ? AND session_type = 'reviewer'`,
      [conversationId, req.user.id]
    );
    if (convs.length === 0) return fail(res, '复盘会话不存在');
    const conv = convs[0];
    if (conv.conclusion) return fail(res, '本次复盘已结束，可回看小结');

    const record = await loadRecord(conv.record_id);
    if (!record) return fail(res, '关联答卷不存在');

    let answers = {};
    try { answers = JSON.parse(record.student_answers || '{}') || {}; } catch (_) { answers = {}; }
    const questions = await loadQuestions(record.paper_id);
    const topics = buildReviewTopics(record, questions, answers);

    const curIdx = Math.min(Number(conv.current_topic) || 0, topics.length - 1);
    const topic = topics[curIdx];
    const nextTopic = topics[curIdx + 1] || null;

    const allMessages = await loadMessages(conversationId);
    const topicMessages = allMessages.filter(m => Number(m.topic_index) === curIdx);
    const round = topicMessages.filter(m => m.role === 'user').length + 1;
    const totalRounds = allMessages.filter(m => m.role === 'user').length + 1;

    await pool.query(
      `INSERT INTO chat_record (conversation_id, student_id, course_id, message, role, round_no, topic_index)
       VALUES (?, ?, ?, ?, 'user', ?, ?)`,
      [conversationId, req.user.id, conv.course_id, message, round, curIdx]
    );

    const result = await judgeReviewerTurn({
      topic,
      next_topic: nextTopic,
      history: topicMessages.map(m => ({ role: m.role, content: m.content })),
      answer: message,
      round,
      max_round: MAX_ROUND
    });

    const topicDone = result.topic_done || round >= MAX_ROUND_PER_TOPIC;
    const isLastRound = totalRounds >= MAX_ROUND;

    let nextQuestion = '';
    let nextIdx = curIdx;
    let finished = false;
    let conclusion = null;

    // 组装本轮回复：点评 + 本题解析（本题结束时给出）
    let reply = result.feedback || '';
    if (topicDone && result.explanation) {
      reply += `\n\n本题解析：${result.explanation}`;
      topic.status = result.judgement === 'solid' ? 'hit' : (result.judgement === 'partial' ? 'partial' : 'miss');
    }

    if (topicDone && nextTopic && !isLastRound) {
      const gen = result.next_question
        ? { question: result.next_question }
        : await generateReviewerOpening({ topic: nextTopic });
      nextQuestion = gen.question;
      nextIdx = curIdx + 1;
      reply += `\n\n下一题：${nextQuestion}`;
      await pool.query('UPDATE chat_conversation SET current_topic = ? WHERE id = ?', [nextIdx, conversationId]);
    } else if (!topicDone) {
      reply += `\n\n${result.next_question || '再具体说说你的判断依据？'}`;
    }

    if (topicDone && (!nextTopic || isLastRound)) {
      finished = true;
      conclusion = result.conclusion || {
        mastered: topics.filter(t => t.status === 'hit').map(t => `第 ${t.no} 题`),
        to_improve: topics.filter(t => t.status !== 'hit').map(t => `第 ${t.no} 题`),
        next_steps: ['把没讲清的题按解析重新做一遍', '完成一道同类变式题巩固']
      };
    }

    await pool.query(
      `INSERT INTO chat_record (conversation_id, student_id, course_id, message, role, judgement, round_no, topic_index)
       VALUES (?, ?, ?, ?, 'assistant', ?, ?, ?)`,
      [conversationId, req.user.id, conv.course_id, reply, result.judgement, round, curIdx]
    );
    await pool.query('UPDATE chat_conversation SET updated_at = NOW() WHERE id = ?', [conversationId]);

    let masteryUpdated = 0;
    if (finished) {
      await pool.query(
        'UPDATE chat_conversation SET conclusion = ? WHERE id = ?',
        [JSON.stringify(conclusion), conversationId]
      );
      try {
        masteryUpdated = await writeBackMastery(req.user.id, topics);
      } catch (wbErr) {
        console.error('复盘掌握度回写失败:', wbErr.message);
      }
    }

    success(res, {
      conversation_id: conversationId,
      judgement: result.judgement,
      judgement_label: JUDGEMENT_LABEL[result.judgement] || '',
      feedback: result.feedback || '',
      explanation: topicDone ? (result.explanation || '') : '',
      topic_done: topicDone,
      next_question: nextQuestion,
      done: finished,
      conclusion,
      topic: finished ? null : publicTopic(topics[nextIdx], topics.length, nextIdx),
      topics_total: topics.length,
      round,
      max_round: MAX_ROUND,
      mastery_updated: masteryUpdated
    });
  } catch (err) {
    console.error(err);
    fail(res, '提交回答失败');
  }
});

/**
 * GET /api/reviewer/:conversationId
 * 复盘详情：学生看自己的，教师看自己学生的，组长看全部
 */
router.get('/:conversationId', auth, async (req, res) => {
  const conversationId = Number(req.params.conversationId);
  if (!conversationId) return fail(res, '参数不合法');

  try {
    const [convs] = await pool.query(
      'SELECT * FROM chat_conversation WHERE id = ? AND session_type = ?',
      [conversationId, 'reviewer']
    );
    if (convs.length === 0) return fail(res, '复盘会话不存在');
    const conv = convs[0];

    const [students] = await pool.query('SELECT name, class_name FROM "user" WHERE id = ?', [conv.student_id]);
    const record = conv.record_id ? await loadRecord(conv.record_id) : null;

    if (req.user.role === 'student') {
      if (Number(conv.student_id) !== Number(req.user.id)) return fail(res, '无权限', 403);
    } else {
      const courseId = record?.course_id ?? conv.course_id;
      if (!(await canAccessCourse(req.user, courseId))) return fail(res, '无权限', 403);
    }

    const messages = await loadMessages(conversationId);
    let conclusion = null;
    try { conclusion = conv.conclusion ? JSON.parse(conv.conclusion) : null; } catch (_) {}

    success(res, {
      conversation: {
        id: conv.id,
        title: conv.title,
        student_id: conv.student_id,
        student_name: students[0]?.name || '',
        class_name: students[0]?.class_name || '',
        course_id: conv.course_id,
        record_id: conv.record_id,
        session_type: conv.session_type,
        create_time: conv.create_time,
        updated_at: conv.updated_at
      },
      paper: record ? { id: record.paper_id, title: record.title, score: record.score } : null,
      messages,
      conclusion,
      max_round: MAX_ROUND
    });
  } catch (err) {
    console.error(err);
    fail(res, '查询复盘详情失败');
  }
});

module.exports = router;
