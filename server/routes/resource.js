/**
 * 课程资源接口
 * 上传后自动触发【🔴豆包文档解析智能体】
 */
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const pool = require('../utils/db');
const { success, fail } = require('../utils/response');
const { auth } = require('../middleware/auth');
const { extractText } = require('../utils/fileText');
const { saveFile, readFile, deleteFile } = require('../utils/storage');

const UPLOAD_DIR = path.join(__dirname, '../../uploads');
try {
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
} catch (err) {
  // 云端函数文件系统只读时忽略，资源文件实际存对象存储
  console.warn('本地上传目录不可写，已忽略:', err.message);
}

const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allow = [
      '.pdf', '.ppt', '.pptx', '.doc', '.docx', '.txt', '.java', '.md',
      '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'
    ];
    if (allow.includes(path.extname(file.originalname).toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('不支持的文件类型'));
    }
  }
});

/**
 * 资料分类规则（不再依赖 AI 解析结果）：
 * - PPT / PPTX 一律归为 PPT 类；
 * - Word / PDF / TXT 等根据文件名与正文内容识别：题目特征明显归为习题类，否则为讲义类；
 * - 图片类资料归为讲义类。
 */
const PPT_EXTS = ['.ppt', '.pptx'];
const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'];
const EXERCISE_NAME_HINTS = [
  '习题', '练习', '试题', '试卷', '作业', '答案', '题库',
  '单选', '多选', '判断', '填空', '测验', '测试',
  'exercise', 'quiz', 'homework', 'question', 'test'
];
const EXERCISE_CONTENT_PATTERNS = [
  /单\s*选\s*题/g, /多\s*选\s*题/g, /填\s*空\s*题/g, /判\s*断\s*题/g,
  /简\s*答\s*题/g, /编\s*程\s*题/g, /计\s*算\s*题/g, /问\s*答\s*题/g,
  /[（(]\s*[A-D]\s*[）)]/g, /答案\s*[:：]/g, /【答案】/g, /第\s*\d+\s*题/g
];
const COURSE_CONTENT_PATTERNS = [
  /教学(目标|设计|内容)/g, /本章|章节/g, /知识点/g, /重点|难点/g,
  /案例|实例|实验/g, /概述|小结|总结/g, /课时|目录/g
];

function countMatches(text, patterns) {
  return patterns.reduce((sum, re) => {
    const matched = text.match(re);
    return sum + (matched ? matched.length : 0);
  }, 0);
}

function classifyByContent(fileName, text) {
  const ext = path.extname(fileName).toLowerCase();
  if (PPT_EXTS.includes(ext)) return 'PPT类';
  if (IMAGE_EXTS.includes(ext)) return '讲义类';

  const nameHit = EXERCISE_NAME_HINTS.some(k => fileName.toLowerCase().includes(k));
  if (!text || !text.trim()) return nameHit ? '习题类' : '讲义类';

  const sample = text.slice(0, 8000);
  const exerciseScore = countMatches(sample, EXERCISE_CONTENT_PATTERNS) + (nameHit ? 10 : 0);
  const courseScore = countMatches(sample, COURSE_CONTENT_PATTERNS) + (nameHit ? 0 : 1);

  return exerciseScore >= 6 && exerciseScore > courseScore * 1.3 ? '习题类' : '讲义类';
}

function decodeFileName(name) {
  try {
    const decoded = Buffer.from(name, 'latin1').toString('utf8');
    return decoded.includes('\uFFFD') ? name : decoded;
  } catch {
    return name;
  }
}

/**
 * POST /api/resource/upload
 * 上传课程资料：按文件类型 + 正文内容自动归类并完成内容解析
 */
