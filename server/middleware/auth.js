const jwt = require('jsonwebtoken');
const pool = require('../utils/db');
const { fail } = require('../utils/response');

const JWT_SECRET = process.env.JWT_SECRET || 'java_exam_system_secret_key_2024';

/**
 * JWT 认证中间件
 * 验证 token，将用户信息挂载到 req.user
 */
const auth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '') 
                  || req.query.token 
                  || req.body.token;
    
    if (!token) {
      return fail(res, '请先登录', 401);
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const [users] = await pool.query('SELECT id, account, role, name FROM "user" WHERE id = ?', [decoded.userId]);
    
    if (users.length === 0) {
      return fail(res, '用户不存在', 401);
    }

    req.user = users[0];
    next();
  } catch (err) {
    return fail(res, '登录已过期，请重新登录', 401);
  }
};

/**
 * 角色权限中间件
 * @param  {...string} roles 允许的角色：leader / teacher / student
 */
const roleCheck = (...roles) => {
  return (req, res, next) => {
    if (!req.user) return fail(res, '请先登录', 401);
    if (roles.includes(req.user.role)) {
      next();
    } else {
      return fail(res, '无权限访问', 403);
    }
  };
};

module.exports = { auth, roleCheck };
