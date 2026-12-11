/**
 * 操作审计中间件
 *
 * 设计要点：
 * - 所有前端（Web / Flutter / 其他）都走同一套后端，因此把记录放在后端即可覆盖全部客户端，无需各前端埋点。
 * - trackActivity：解析 token，节流更新 user.last_active_at（每用户 60s 最多写一次）。
 * - auditLog：在响应结束后，对 POST/PUT/DELETE 自动写入 operation_log。
 * - recordLogin：登录成功后由 user.js 调用，记录登录并更新 last_login_at / last_ip。
 */
const jwt = require('jsonwebtoken');
const pool = require('../utils/db');

const JWT_SECRET = process.env.JWT_SECRET || 'java_exam_system_secret_key_2024';
const ACTIVE_THROTTLE_MS = 60 * 1000; // 每用户 60s 内只写一次活跃时间
const activeThrottle = new Map(); // userId -> lastWriteMs

/** 从请求中解析 token（不查库，仅取 userId / role） */
function decodeToken(req) {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '') || req.query?.token;
    if (!token) return null;
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  const ip = req.ip || req.connection?.remoteAddress || '';
  return String(ip).replace(/^::ffff:/, '') || '';
}

function clientSource(req) {
  const ua = String(req.headers['user-agent'] || '').toLowerCase();
  if (ua.includes('flutter') || ua.includes('dart') || ua.includes('okhttp') || ua.includes('dio')) return 'App';
  if (ua.includes('micromessenger')) return '微信';
  return 'Web';
}

/** 取请求来源域名（优先 Origin，其次 Referer），用于区分是哪一个前端系统 */
function originHost(req) {
  const raw = req.headers.origin || req.headers.referer || '';
  if (!raw) return '';
  try {
    return new URL(String(raw)).host.toLowerCase();
  } catch {
    return '';
  }
}

/**
 * 默认记录所有客户端访问（含站长本人设备），仅忽略本地回环地址。
 * 如需临时排除个别 IP，可通过环境变量 MONITOR_IGNORE_IPS 配置，
 * 逗号分隔，支持精确 IP 或通配符；当前生产环境未配置，即所有访问均记录。
 */
