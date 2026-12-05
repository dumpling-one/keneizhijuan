/**
 * 知识点接口
 * - 教师/Leader：按课程资料 AI 分层生成知识点树，编辑/重新生成解析、重点标记
 * - 学生：查看教师整理的知识点，可在个人账号下覆盖解析与重点标记（仅本人可见）
 */
const express = require('express');
const router = express.Router();
const path = require('path');
const pool = require('../utils/db');
const { success, fail } = require('../utils/response');
const { auth } = require('../middleware/auth');
const { extractText } = require('../utils/fileText');
const { generateKnowledgeTree, generateKnowledgeExplanation } = require('../agents/doubao');

const { readFile } = require('../utils/storage');

async function getCourse(courseId) {
  const [rows] = await pool.query(
    `SELECT c.*, t.name AS teacher_name FROM course c
     LEFT JOIN "user" t ON c.teacher_id = t.id WHERE c.id = ?`,
    [courseId]
  );
  return rows[0] || null;
}

/** 校验课程访问权限：leader 全部；teacher 仅本人课程；student 仅已加入课程 */
async function checkCourseAccess(req, courseId) {
  const course = await getCourse(courseId);
  if (!course) return { ok: false, msg: '课程不存在' };
  if (req.user.role === 'leader') return { ok: true, course };
  if (req.user.role === 'teacher') {
    if (course.teacher_id !== req.user.id) return { ok: false, msg: '无权限访问该课程' };
    return { ok: true, course };
  }
  const [joined] = await pool.query(
    'SELECT id FROM student_course WHERE course_id = ? AND student_id = ?',
    [courseId, req.user.id]
  );
  if (!joined.length) return { ok: false, msg: '未加入该课程' };
  return { ok: true, course };
}

/** 读取指定资料（或全部可用资料）的正文，用于 AI 解析 */
async function gatherMaterialText(courseId, resourceIds) {
  let sql = `SELECT id, file_name, file_path, file_type FROM course_resource
             WHERE course_id = ? AND is_available = 1`;
  const params = [courseId];
  if (Array.isArray(resourceIds) && resourceIds.length) {
    sql += ` AND id IN (${resourceIds.map(() => '?').join(',')})`;
    params.push(...resourceIds);
  }
  sql += ' ORDER BY id';

  const [resources] = await pool.query(sql, params);
  // 多份资料时按份均分字符预算，保证每份资料（每个章节）都能进入解析
  const perFileLimit = Math.min(6000, Math.max(1500, Math.floor(30000 / Math.max(resources.length, 1))));
  const items = [];
  for (const r of resources) {
    let body = '';
    try {
      const buf = await readFile(r.file_path);
      body = buf ? await extractText(buf, r.file_type || path.extname(r.file_name)) : '';
    } catch (_) {
      body = '';
    }
    if (body && body.trim()) {
      items.push({ id: r.id, name: r.file_name, text: body.slice(0, perFileLimit) });
    }
  }
  return {
    items,
    names: items.map(i => i.name),
    text: items.map(i => `【资料】${i.name}\n${i.text}`).join('\n\n').slice(0, 30000),
    usable: items.length > 0
  };
}

