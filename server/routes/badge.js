/**
 * 徽章中心：考前练习激励 + 学习里程碑
 */
const express = require('express');
const router = express.Router();
const pool = require('../utils/db');
const { success, fail } = require('../utils/response');
const { auth } = require('../middleware/auth');

const BADGES = [
  { code: 'first_practice', name: '初次练习', icon: '初', color: '#67c23a', description: '完成第 1 次考前练习' },
  { code: 'practice_3', name: '勤学新星', icon: '勤', color: '#409eff', description: '累计完成 3 次考前练习' },
  { code: 'practice_10', name: '练习达人', icon: '达', color: '#9b59b6', description: '累计完成 10 次考前练习' },
  { code: 'practice_excellent', name: '优秀练习生', icon: '优', color: '#e6a23c', description: '单次考前练习达到 90 分' },
  { code: 'practice_perfect', name: '满分学霸', icon: '冠', color: '#f56c6c', description: '单次考前练习获得 100 分' },
  { code: 'pre_test_pass', name: '摸底达标', icon: '标', color: '#2b78e4', description: '摸底模拟考达到 60 分' },
  { code: 'final_unlock', name: '终结挑战者', icon: '闯', color: '#00a8a8', description: '解锁终结性考试' },
  { code: 'final_pass', name: '终结优胜', icon: '胜', color: '#d4a017', description: '终结性考试达到 60 分' }
];

async function awardBadge(studentId, code, paperId) {
  const def = BADGES.find(b => b.code === code);
  if (!def) return null;
  const [result] = await pool.query(
    'INSERT INTO student_badge (student_id, badge_code, source_paper_id) VALUES (?, ?, ?) ON CONFLICT (student_id, badge_code) DO NOTHING',
    [studentId, code, paperId || null]
  );
  return result.affectedRows > 0 ? def : null;
}

/**
 * 提交答卷后自动评估徽章
 */
async function awardForSubmission(studentId, paper, totalScore, isPass) {
  const earned = [];
  const push = async (code) => {
    const badge = await awardBadge(studentId, code, paper.id);
    if (badge) earned.push(badge);
  };

  if (paper.paper_type === 'daily_practice') {
    const [rows] = await pool.query(
      `SELECT COUNT(*) AS cnt FROM student_paper_record spr
       JOIN paper p ON spr.paper_id = p.id
       WHERE spr.student_id = ? AND p.paper_type = 'daily_practice'`,
      [studentId]
    );
    const count = rows[0].cnt;
    if (count >= 1) await push('first_practice');
    if (count >= 3) await push('practice_3');
    if (count >= 10) await push('practice_10');
    if (totalScore >= 90) await push('practice_excellent');
    if (totalScore >= 100) await push('practice_perfect');
  }

  if (paper.paper_type === 'pre_test' && isPass === 1) await push('pre_test_pass');
  if ((paper.paper_type === 'pre_test' || paper.paper_type === 'practice') && isPass === 1) {
    await push('final_unlock');
  }
  if (paper.paper_type === 'final_test' && isPass === 1) await push('final_pass');

  return earned;
}

/**
 * 成绩/试卷数据变化后，按学生当前全局有效数据重算徽章：
 * - 不再满足条件的徽章收回
 * - 仍满足但缺失的徽章补发（保证回退后达标可重新获得）
 */
async function syncStudentBadges(studentId) {
  const [[daily]] = await pool.query(
    `SELECT COUNT(*) AS cnt, COALESCE(MAX(spr.score), 0) AS best
     FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id
     WHERE spr.student_id = ? AND p.paper_type = 'daily_practice' AND spr.score > 0`,
    [studentId]
  );
  const [[pre]] = await pool.query(
    `SELECT COUNT(*) AS c FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id
     WHERE spr.student_id = ? AND p.paper_type = 'pre_test' AND spr.score >= 60`,
    [studentId]
  );
  const [[fin]] = await pool.query(
    `SELECT COUNT(*) AS c FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id
     WHERE spr.student_id = ? AND p.paper_type = 'final_test' AND spr.score >= 60`,
    [studentId]
  );
  const [[unlock]] = await pool.query(
    'SELECT COUNT(*) AS c FROM student_course_permission WHERE student_id = ? AND is_final_exam_unlock = 1',
    [studentId]
  );

  const eligible = new Set();
  if (daily.cnt >= 1) eligible.add('first_practice');
  if (daily.cnt >= 3) eligible.add('practice_3');
  if (daily.cnt >= 10) eligible.add('practice_10');
  if (daily.best >= 90) eligible.add('practice_excellent');
  if (daily.best >= 100) eligible.add('practice_perfect');
  if (pre.c >= 1) eligible.add('pre_test_pass');
  if (unlock.c >= 1) eligible.add('final_unlock');
  if (fin.c >= 1) eligible.add('final_pass');

  const revokeCodes = BADGES.map(b => b.code).filter(code => !eligible.has(code));
  if (revokeCodes.length) {
    await pool.query(
      'DELETE FROM student_badge WHERE student_id = ? AND badge_code IN (?)',
      [studentId, revokeCodes]
    );
  }
  for (const code of eligible) {
    await pool.query(
      'INSERT INTO student_badge (student_id, badge_code, source_paper_id) VALUES (?, ?, NULL) ON CONFLICT (student_id, badge_code) DO NOTHING',
      [studentId, code]
    );
  }
  return { eligible: Array.from(eligible), revoked: revokeCodes };
}

/**
 * GET /api/badge/my
 * 我的徽章墙 + 练习统计
 */
router.get('/my', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可查看徽章');
  try {
    const [earnedRows] = await pool.query(
      'SELECT badge_code, create_time FROM student_badge WHERE student_id = ?',
      [req.user.id]
    );
    const earnedMap = new Map(earnedRows.map(r => [r.badge_code, r.create_time]));

    const [statsRows] = await pool.query(
      `SELECT COUNT(*) AS practice_count, COALESCE(MAX(spr.score), 0) AS best_score
       FROM student_paper_record spr JOIN paper p ON spr.paper_id = p.id
       WHERE spr.student_id = ? AND p.paper_type = 'daily_practice'`,
      [req.user.id]
    );

    success(res, {
      badges: BADGES.map(b => ({
        ...b,
        earned: earnedMap.has(b.code),
        earn_time: earnedMap.get(b.code) || null
      })),
      earned_count: earnedRows.length,
      total_count: BADGES.length,
      practice_count: statsRows[0].practice_count,
      best_score: statsRows[0].best_score
    });
  } catch (err) {
    console.error(err);
    fail(res, '获取徽章失败');
  }
});

module.exports = { router, awardForSubmission, syncStudentBadges, BADGES };
