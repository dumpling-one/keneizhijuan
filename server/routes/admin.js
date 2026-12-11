/**
 * 设备与操作监控（仅课程组长 leader）
 *
 * GET  /api/admin/activity            在线用户列表（最近 5 分钟活跃）
 * GET  /api/admin/logs                操作日志（可按 user_id 过滤，分页）
 * GET  /api/admin/rollback/preview    撤回预览：某用户创建了哪些可被撤回的数据
 * POST /api/admin/rollback            执行一键撤回（仅撤回该用户的"新建"类数据）
 */
const express = require('express');
const router = express.Router();
const pool = require('../utils/db');
const { success, fail } = require('../utils/response');
const { auth, roleCheck } = require('../middleware/auth');
const { deletePaperCascade } = require('../utils/paperSync');
const { deleteFile } = require('../utils/storage');
const { insertLog } = require('../middleware/audit');

// 本路由所有接口仅课程组长可用
router.use(auth, roleCheck('leader'));

/** 在线用户（最近 5 分钟有活跃） */
router.get('/activity', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, account, name, role, class_name, avatar, last_login_at, last_active_at, last_ip
       FROM "user"
       WHERE last_active_at > CURRENT_TIMESTAMP - INTERVAL '5 minutes'
       ORDER BY last_active_at DESC`
    );
    for (const u of rows) {
      const [src] = await pool.query(
        `SELECT source, client FROM operation_log WHERE user_id = ? ORDER BY id DESC LIMIT 1`, [u.id]
      );
      u.last_source = src[0]?.source || '';
      u.last_client = src[0]?.client || '';
      const [cnt] = await pool.query(
        `SELECT COUNT(*)::int AS c FROM operation_log WHERE user_id = ? AND created_at::date = CURRENT_DATE`, [u.id]
      );
      u.today_ops = cnt[0]?.c || 0;
    }
    success(res, rows);
  } catch (err) {
    console.error(err);
    fail(res, '查询在线用户失败');
  }
});

/** 操作日志列表（分页） */
router.get('/logs', async (req, res) => {
  try {
    const { user_id } = req.query;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const page_size = Math.min(100, Math.max(1, parseInt(req.query.page_size) || 30));

    let where = 'WHERE 1=1';
    const params = [];
    if (user_id) {
      where += ' AND l.user_id = ?';
      params.push(parseInt(user_id));
    }

    const [totalRows] = await pool.query(
      `SELECT COUNT(*)::int AS c FROM operation_log l ${where}`, params
    );
    const [list] = await pool.query(
      `SELECT l.*,
              COALESCE(NULLIF(l.user_name, ''), u.name) AS display_name,
              u.account AS display_account
       FROM operation_log l
       LEFT JOIN "user" u ON u.id = l.user_id
       ${where}
       ORDER BY l.id DESC
       LIMIT ? OFFSET ?`,
      [...params, page_size, (page - 1) * page_size]
    );

    success(res, {
      list,
      total: totalRows[0]?.c || 0,
      page,
      page_size
    });
  } catch (err) {
    console.error(err);
    fail(res, '查询操作日志失败');
  }
});

/** 撤回预览：列出该用户创建的、可被撤回的数据 */
router.get('/rollback/preview', async (req, res) => {
  const uid = parseInt(req.query.user_id);
  if (!uid) return fail(res, '缺少 user_id');
  try {
    const [papers] = await pool.query(
      `SELECT id, title, paper_type, create_time FROM paper WHERE create_by = ? ORDER BY id DESC`, [uid]
    );
    const [resources] = await pool.query(
      `SELECT id, file_name, create_time FROM course_resource WHERE uploader_id = ? ORDER BY id DESC`, [uid]
    );
    const [chats] = await pool.query(
      `SELECT id, title, create_time FROM chat_conversation WHERE student_id = ? ORDER BY id DESC`, [uid]
    );
    success(res, {
      paper_count: papers.length,
      papers,
      resource_count: resources.length,
      resources,
      chat_count: chats.length,
      chats
    });
  } catch (err) {
    console.error(err);
    fail(res, '撤回预览失败');
  }
});

/**
 * 执行一键撤回：仅撤回该用户的"新建"类数据
 * - 试卷（含级联删除题目 / 答卷 / 徽章）
 * - 课程资源（含对象存储文件）
 * - 该学生的答疑对话
 * 并把该用户的 create 类日志标记为 rolled_back，同时记一条撤回操作日志。
 */
router.post('/rollback', async (req, res) => {
  const uid = parseInt(req.body.user_id);
  if (!uid) return fail(res, '缺少 user_id');
  if (uid === req.user.id) return fail(res, '不能撤回自己的操作');

  try {
    const summary = { papers: 0, resources: 0, chats: 0 };

    // 1. 试卷：级联删除（题目、答卷、徽章）+ 删除试卷文件
    const [papers] = await pool.query(
      `SELECT id, file_path FROM paper WHERE create_by = ?`, [uid]
    );
    for (const p of papers) {
      await deletePaperCascade(p.id);
      if (p.file_path) {
        try { await deleteFile(p.file_path); } catch (_) {}
      }
      summary.papers++;
    }

    // 2. 课程资源
    const [resources] = await pool.query(
      `SELECT id, file_path FROM course_resource WHERE uploader_id = ?`, [uid]
    );
    for (const r of resources) {
      if (r.file_path) {
        try { await deleteFile(r.file_path); } catch (_) {}
      }
      await pool.query(`DELETE FROM course_resource WHERE id = ?`, [r.id]);
      summary.resources++;
    }

    // 3. 答疑对话（仅学生，按 student_id）
    const [chats] = await pool.query(
      `SELECT id FROM chat_conversation WHERE student_id = ?`, [uid]
    );
    if (chats.length) {
      const ids = chats.map(c => c.id);
      await pool.query(`DELETE FROM chat_record WHERE conversation_id IN (?)`, [ids]);
      await pool.query(`DELETE FROM chat_conversation WHERE id IN (?)`, [ids]);
    }
    summary.chats = chats.length;

    // 4. 标记该用户的 create 类日志为已撤回
    await pool.query(
      `UPDATE operation_log SET status = 'rolled_back'
       WHERE user_id = ? AND action = 'create' AND status = 'active'`, [uid]
    );

    // 5. 记一条撤回操作日志（操作者为当前 leader）
    await insertLog({
      user_id: req.user.id,
      role: req.user.role,
      action: 'rollback',
      entity_type: 'user',
      entity_id: String(uid),
      method: 'POST',
      path: '/api/admin/rollback',
      label: `撤回用户 #${uid} 的新建操作`,
      detail: summary
    });

    success(res, summary, '撤回完成');
  } catch (err) {
    console.error('撤回失败:', err);
    fail(res, '撤回失败：' + err.message);
  }
});

module.exports = router;