function buildTree(points, overrideMap) {
  const map = {};
  points.forEach(p => {
    const base = {
      id: p.id,
      course_id: p.course_id,
      parent_id: p.parent_id,
      name: p.name,
      explanation: p.explanation || '',
      is_key: p.is_key ? 1 : 0,
      sort_order: p.sort_order || 0,
      source_resource_id: p.source_resource_id,
      resource_name: p.resource_name || null,
      updated_at: p.updated_at,
      children: []
    };
    if (overrideMap) {
      const ov = overrideMap[p.id];
      const hasExplanation = ov && ov.explanation !== null && ov.explanation !== undefined;
      const hasKey = ov && ov.is_key !== null && ov.is_key !== undefined;
      base.teacher_explanation = p.explanation || '';
      base.teacher_is_key = p.is_key ? 1 : 0;
      base.explanation = hasExplanation ? ov.explanation : (p.explanation || '');
      base.is_key = hasKey ? (ov.is_key ? 1 : 0) : (p.is_key ? 1 : 0);
      base.has_override = !!(hasExplanation || hasKey);
      base.override_explanation = hasExplanation ? ov.explanation : null;
      base.override_is_key = hasKey ? (ov.is_key ? 1 : 0) : null;
      base.override_updated_at = ov?.updated_at || null;
      base.teacher_updated_at = p.updated_at;
    }
    map[p.id] = base;
  });

  const tree = [];
  points.forEach(p => {
    if (p.parent_id === 0) tree.push(map[p.id]);
    else if (map[p.parent_id]) map[p.parent_id].children.push(map[p.id]);
  });
  return tree;
}

/**
 * GET /api/knowledge/tree?course_id=xx
 * 知识点树（学生返回合并个人覆盖后的结果）
 */