router.post('/upload', auth, upload.single('file'), async (req, res) => {
  if (!req.file) return fail(res, '请选择文件');
  const { course_id } = req.body;
  if (!course_id) return fail(res, '请指定课程');

  try {
    // 权限检查
    if (req.user.role === 'teacher') {
      const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [course_id]);
      if (courses.length === 0 || courses[0].teacher_id !== req.user.id) {
        return fail(res, '无权限上传到此课程');
      }
    }

    const originalName = decodeFileName(req.file.originalname);
    const ext = path.extname(originalName).toLowerCase();

    // 先提取正文，用于内容识别分类，同时作为资料解析状态依据
    let contentText = '';
    try {
      contentText = await extractText(req.file.buffer, ext.replace('.', ''));
    } catch (err) {
      console.error('资料文本提取失败:', err.message);
    }

    const category = classifyByContent(originalName, contentText);
    const parseStatus = contentText && contentText.trim().length >= 20 ? 'success' : 'empty';

    // 文件存入对象存储（本地开发回退到 uploads 目录）
    const stored = await saveFile(req.file.buffer, originalName, 'resources');

    const [result] = await pool.query(
      `INSERT INTO course_resource
       (course_id, file_name, file_path, file_type, category, uploader_id, parse_status)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [course_id, originalName, stored.key, ext.slice(1), category, req.user.id, parseStatus]
    );

    const statusText = parseStatus === 'success' ? '内容解析完成' : '未提取到文本内容';
    success(res, { id: result.insertId, category, parse_status: parseStatus },
      `上传成功，已归类为${category}，${statusText}`);
  } catch (err) {
    console.error(err);
    fail(res, '上传失败');
  }
});

/**
 * POST /api/resource/:id/reparse
 * 重新识别资料分类与解析状态（用于修复历史资料）
 */
router.post('/:id/reparse', auth, async (req, res) => {
  if (req.user.role === 'student') return fail(res, '无权限', 403);
  try {
    const [rows] = await pool.query(
      'SELECT id, course_id, file_name, file_path FROM course_resource WHERE id = ?',
      [req.params.id]
    );
    if (!rows.length) return fail(res, '资源不存在');
    const resource = rows[0];

    if (req.user.role === 'teacher') {
      const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [resource.course_id]);
      if (!courses.length || courses[0].teacher_id !== req.user.id) return fail(res, '无权限');
    }

    let text = '';
    try {
      const buf = await readFile(resource.file_path);
      if (!buf) return fail(res, '文件不存在');
      text = await extractText(buf, path.extname(resource.file_name).replace('.', ''));
    } catch (err) {
      return fail(res, '文件内容读取失败：' + err.message);
    }

    const category = classifyByContent(resource.file_name, text);
    const parseStatus = text && text.trim().length >= 20 ? 'success' : 'empty';

    await pool.query(
      'UPDATE course_resource SET category = ?, parse_status = ? WHERE id = ?',
      [category, parseStatus, resource.id]
    );

    success(res, { category, parse_status: parseStatus, chars: text.length },
      `已重新识别为${category}`);
  } catch (err) {
    console.error('重新识别失败:', err);
    fail(res, '重新识别失败');
  }
});

/**
 * GET /api/resource/list?course_id=xx
 * 资源列表
 */
router.get('/list', auth, async (req, res) => {
  const { course_id, course_ids } = req.query;
  try {
    let sql = `
      SELECT cr.*, u.name AS uploader_name, c.course_name, t.name AS teacher_name,
             CASE WHEN cr.parse_status = 'success' THEN '✅' 
                  WHEN cr.parse_status = 'parsing' THEN '⏳'
                  WHEN cr.parse_status = 'empty' THEN '📄'
                  WHEN cr.parse_status = 'fail' THEN '❌'
                  ELSE '⏸️' END AS parse_status_icon
      FROM course_resource cr
      LEFT JOIN "user" u ON cr.uploader_id = u.id
      LEFT JOIN course c ON cr.course_id = c.id
      LEFT JOIN "user" t ON c.teacher_id = t.id
      WHERE 1=1
    `;
    const params = [];

    if (course_ids) {
      const ids = String(course_ids).split(',').map(v => v.trim()).filter(Boolean);
      if (ids.length) {
        sql += ` AND cr.course_id IN (${ids.map(() => '?').join(',')})`;
        params.push(...ids);
      }
    } else if (course_id) {
      sql += ' AND cr.course_id = ?';
      params.push(course_id);
    }

    // 权限隔离
    if (req.user.role === 'teacher') {
      sql += ' AND cr.course_id IN (SELECT id FROM course WHERE teacher_id = ?)';
      params.push(req.user.id);
    } else if (req.user.role === 'student') {
      sql += ' AND cr.course_id IN (SELECT course_id FROM student_course WHERE student_id = ?) AND cr.is_available = 1';
      params.push(req.user.id);
    }

    sql += ' ORDER BY cr.create_time DESC';
    const [rows] = await pool.query(sql, params);
    success(res, rows);
  } catch (err) {
    fail(res, '查询失败');
  }
});

/**
 * PUT /api/resource/:id/toggle
 * 上下架切换
 */
router.put('/:id/toggle', auth, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT course_id, is_available FROM course_resource WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return fail(res, '资源不存在');
    
    if (req.user.role === 'teacher') {
      const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [rows[0].course_id]);
      if (courses.length === 0 || courses[0].teacher_id !== req.user.id) {
        return fail(res, '无权限');
      }
    }

    await pool.query('UPDATE course_resource SET is_available = ? WHERE id = ?', [rows[0].is_available === 1 ? 0 : 1, req.params.id]);
    success(res, null, rows[0].is_available === 1 ? '已下架' : '已上架');
  } catch (err) {
    fail(res, '操作失败');
  }
});

/**
 * PUT /api/resource/:id/category
 * 手动修改资料分类
 */
router.put('/:id/category', auth, async (req, res) => {
  const { category } = req.body;
  if (!['PPT类', '讲义类', '习题类'].includes(category)) {
    return fail(res, '分类不合法');
  }

  try {
    const [rows] = await pool.query('SELECT course_id FROM course_resource WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return fail(res, '资源不存在');

    if (req.user.role === 'teacher') {
      const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [rows[0].course_id]);
      if (courses.length === 0 || courses[0].teacher_id !== req.user.id) {
        return fail(res, '无权限');
      }
    }

    await pool.query('UPDATE course_resource SET category = ? WHERE id = ?', [category, req.params.id]);
    success(res, null, '分类已更新');
  } catch (err) {
    console.error(err);
    fail(res, '修改失败');
  }
});

/**
 * GET /api/resource/:id/download
 * 按原始文件名下载
 */
router.get('/:id/download', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT course_id, file_path, file_name FROM course_resource WHERE id = ?',
      [req.params.id]
    );
    if (rows.length === 0) return fail(res, '资源不存在');
    const resource = rows[0];

    if (req.user.role === 'student') {
      const [sc] = await pool.query(
        'SELECT 1 FROM student_course WHERE course_id = ? AND student_id = ?',
        [resource.course_id, req.user.id]
      );
      if (sc.length === 0) return fail(res, '无权限');
    }

    const buf = await readFile(resource.file_path);
    if (!buf) return fail(res, '文件不存在');

    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(resource.file_name)}`);
    res.send(buf);
  } catch (err) {
    console.error(err);
    fail(res, '下载失败');
  }
});

/**
 * DELETE /api/resource/:id
 * 删除资源
 */
router.delete('/:id', auth, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT course_id, file_path FROM course_resource WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return fail(res, '资源不存在');
    
    if (req.user.role === 'teacher') {
      const [courses] = await pool.query('SELECT teacher_id FROM course WHERE id = ?', [rows[0].course_id]);
      if (courses.length === 0 || courses[0].teacher_id !== req.user.id) {
        return fail(res, '无权限');
      }
    }

    await deleteFile(rows[0].file_path);
    await pool.query('DELETE FROM course_resource WHERE id = ?', [req.params.id]);
    success(res, null, '删除成功');
  } catch (err) {
    fail(res, '删除失败');
  }
});

module.exports = router;
