/**
 * 课内智卷 - Java 智能测评系统后端主入口
 */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { runMigrations } = require('./utils/migrate');
const { startLogRetention } = require('./utils/logRetention');
const { trackActivity, auditLog } = require('./middleware/audit');

const app = express();
const PORT = process.env.PORT || 3000;

// 启动时自动建表/补字段（幂等）；建表完成后再启动操作日志 48 小时保留策略
runMigrations()
  .then(() => startLogRetention())
  .catch(err => console.error('迁移失败:', err.message));

// 中间件
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// 操作审计：记录所有写操作 + 更新最后活跃时间（覆盖全部前端客户端）
app.use('/api', trackActivity);
app.use('/api', auditLog);

// 静态文件（上传资源预览）
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// 健康检查
app.get('/health', (req, res) => {
  res.json({ code: 200, msg: '课内智卷 API 服务运行中', time: new Date().toISOString() });
});

// 路由挂载
app.use('/api/user', require('./routes/user'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/course', require('./routes/course'));
app.use('/api/resource', require('./routes/resource'));
app.use('/api/knowledge', require('./routes/knowledge'));
app.use('/api/paper', require('./routes/paper'));
app.use('/api/answer', require('./routes/answer'));
app.use('/api/badge', require('./routes/badge').router);
app.use('/api/review', require('./routes/review')); // 学生作答审阅（教师/leader）
app.use('/api/reviewer', require('./routes/reviewer')); // 模拟考官复盘（学生对话 / 教师查看）
app.use('/api/wrong', require('./routes/wrong')); // 学生错题整理
app.use('/api', require('./routes/stats')); // 学情、权限、答疑
app.use('/api/admin', require('./routes/admin')); // 设备与操作监控（仅 leader）

// 错误处理中间件
app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    const mb = err.limit ? Math.round(err.limit / 1024 / 1024) : 0;
    return res.status(413).json({ code: 413, msg: `文件过大：单个文件不能超过 ${mb || 4}MB，请压缩后重试` });
  }
  if (err && (err.name === 'MulterError' || err.message === '不支持的文件类型')) {
    return res.status(400).json({ code: 400, msg: '文件上传失败：' + err.message });
  }
  console.error('❌ 服务器错误:', err);
  res.status(500).json({ code: 500, msg: err.message || '服务器内部错误' });
});

// 404
app.use((req, res) => {
  res.status(404).json({ code: 404, msg: '接口不存在' });
});

// 本地直接运行时监听端口；部署到 Vercel 时由 serverless 函数调用 app
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🚀 课内智卷 API 服务启动成功`);
    console.log(`📡 接口地址: http://localhost:${PORT}`);
    console.log(`📚 上传资源: http://localhost:${PORT}/uploads`);
    console.log(`\n✅ 登录账号:`);
    console.log(`   课程组长: leader / 123456`);
    console.log(`\n🔴 智能体模块已加载（${process.env.AI_PROVIDER || 'deepseek'}）：文档解析 | 试卷批阅 | 变式出题 | 答疑\n`);
  });
}

module.exports = app;
