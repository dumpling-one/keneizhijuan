/**
 * 课内智卷 - Java 智能测评系统后端主入口
 */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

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
app.use('/api/wrong', require('./routes/wrong')); // 学生错题整理
app.use('/api', require('./routes/stats')); // 学情、权限、答疑

// 错误处理中间件
app.use((err, req, res, next) => {
  console.error('❌ 服务器错误:', err);
  res.status(500).json({ code: 500, msg: err.message || '服务器内部错误' });
});

// 404
app.use((req, res) => {
  res.status(404).json({ code: 404, msg: '接口不存在' });
});

app.listen(PORT, () => {
  console.log(`\n🚀 课内智卷 API 服务启动成功`);
  console.log(`📡 接口地址: http://localhost:${PORT}`);
  console.log(`📚 上传资源: http://localhost:${PORT}/uploads`);
  console.log(`\n✅ 登录账号:`);
  console.log(`   课程组长: leader / 123456`);
  console.log(`\n🔴 智能体模块已加载（${process.env.AI_PROVIDER || 'deepseek'}）：文档解析 | 试卷批阅 | 变式出题 | 答疑\n`);
});