router.get('/tree', auth, async (req, res) => {
  const courseId = Number(req.query.course_id);
  if (!courseId) return fail(res, '请指定课程');

  try {
    const access = await checkCourseAccess(req, courseId);
    if (!access.ok) return fail(res, access.msg);

    const [points] = await pool.query(
      `SELECT kp.*, cr.file_name AS resource_name
       FROM knowledge_point kp
       LEFT JOIN course_resource cr ON kp.source_resource_id = cr.id
       WHERE kp.course_id = ?
       ORDER BY kp.parent_id ASC, kp.sort_order ASC, kp.id ASC`,
      [courseId]
    );

    let overrideMap = null;
    if (req.user.role === 'student') {
      const [overrides] = await pool.query(
        `SELECT o.* FROM student_knowledge_override o
         JOIN knowledge_point kp ON o.knowledge_point_id = kp.id
         WHERE o.student_id = ? AND kp.course_id = ?`,
        [req.user.id, courseId]
      );
      overrideMap = {};
      overrides.forEach(o => { overrideMap[o.knowledge_point_id] = o; });
    }

    success(res, buildTree(points, overrideMap));
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * POST /api/knowledge/generate
 * 基于课程资料 AI 生成知识点结构
 * body: { course_id, resource_ids?: number[], mode?: 'replace' | 'append' }
 */
router.post('/generate', auth, async (req, res) => {
  if (req.user.role === 'student') return fail(res, '无权限', 403);
  const courseId = Number(req.body.course_id);
  const resourceIds = Array.isArray(req.body.resource_ids)
    ? req.body.resource_ids.map(Number).filter(Boolean)
    : [];
  const mode = req.body.mode === 'append' ? 'append' : 'replace';
  if (!courseId) return fail(res, '请指定课程');

  try {
    const access = await checkCourseAccess(req, courseId);
    if (!access.ok) return fail(res, access.msg);

    const material = await gatherMaterialText(courseId, resourceIds);
    if (!material.usable) {
      return fail(res, '所选资料无法提取文本，请改用 PPT/讲义类文件，或检查文件内容');
    }

    // 多份资料时按批解析，避免一次请求资料过长导致部分章节被截断
    const BATCH_SIZE = 5;
    const batches = [];
    for (let i = 0; i < material.items.length; i += BATCH_SIZE) {
      batches.push(material.items.slice(i, i + BATCH_SIZE));
    }

    const mergedRoots = new Map();
    let hierarchyType = 'mixed';
    let failedBatches = 0;

    for (const batch of batches) {
      const generated = await generateKnowledgeTree({
        courseName: access.course.course_name,
        materialText: batch.map(it => `【资料】${it.name}\n${it.text}`).join('\n\n'),
        materialNames: batch.map(it => it.name)
      });
      if (!generated || !generated.nodes?.length) {
        failedBatches++;
        continue;
      }
      if (hierarchyType === 'mixed' && generated.hierarchy_type !== 'mixed') {
        hierarchyType = generated.hierarchy_type;
      }
      for (const node of generated.nodes) {
        if (mergedRoots.has(node.name)) {
          mergedRoots.get(node.name).children.push(...(node.children || []));
        } else {
          mergedRoots.set(node.name, node);
        }
      }
    }

    const generatedNodes = [...mergedRoots.values()];
    if (!generatedNodes.length) {
      return fail(res, 'AI 解析失败或未识别到知识点，请稍后重试或检查资料内容');
    }
    const generated = { hierarchy_type: hierarchyType, nodes: generatedNodes };

    const conn = await pool.getConnection();
    let count = 0;
    try {
      await conn.beginTransaction();

      if (mode === 'replace') {
        await conn.query(
          `DELETE o FROM student_knowledge_override o
           JOIN knowledge_point kp ON o.knowledge_point_id = kp.id
           WHERE kp.course_id = ?`,
          [courseId]
        );
        await conn.query(
          `DELETE km FROM knowledge_master km
           JOIN knowledge_point kp ON km.knowledge_point_id = kp.id
           WHERE kp.course_id = ?`,
          [courseId]
        );
        await conn.query(
          `UPDATE question q JOIN knowledge_point kp ON q.knowledge_point_id = kp.id
           SET q.knowledge_point_id = NULL WHERE kp.course_id = ?`,
          [courseId]
        );
        await conn.query('DELETE FROM knowledge_point WHERE course_id = ?', [courseId]);
      }

      const sourceId = resourceIds.length === 1 ? resourceIds[0] : null;

      async function insertNodes(nodes, parentId, depth) {
        if (depth > 2) return;
        for (let i = 0; i < nodes.length; i++) {
          const node = nodes[i];
          const name = String(node.name || '').trim().slice(0, 100);
          if (!name) continue;
          const [result] = await conn.query(
            `INSERT INTO knowledge_point
             (course_id, parent_id, name, explanation, is_key, sort_order, source_resource_id)
             VALUES (?, ?, ?, ?, 0, ?, ?) RETURNING id`,
            [courseId, parentId, name, String(node.explanation || '').slice(0, 20000), i, sourceId]
          );
          count++;
          if (Array.isArray(node.children) && node.children.length) {
            await insertNodes(node.children, result.insertId, depth + 1);
          }
        }
      }

      await insertNodes(generated.nodes, 0, 0);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const msg = failedBatches
      ? `已生成 ${count} 个知识点，另有 ${failedBatches} 批资料未能解析`
      : `已生成 ${count} 个知识点`;
    success(res, {
      count,
      hierarchy_type: generated.hierarchy_type,
      mode,
      failed_batches: failedBatches,
      resource_names: material.names
    }, msg);
  } catch (err) {
    console.error('知识点生成失败:', err);
    fail(res, '生成失败，请稍后重试');
  }
});

/**
 * POST /api/knowledge/add
 * 新增知识点
 */
router.post('/add', auth, async (req, res) => {
  if (req.user.role === 'student') return fail(res, '无权限', 403);
  const courseId = Number(req.body.course_id);
  const parentId = Number(req.body.parent_id) || 0;
  const name = String(req.body.name || '').trim();
  if (!courseId || !name) return fail(res, '请填写完整');

  try {
    const access = await checkCourseAccess(req, courseId);
    if (!access.ok) return fail(res, access.msg);
    if (parentId) {
      const [parents] = await pool.query(
        'SELECT id FROM knowledge_point WHERE id = ? AND course_id = ?',
        [parentId, courseId]
      );
      if (!parents.length) return fail(res, '父节点不存在');
    }

    const [maxRow] = await pool.query(
      'SELECT COALESCE(MAX(sort_order), -1) AS maxOrder FROM knowledge_point WHERE course_id = ? AND parent_id = ?',
      [courseId, parentId]
    );
    await pool.query(
      `INSERT INTO knowledge_point
       (course_id, parent_id, name, explanation, is_key, sort_order)
       VALUES (?, ?, ?, ?, 0, ?)`,
      [courseId, parentId, name.slice(0, 100), String(req.body.explanation || '').slice(0, 20000), (maxRow[0]?.maxOrder ?? -1) + 1]
    );
    success(res, null, '添加成功');
  } catch (err) {
    console.error(err);
    fail(res, '添加失败');
  }
});

/**
 * PUT /api/knowledge/:id
 * 编辑知识点（名称 / 父节点 / 解析 / 重点标记）
 */
router.put('/:id', auth, async (req, res) => {
  if (req.user.role === 'student') return fail(res, '学生请使用个人修改接口', 403);
  const id = Number(req.params.id);

  try {
    const [rows] = await pool.query('SELECT * FROM knowledge_point WHERE id = ?', [id]);
    if (!rows.length) return fail(res, '知识点不存在');
    const point = rows[0];
    const access = await checkCourseAccess(req, point.course_id);
    if (!access.ok) return fail(res, access.msg);

    const updates = [];
    const params = [];

    if (req.body.name !== undefined) {
      const name = String(req.body.name || '').trim();
      if (!name) return fail(res, '名称不能为空');
      updates.push('name = ?');
      params.push(name.slice(0, 100));
    }
    if (req.body.parent_id !== undefined) {
      const parentId = Number(req.body.parent_id) || 0;
      if (parentId === id) return fail(res, '父节点不能是自己');
      if (parentId) {
        const [parents] = await pool.query(
          'SELECT id FROM knowledge_point WHERE id = ? AND course_id = ?',
          [parentId, point.course_id]
        );
        if (!parents.length) return fail(res, '父节点不存在');
      }
      updates.push('parent_id = ?');
      params.push(parentId);
    }
    if (req.body.explanation !== undefined) {
      updates.push('explanation = ?');
      params.push(String(req.body.explanation || '').slice(0, 20000));
    }
    if (req.body.is_key !== undefined) {
      updates.push('is_key = ?');
      params.push(req.body.is_key ? 1 : 0);
    }
    if (req.body.sort_order !== undefined) {
      updates.push('sort_order = ?');
      params.push(Number(req.body.sort_order) || 0);
    }
    if (!updates.length) return fail(res, '无更新内容');

    params.push(id);
    await pool.query(`UPDATE knowledge_point SET ${updates.join(', ')} WHERE id = ?`, params);
    success(res, null, '修改成功');
  } catch (err) {
    console.error(err);
    fail(res, '修改失败');
  }
});

/**
 * POST /api/knowledge/:id/explanation
 * AI 生成 / 重新生成单个知识点的解析并保存
 */
router.post('/:id/explanation', auth, async (req, res) => {
  if (req.user.role === 'student') return fail(res, '无权限', 403);
  const id = Number(req.params.id);

  try {
    const [rows] = await pool.query('SELECT * FROM knowledge_point WHERE id = ?', [id]);
    if (!rows.length) return fail(res, '知识点不存在');
    const point = rows[0];
    const access = await checkCourseAccess(req, point.course_id);
    if (!access.ok) return fail(res, access.msg);

    // 拼接层级路径
    const [allPoints] = await pool.query(
      'SELECT id, parent_id, name FROM knowledge_point WHERE course_id = ?',
      [point.course_id]
    );
    const byId = {};
    allPoints.forEach(p => { byId[p.id] = p; });
    const pathNames = [point.name];
    let cursor = byId[point.parent_id];
    let guard = 0;
    while (cursor && guard < 10) {
      pathNames.unshift(cursor.name);
      cursor = byId[cursor.parent_id];
      guard++;
    }

    const material = await gatherMaterialText(point.course_id, null);
    const explanation = await generateKnowledgeExplanation({
      courseName: access.course.course_name,
      pointName: point.name,
      pathText: pathNames.join(' / '),
      materialText: material.text
    });
    if (!explanation) return fail(res, 'AI 生成失败，请稍后重试');

    await pool.query('UPDATE knowledge_point SET explanation = ? WHERE id = ?', [explanation, id]);
    success(res, { explanation }, '解析已生成');
  } catch (err) {
    console.error('解析生成失败:', err);
    fail(res, '生成失败，请稍后重试');
  }
});

/**
 * DELETE /api/knowledge/:id
 * 删除知识点及其所有子节点
 */
router.delete('/:id', auth, async (req, res) => {
  if (req.user.role === 'student') return fail(res, '无权限', 403);
  const id = Number(req.params.id);

  try {
    const [rows] = await pool.query('SELECT course_id FROM knowledge_point WHERE id = ?', [id]);
    if (!rows.length) return fail(res, '知识点不存在');
    const courseId = rows[0].course_id;
    const access = await checkCourseAccess(req, courseId);
    if (!access.ok) return fail(res, access.msg);

    const [allPoints] = await pool.query(
      'SELECT id, parent_id FROM knowledge_point WHERE course_id = ?',
      [courseId]
    );
    const childMap = {};
    allPoints.forEach(p => {
      (childMap[p.parent_id] = childMap[p.parent_id] || []).push(p.id);
    });

    const ids = [];
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop();
      ids.push(cur);
      (childMap[cur] || []).forEach(c => stack.push(c));
    }
    if (!ids.length) return fail(res, '知识点不存在');

    const placeholders = ids.map(() => '?').join(',');
    await pool.query(`DELETE FROM student_knowledge_override WHERE knowledge_point_id IN (${placeholders})`, ids);
    await pool.query(`DELETE FROM knowledge_master WHERE knowledge_point_id IN (${placeholders})`, ids);
    await pool.query(`UPDATE question SET knowledge_point_id = NULL WHERE knowledge_point_id IN (${placeholders})`, ids);
    await pool.query(`DELETE FROM knowledge_point WHERE id IN (${placeholders})`, ids);

    success(res, null, '删除成功');
  } catch (err) {
    console.error(err);
    fail(res, '删除失败');
  }
});

/**
 * PUT /api/knowledge/:id/personal
 * 学生个人修改（解析 / 重点标记），仅本人可见
 */
router.put('/:id/personal', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可使用个人修改', 403);
  const id = Number(req.params.id);

  try {
    const [rows] = await pool.query('SELECT course_id FROM knowledge_point WHERE id = ?', [id]);
    if (!rows.length) return fail(res, '知识点不存在');
    const access = await checkCourseAccess(req, rows[0].course_id);
    if (!access.ok) return fail(res, access.msg);

    const explanation = req.body.explanation === undefined ? null : String(req.body.explanation || '').slice(0, 20000);
    const isKey = req.body.is_key === undefined || req.body.is_key === null
      ? null
      : (req.body.is_key ? 1 : 0);

    await pool.query(
      `INSERT INTO student_knowledge_override (student_id, knowledge_point_id, explanation, is_key)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (student_id, knowledge_point_id) DO UPDATE SET explanation = EXCLUDED.explanation, is_key = EXCLUDED.is_key`,
      [req.user.id, id, explanation, isKey]
    );
    success(res, null, '个人修改已保存（仅自己可见）');
  } catch (err) {
    console.error(err);
    fail(res, '保存失败');
  }
});

/**
 * DELETE /api/knowledge/:id/personal
 * 学生恢复为教师版本
 */
router.delete('/:id/personal', auth, async (req, res) => {
  if (req.user.role !== 'student') return fail(res, '仅学生可使用个人修改', 403);
  try {
    await pool.query(
      'DELETE FROM student_knowledge_override WHERE student_id = ? AND knowledge_point_id = ?',
      [req.user.id, Number(req.params.id)]
    );
    success(res, null, '已恢复为教师版本');
  } catch (err) {
    console.error(err);
    fail(res, '恢复失败');
  }
});

module.exports = router;
