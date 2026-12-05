/**
 * AI 服务配置接口
 * 课程组长可查看/修改 API Key、开关 AI 出题服务，配置持久化到数据库并立即生效
 */
const express = require('express');
const router = express.Router();
const { success, fail } = require('../utils/response');
const { auth, roleCheck } = require('../middleware/auth');
const { getAIConfig, saveAIConfig } = require('../utils/aiConfig');
const { testConnection } = require('../agents/doubao');

// 获取 AI 配置（含 API Key，仅课程组长）
router.get('/config', auth, roleCheck('leader'), async (req, res) => {
  try {
    success(res, await getAIConfig());
  } catch (err) {
    console.error(err);
    fail(res, '查询失败');
  }
});

// 更新 AI 配置（仅课程组长）
router.put('/config', auth, roleCheck('leader'), async (req, res) => {
  const { enabled, apiKey } = req.body;
  const patch = {};

  if (typeof enabled === 'boolean') patch.enabled = enabled;

  if (typeof apiKey === 'string') {
    const key = apiKey.trim();
    if (!key) return fail(res, 'API Key 不能为空');
    if (key.length < 8) return fail(res, 'API Key 格式不正确');
    patch.apiKey = key;
  }

  if (!Object.keys(patch).length) return fail(res, '没有需要保存的配置');

  try {
    const cfg = await saveAIConfig(patch);
    let msg = 'AI 服务配置已保存';
    if (patch.apiKey) msg = 'API Key 已更新，立即生效';
    else if (typeof enabled === 'boolean') msg = enabled ? 'AI 出题服务已启用' : 'AI 出题服务已关闭';
    success(res, cfg, msg);
  } catch (err) {
    console.error(err);
    fail(res, '保存失败');
  }
});

// 测试当前 API Key 与模型连接（仅课程组长）
router.post('/config/test', auth, roleCheck('leader'), async (req, res) => {
  try {
    const result = await testConnection();
    if (!result.ok) return fail(res, result.message);
    success(
      res,
      result,
      `连接成功：${result.provider} / ${result.model}（${result.latency}ms）`
    );
  } catch (err) {
    console.error(err);
    fail(res, '连接测试失败');
  }
});

module.exports = router;
