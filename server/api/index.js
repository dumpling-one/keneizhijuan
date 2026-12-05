/**
 * Vercel Serverless 入口
 * 把 Express app 包装成函数；本地开发仍走 app.js 的 listen。
 */
const app = require('../app');

module.exports = (req, res) => {
  // 兜底：如果 rewrite 把路径前缀吞掉了，补回 /api
  if (!req.url || !req.url.startsWith('/api')) {
    const pathPart = req.url && req.url.startsWith('/') ? req.url : '/' + (req.url || '');
    req.url = '/api' + pathPart;
  }
  return app(req, res);
};
