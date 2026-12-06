/**
 * 用户接口
 * 登录、修改密码、用户管理
 */
const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const pool = require('../utils/db');
const { success, fail } = require('../utils/response');
const { auth, roleCheck } = require('../middleware/auth');
const { recordLogin } = require('../middleware/audit');
const { saveFile, deleteFile } = require('../utils/storage');
const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'java_exam_system_secret_key_2024';
const CHINESE_RE = /[\u4e00-\u9fa5]/;

// 账号规则：禁止中文；教师账号必须以大写 T 开头
function validateAccount(account, role) {
  if (CHINESE_RE.test(account)) return '账号不能包含中文';
  if (role === 'teacher' && !/^T/.test(account)) return '教师账号必须以大写字母 T 开头';
  return null;
}

// 密码规则：禁止中文
function validatePassword(password) {
  if (password && CHINESE_RE.test(password)) return '密码不能包含中文';
  return null;
}

// 头像存储目录
const AVATAR_DIR = path.join(__dirname, '../../uploads/avatars');
try {
  if (!fs.existsSync(AVATAR_DIR)) fs.mkdirSync(AVATAR_DIR, { recursive: true });
} catch (err) {
  // 云端函数文件系统只读时忽略，头像实际存对象存储
  console.warn('本地头像目录不可写，已忽略:', err.message);
}

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype)) return cb(null, true);
    cb(new Error('仅支持图片文件'));
  }
});

// Excel 文件在内存中解析，不落盘
const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = require('path').extname(file.originalname).toLowerCase();
    if (['.xlsx', '.xls'].includes(ext)) return cb(null, true);
    cb(new Error('仅支持 .xlsx / .xls 文件'));
  }
});

/**
 * POST /api/user/login
 * 登录（携带身份参数）
 * body: { account, password, role }
 */
router.post('/login', async (req, res) => {
  const { account, password, role } = req.body;
  if (!account || !password || !role) {
    return fail(res, '请输入账号、密码并选择身份');
  }
  if (!['leader', 'teacher', 'student', 'staff'].includes(role)) {
    return fail(res, '身份类型不合法');
  }

  try {
    const [users] = await pool.query(
      'SELECT id, account, password, role, name, avatar FROM "user" WHERE account = ?',
      [account]
    );

    if (users.length === 0) {
      return fail(res, '账号不存在');
    }

    const user = users[0];

    // 验证身份：staff 表示教师/课程组长统一入口，登录后按账号真实角色进入对应端
    if (role === 'staff') {
      if (!['leader', 'teacher'].includes(user.role)) {
        return fail(res, `该账号身份为【${roleName(user.role)}】，请选择正确的登录入口`);
      }
    } else if (user.role !== role) {
      return fail(res, `该账号身份为【${roleName(user.role)}】，请选择正确身份登录`);
    }

    // 验证密码（明文比较，实际生产建议用bcrypt加密）
    if (user.password !== password) {
      return fail(res, '密码错误');
    }

    // 生成 token
    const token = jwt.sign(
      { userId: user.id, role: user.role },
      JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    success(res, {
      token,
      user: {
        id: user.id,
        account: user.account,
        role: user.role,
        name: user.name,
        avatar: user.avatar || null
      }
    }, '登录成功');

    // 记录登录日志 + 更新最后登录时间/IP（不阻塞响应）
    recordLogin({ id: user.id, name: user.name, role: user.role }, req).catch(() => {});
  } catch (err) {
    console.error(err);
    fail(res, '登录失败');
  }
});

/**
 * POST /api/user/change-password
 * 修改密码
 */
router.post('/change-password', auth, async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword) {
    return fail(res, '请输入旧密码和新密码');
  }
  if (newPassword.length < 6) {
    return fail(res, '新密码至少6位');
  }
  const passwordError = validatePassword(newPassword);
  if (passwordError) return fail(res, passwordError);

  try {
    const [users] = await pool.query('SELECT password FROM "user" WHERE id = ?', [req.user.id]);
    if (users[0].password !== oldPassword) {
      return fail(res, '旧密码错误');
    }
    await pool.query('UPDATE "user" SET password = ? WHERE id = ?', [newPassword, req.user.id]);
    success(res, null, '密码修改成功');
  } catch (err) {
    console.error(err);
    fail(res, '修改失败');
  }
});

/**
 * GET /api/user/list
 * 用户列表（leader 看全部，teacher 看本班学生）
 */