const IGNORE_PATTERNS = String(process.env.MONITOR_IGNORE_IPS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function ipMatches(ip, pattern) {
  if (!ip || !pattern) return false;
  if (ip === pattern) return true;
  if (pattern.includes('*')) {
    const re = new RegExp('^' + pattern.split('*').map(escapeRegExp).join('.*') + '$');
    return re.test(ip);
  }
  return false;
}

function isMonitorIgnored(req) {
  const ip = clientIp(req);
  if (!ip) return false;
  if (ip === '::1' || ip === '127.0.0.1') return true;
  return IGNORE_PATTERNS.some(p => ipMatches(ip, p));
}

/**
 * 客户端系统标识：
 * - 前端可主动带 X-Client-App 请求头指定系统名（推荐，最准确）
 * - 否则回退到来源域名，例如 dumpling-one.github.io / 另一个系统的域名
 */
function clientApp(req) {
  const custom = String(req.headers['x-client-app'] || '').trim().slice(0, 80);
  const host = originHost(req);
  if (custom && host) return `${custom} (${host})`;
  return custom || host || '';
}

const SENSITIVE_KEYS = new Set([
  'password', 'oldpassword', 'newpassword', 'confirmpassword',
  'apikey', 'api_key', 'token', 'secret'
]);
function sanitizeBody(obj, depth = 0) {
  if (depth > 3) return '[object]';
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = String(k).toLowerCase().replace(/[_\-\s]/g, '');
    if (SENSITIVE_KEYS.has(key)) {
      out[k] = '***';
    } else if (typeof v === 'string' && v.length > 300) {
      out[k] = v.slice(0, 300) + '…(truncated)';
    } else if (v && typeof v === 'object') {
      out[k] = sanitizeBody(v, depth + 1);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/** 把接口路径翻译成中文标签，用于操作详情时间线展示 */
function labelFor(method, path) {
  const m = String(method || '').toUpperCase();
  const rules = [
    [/\/api\/user\/login/, '登录系统'],
    [/\/api\/user\/logout/, '退出登录'],
    [/\/api\/user\/change-password/, '修改密码'],
    [/\/api\/user\/reset/, '重置密码'],
    [/\/api\/paper\/daily-practice/, '生成考前练习'],
    [/\/api\/paper\/generate-custom/, 'AI 一键组卷'],
    [/\/api\/paper\/upload-parse/, '上传并解析试卷'],
    [/\/api\/paper\/upload-manual/, '上传试卷'],
    [/\/api\/paper\/create$/, '创建试卷'],
    [/\/api\/paper\/.*\/generate-ai/, 'AI 生成题目'],
    [/\/api\/paper\/.*\/questions\/bulk/, '批量保存题目'],
    [/\/api\/paper\/.*\/questions\/\d+/, m === 'DELETE' ? '删除题目' : '修改题目'],
    [/\/api\/paper\/.*\/questions$/, '新增题目'],
    [/\/api\/paper\/.*\/unpublish/, '撤回发布'],
    [/\/api\/paper\/.*\/publish/, '发布试卷'],
    [/\/api\/paper\/.*\/schedule/, '修改考试时间'],
    [/\/api\/paper\/\d+/, m === 'DELETE' ? '删除试卷' : '查看试卷'],
    [/\/api\/resource\/upload/, '上传资源'],
    [/\/api\/resource\/\d+/, m === 'DELETE' ? '删除资源' : '修改资源'],
    [/\/api\/course/, m === 'DELETE' ? '删除课程' : (m === 'POST' ? '新增课程' : '课程操作')],
    [/\/api\/knowledge/, '知识点操作'],
    [/\/api\/answer/, '提交作答'],
    [/\/api\/ai\/chat/, 'AI 答疑对话'],
    [/\/api\/wrong/, '错题操作'],
    [/\/api\/review/, '作答审阅'],
    [/\/api\/badge/, '徽章操作']
  ];
  for (const [re, label] of rules) if (re.test(path)) return label;
  return `${m} ${path}`;
}

/** 写一条操作日志（失败不影响主流程） */
async function insertLog(entry) {
  try {
    await pool.query(
      `INSERT INTO operation_log
        (user_id, user_name, role, action, entity_type, entity_id, entity_title,
         method, path, label, detail, ip, source, client, origin, user_agent, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.user_id ?? null, entry.user_name ?? null, entry.role ?? null,
        entry.action, entry.entity_type ?? null, entry.entity_id ?? null,
        entry.entity_title ?? null, entry.method ?? null, entry.path ?? null,
        entry.label ?? null, entry.detail ?? null, entry.ip ?? null,
        entry.source ?? null, entry.client ?? null, entry.origin ?? null,
        entry.user_agent ?? null, entry.status || 'active'
      ]
    );
  } catch (err) {
    console.error('操作日志写入失败:', err.message);
  }
}

/** 全局：更新用户最后活跃时间（节流） */
function trackActivity(req, res, next) {
  const decoded = decodeToken(req);
  if (decoded && decoded.userId && !isMonitorIgnored(req)) {
    const now = Date.now();
    const last = activeThrottle.get(decoded.userId) || 0;
    if (now - last > ACTIVE_THROTTLE_MS) {
      activeThrottle.set(decoded.userId, now);
      pool.query(`UPDATE "user" SET last_active_at = CURRENT_TIMESTAMP WHERE id = ?`, [decoded.userId])
        .catch(e => console.error('更新活跃时间失败:', e.message));
    }
  }
  next();
}

/** 全局：响应结束后记录写操作日志 */
function auditLog(req, res, next) {
  res.on('finish', () => {
    try {
      const method = String(req.method || '').toUpperCase();
      if (!['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) return;

      const path = req.originalUrl || req.url || '';
      // admin 自身接口（活动查询/日志查询/撤回预览/撤回执行）单独处理，不在这里重复记
      if (path.startsWith('/api/admin')) return;
      // 登录由 recordLogin 单独记录（此时无 token）
      if (/\/api\/user\/login/.test(path)) return;

      const decoded = decodeToken(req);
      if (!decoded) return;
      // 若配置了忽略 IP（当前默认不配置），该来源不记录操作
      if (isMonitorIgnored(req)) return;

      const action = method === 'DELETE' ? 'delete'
        : (method === 'PUT' || method === 'PATCH') ? 'update' : 'create';
      const segs = path.split('?')[0].split('/');

      insertLog({
        user_id: decoded.userId,
        role: decoded.role,
        action,
        entity_type: segs[2] || null,
        entity_id: segs[3] && /^\d+$/.test(segs[3]) ? segs[3] : null,
        method,
        path: path.split('?')[0],
        label: labelFor(method, path.split('?')[0]),
        detail: sanitizeBody(req.body || {}),
        ip: clientIp(req),
        source: clientSource(req),
        client: clientApp(req),
        origin: originHost(req),
        user_agent: String(req.headers['user-agent'] || '').slice(0, 255)
      });
    } catch (_) {
      // 日志失败绝不影响主流程
    }
  });
  next();
}

/** 登录成功后调用：更新登录信息并写一条 login 日志 */
async function recordLogin(user, req) {
  // 若配置了忽略 IP（当前默认不配置），该来源登录不记录、不更新在线状态
  if (isMonitorIgnored(req)) return;
  const ip = clientIp(req);
  const source = clientSource(req);
  const client = clientApp(req);
  const origin = originHost(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 255);
  try {
    await pool.query(
      `UPDATE "user" SET last_login_at = CURRENT_TIMESTAMP, last_active_at = CURRENT_TIMESTAMP, last_ip = ? WHERE id = ?`,
      [ip, user.id]
    );
    activeThrottle.set(user.id, Date.now());
  } catch (e) {
    console.error('更新登录信息失败:', e.message);
  }
  await insertLog({
    user_id: user.id,
    user_name: user.name,
    role: user.role,
    action: 'login',
    entity_type: 'user',
    method: 'POST',
    path: '/api/user/login',
    label: '登录系统',
    ip,
    source,
    client,
    origin,
    user_agent: ua
  });
}

module.exports = { trackActivity, auditLog, recordLogin, insertLog, labelFor, clientSource, originHost, clientApp, isMonitorIgnored };
