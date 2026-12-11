/**
 * 试卷删除后的数据链同步：
 * 1. 清理该试卷的作答记录、题目、错题解析缓存
 * 2. 收回由该试卷产生的徽章
 * 3. 按剩余有效成绩重算终结考试解锁资格
 * 4. 重新核对并补发仍满足条件的徽章
 */
const pool = require('./db');
const { syncStudentBadges } = require('../routes/badge');

// 按剩余摸底/补练成绩重算某学生某课程的终结解锁资格
async function recalcFinalUnlock(studentId, courseId) {
  const [rows] = await pool.query(
    `SELECT spr.id FROM student_paper_record spr
     JOIN paper p ON p.id = spr.paper_id
     WHERE spr.student_id = ? AND p.course_id = ?
       AND p.paper_type IN ('pre_test', 'practice') AND spr.is_pass = 1
     LIMIT 1`,
    [studentId, courseId]
  );
  const unlocked = rows.length > 0;
  if (unlocked) {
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
  }
  return unlocked;
}

async function deletePaperCascade(paperId) {
  const [papers] = await pool.query(
    'SELECT id, course_id, paper_type, file_path FROM paper WHERE id = ?',
    [paperId]
  );
  if (!papers.length) return null;
  const paper = papers[0];

  const [records] = await pool.query(
    'SELECT id, student_id FROM student_paper_record WHERE paper_id = ?',
    [paperId]
  );
  const studentIds = Array.from(new Set(records.map(r => r.student_id)));
  const recordIds = records.map(r => r.id);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // 错题解析缓存（表可能尚未创建，失败不阻断）
    if (recordIds.length) {
      try {
        await conn.query('DELETE FROM wrong_question_analysis WHERE record_id IN (?)', [recordIds]);
      } catch (_) {}
    }
    // 由该试卷产生的徽章
    await conn.query('DELETE FROM student_badge WHERE source_paper_id = ?', [paperId]);
    await conn.query('DELETE FROM student_paper_record WHERE paper_id = ?', [paperId]);
    await conn.query('DELETE FROM question WHERE paper_id = ?', [paperId]);
    await conn.query('DELETE FROM paper WHERE id = ?', [paperId]);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    conn.release();
    throw err;
  }
  conn.release();

  // 事务提交后按剩余数据重算资格与徽章
  for (const sid of studentIds) {
    await recalcFinalUnlock(sid, paper.course_id);
    await syncStudentBadges(sid);
  }

  return { paper, studentIds };
}

module.exports = { deletePaperCascade, recalcFinalUnlock, syncStudentBadges };