router.get('/list', auth, async (req, res) => {
  try {
    const { role, keyword, class_name } = req.query;
    let sql = 'SELECT id, account, role, name, class_name, create_time FROM "user" WHERE 1=1';
    const params = [];

    if (role) {
      sql += ' AND role = ?';
      params.push(role);
    }
    if (keyword) {
      sql += ' AND (account LIKE ? OR name LIKE ?)';
      params.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (class_name) {
      sql += ' AND class_name = ?';
      params.push(class_name);
    }

    // 普通教师不能看其他班学生，需要通过课程关联过滤
    if (req.user.role === 'teacher') {
      sql += ' AND id IN (SELECT sc.student_id FROM student_course sc JOIN course c ON sc.course_id = c.id WHERE c.teacher_id = ?)';
      params.push(req.user.id);
    }

    sql += ' ORDER BY id DESC';
    const [rows] = await pool.query(sql, params);
    success(res, rows);
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * POST /api/user/add
 * 新增用户（仅 leader）
 */
router.post('/add', auth, roleCheck('leader'), async (req, res) => {
  const { password, role, name, class_name } = req.body;
  const account = String(req.body.account || '').trim();
  if (!account || !role || !name) {
    return fail(res, '请填写完整信息');
  }
  if (!['teacher', 'student'].includes(role)) {
    return fail(res, '角色不合法');
  }
  const accountError = validateAccount(account, role);
  if (accountError) return fail(res, accountError);
  const finalPassword = password || '123456';
  const passwordError = validatePassword(finalPassword);
  if (passwordError) return fail(res, passwordError);

  try {
    // 检查账号是否存在
    const [exist] = await pool.query('SELECT id FROM "user" WHERE account = ?', [account]);
    if (exist.length > 0) {
      return fail(res, '账号已存在');
    }
    await pool.query(
      'INSERT INTO "user" (account, password, role, name, class_name) VALUES (?, ?, ?, ?, ?)',
      [account, finalPassword, role, name, role === 'student' ? (class_name || null) : null]
    );
    success(res, null, '添加成功');
  } catch (err) {
    console.error(err);
    fail(res, '添加失败');
  }
});

/**
 * PUT /api/user/:id
 * 编辑用户姓名/密码（仅 leader）
 */
router.put('/:id', auth, roleCheck('leader'), async (req, res) => {
  const userId = parseInt(req.params.id);
  const { name, password, class_name } = req.body;
  if (!name) return fail(res, '请输入姓名');
  if (password) {
    const passwordError = validatePassword(password);
    if (passwordError) return fail(res, passwordError);
  }
  try {
    const [rows] = await pool.query('SELECT id, role FROM "user" WHERE id = ?', [userId]);
    if (rows.length === 0) return fail(res, '用户不存在');
    if (rows[0].role === 'leader') return fail(res, '不能编辑管理员账号');

    const cls = rows[0].role === 'student' ? (class_name || null) : null;
    if (password) {
      await pool.query('UPDATE "user" SET name = ?, password = ?, class_name = ? WHERE id = ?', [name, password, cls, userId]);
    } else {
      await pool.query('UPDATE "user" SET name = ?, class_name = ? WHERE id = ?', [name, cls, userId]);
    }
    success(res, null, '修改成功');
  } catch (err) {
    console.error(err);
    fail(res, '修改失败');
  }
});

/**
 * GET /api/user/classes?course_id=xx
 * 学生班级列表（可按课程筛选）
 */
router.get('/classes', auth, async (req, res) => {
  const { course_id } = req.query;
  try {
    let sql = `
      SELECT DISTINCT u.class_name
      FROM "user" u
      WHERE u.role = 'student' AND u.class_name IS NOT NULL AND u.class_name <> ''
    `;
    const params = [];
    if (course_id) {
      sql += ' AND u.id IN (SELECT student_id FROM student_course WHERE course_id = ?)';
      params.push(course_id);
    }
    sql += ' ORDER BY u.class_name';
    const [rows] = await pool.query(sql, params);

    // 把课程管理中配置的班级也合并进来，确保课程班级与班级学情互通
    const classSet = new Set(rows.map(r => r.class_name).filter(Boolean));
    if (course_id) {
      const [courseRows] = await pool.query('SELECT class_name FROM course WHERE id = ?', [course_id]);
      if (courseRows[0]?.class_name) classSet.add(courseRows[0].class_name);
    }
    success(res, Array.from(classSet).sort());
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

/**
 * GET /api/user/template
 * 下载用户导入 Excel 模板
 */
router.get('/template', auth, roleCheck('leader'), (req, res) => {
  try {
    const ws = XLSX.utils.aoa_to_sheet([
      ['账号', '姓名', '角色', '班级', '初始密码'],
      ['T2024001', '张老师', '教师', '', '123456'],
      ['S2024001', '李同学', '学生', 'Java1班', '123456']
    ]);
    ws['!cols'] = [{ wch: 16 }, { wch: 14 }, { wch: 10 }, { wch: 14 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '用户导入');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="user_import_template.xlsx"');
    res.send(buf);
  } catch (err) {
    console.error(err);
    fail(res, '模板生成失败');
  }
});

/**
 * POST /api/user/import-excel
 * 批量导入用户 Excel（仅 leader）
 * form-data: file, role（默认角色，Excel 中角色列优先）
 */
router.post('/import-excel', auth, roleCheck('leader'), excelUpload.single('file'), async (req, res) => {
  if (!req.file) return fail(res, '请选择 Excel 文件');
  const defaultRole = ['teacher', 'student'].includes(req.body.role) ? req.body.role : null;

  try {
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
    if (!rows.length) return fail(res, 'Excel 中没有数据');

    const roleMap = { 教师: 'teacher', 老师: 'teacher', teacher: 'teacher', 学生: 'student', student: 'student' };
    let successCount = 0;
    let failCount = 0;

    for (const row of rows) {
      const account = String(row['账号'] || row['account'] || '').trim();
      const name = String(row['姓名'] || row['name'] || '').trim();
      const roleRaw = String(row['角色'] || row['role'] || '').trim().toLowerCase();
      const role = roleMap[roleRaw] || defaultRole;
      const password = String(row['初始密码'] || row['密码'] || row['password'] || '').trim() || '123456';
      const className = String(row['班级'] || row['class_name'] || '').trim();

      if (!account || !name || !role) {
        failCount++;
        continue;
      }
      if (validateAccount(account, role) || validatePassword(password)) {
        failCount++;
        continue;
      }
      const [exist] = await pool.query('SELECT id FROM "user" WHERE account = ?', [account]);
      if (exist.length > 0) {
        failCount++;
        continue;
      }
      await pool.query(
        'INSERT INTO "user" (account, password, role, name, class_name) VALUES (?, ?, ?, ?, ?)',
        [account, password, role, name, role === 'student' ? (className || null) : null]
      );
      successCount++;
    }

    success(res, { successCount, failCount }, `成功导入 ${successCount} 条，失败 ${failCount} 条`);
  } catch (err) {
    console.error(err);
    fail(res, '导入失败：' + err.message);
  }
});

/**
 * DELETE /api/user/:id
 * 删除用户（仅 leader，不能删自己和 leader）
 */
router.delete('/:id', auth, roleCheck('leader'), async (req, res) => {
  const userId = parseInt(req.params.id);
  if (userId === req.user.id) {
    return fail(res, '不能删除自己');
  }
  if (userId === 1) {
    return fail(res, '不能删除内置管理员账号');
  }
  try {
    // 清理与学生账号关联的学习数据，避免残留徽章/权限
    await pool.query('DELETE FROM student_badge WHERE student_id = ?', [userId]);
    await pool.query('DELETE FROM student_paper_record WHERE student_id = ?', [userId]);
    await pool.query('DELETE FROM student_course_permission WHERE student_id = ?', [userId]);
    await pool.query('DELETE FROM student_course WHERE student_id = ?', [userId]);
    await pool.query(`DELETE FROM "user" WHERE id = ? AND role IN ('teacher', 'student')`, [userId]);
    success(res, null, '删除成功');
  } catch (err) {
    console.error(err);
    fail(res, '删除失败');
  }
});

/**
 * POST /api/user/batch-import
 * 批量导入用户（仅 leader）
 * body: { users: [{account, name, role}] }
 */
router.post('/batch-import', auth, roleCheck('leader'), async (req, res) => {
  const { users } = req.body;
  if (!users || !Array.isArray(users) || users.length === 0) {
    return fail(res, '请提供用户数据');
  }

  try {
    let successCount = 0;
    let failCount = 0;
    for (const u of users) {
      if (!u.account || !u.name || !['teacher', 'student'].includes(u.role)) {
        failCount++;
        continue;
      }
      if (validateAccount(String(u.account).trim(), u.role)) {
        failCount++;
        continue;
      }
      const [exist] = await pool.query('SELECT id FROM "user" WHERE account = ?', [u.account]);
      if (exist.length > 0) {
        failCount++;
        continue;
      }
      await pool.query(
        `INSERT INTO "user" (account, password, role, name, class_name) VALUES (?, '123456', ?, ?, ?)`,
        [u.account, u.role, u.name, u.role === 'student' ? (u.class_name || null) : null]
      );
      successCount++;
    }
    success(res, { successCount, failCount }, `成功导入 ${successCount} 条，失败 ${failCount} 条`);
  } catch (err) {
    console.error(err);
    fail(res, '导入失败');
  }
});

/**
 * GET /api/user/info
 * 获取当前用户信息
 */
router.get('/info', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, account, role, name, class_name, avatar FROM "user" WHERE id = ?',
      [req.user.id]
    );
    success(res, rows[0]);
  } catch (err) {
    fail(res, '查询失败');
  }
});

/**
 * POST /api/user/avatar
 * 上传/更换当前用户头像
 */
router.post('/avatar', auth, (req, res) => {
  avatarUpload.single('file')(req, res, async (err) => {
    if (err) return fail(res, err.message || '上传失败');
    if (!req.file) return fail(res, '请选择图片');
    try {
      const ext = path.extname(req.file.originalname).toLowerCase() || '.png';
      const stored = await saveFile(req.file.buffer, `avatar_${req.user.id}${ext}`, 'avatars');
      const avatar = stored.key;
      await pool.query('UPDATE "user" SET avatar = ? WHERE id = ?', [avatar, req.user.id]);
      success(res, { avatar }, '头像已更新');
    } catch (e) {
      console.error(e);
      fail(res, '头像保存失败');
    }
  });
});

/**
 * POST /api/user/reset-password
 * 教师/课程组长直接重置学生密码（无需原密码）
 * body: { student_id, newPassword }
 */
router.post('/reset-password', auth, async (req, res) => {
  if (!['leader', 'teacher'].includes(req.user.role)) {
    return fail(res, '仅教师或课程组长可操作', 403);
  }
  const { student_id, newPassword } = req.body;
  if (!student_id || !newPassword) return fail(res, '请选择学生并输入新密码');
  if (String(newPassword).length < 6) return fail(res, '新密码至少6位');
  const studentPwdError = validatePassword(String(newPassword));
  if (studentPwdError) return fail(res, studentPwdError);

  try {
    const [students] = await pool.query(
      'SELECT id, name, role FROM "user" WHERE id = ?',
      [student_id]
    );
    if (students.length === 0) return fail(res, '学生不存在');
    if (students[0].role !== 'student') return fail(res, '只能修改学生密码');

    // 教师只能重置自己所授课程的学生
    if (req.user.role === 'teacher') {
      const [related] = await pool.query(
        `SELECT sc.id FROM student_course sc
         JOIN course c ON c.id = sc.course_id
         WHERE sc.student_id = ? AND c.teacher_id = ? LIMIT 1`,
        [student_id, req.user.id]
      );
      if (related.length === 0) return fail(res, '无权修改该学生密码', 403);
    }

    await pool.query('UPDATE "user" SET password = ? WHERE id = ?', [newPassword, student_id]);
    success(res, { id: students[0].id }, `已重置 ${students[0].name} 的密码`);
  } catch (err) {
    console.error(err);
    fail(res, '重置密码失败');
  }
});

/**
 * POST /api/user/reset-teacher-password
 * 课程组长直接重置教师密码（无需原密码）
 * body: { teacher_id, newPassword }
 */
router.post('/reset-teacher-password', auth, roleCheck('leader'), async (req, res) => {
  const { teacher_id, newPassword } = req.body;
  if (!teacher_id || !newPassword) return fail(res, '请选择教师并输入新密码');
  if (String(newPassword).length < 6) return fail(res, '新密码至少6位');
  const teacherPwdError = validatePassword(String(newPassword));
  if (teacherPwdError) return fail(res, teacherPwdError);

  try {
    const [teachers] = await pool.query(
      'SELECT id, name, role FROM "user" WHERE id = ?',
      [teacher_id]
    );
    if (teachers.length === 0) return fail(res, '教师不存在');
    if (teachers[0].role !== 'teacher') return fail(res, '只能重置教师密码');

    await pool.query('UPDATE "user" SET password = ? WHERE id = ?', [newPassword, teacher_id]);
    success(res, { id: teachers[0].id }, `已重置 ${teachers[0].name} 的密码`);
  } catch (err) {
    console.error(err);
    fail(res, '重置教师密码失败');
  }
});

function roleName(role) {
  return { leader: '课程组长', teacher: '教师', student: '学生' }[role] || role;
}

module.exports = router;
