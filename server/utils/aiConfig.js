/**
 * AI 服务配置（持久化到 system_config）
 * 支持课程组长在系统设置中修改 API Key，保存后立即生效，无需重启后端
 */
const pool = require('./db');

const CONFIG_KEY = 'ai_config';
const PROVIDER_KEY = (process.env.AI_PROVIDER || 'deepseek').toLowerCase();

const PROVIDER_META = {
  deepseek: {
    name: 'DeepSeek',
    model: process.env.DEEPSEEK_MODEL || 'deepseek-flash',
    apiKey: process.env.DEEPSEEK_API_KEY || ''
  },
  doubao: {
    name: '豆包',
    model: process.env.DOUBAO_MODEL || '',
    apiKey: process.env.DOUBAO_API_KEY || ''
  }
};

const DEFAULT_CONFIG = {
  providerKey: PROVIDER_META[PROVIDER_KEY] ? PROVIDER_KEY : 'deepseek',
  provider: (PROVIDER_META[PROVIDER_KEY] || PROVIDER_META.deepseek).name,
  model: (PROVIDER_META[PROVIDER_KEY] || PROVIDER_META.deepseek).model,
  apiKey: (PROVIDER_META[PROVIDER_KEY] || PROVIDER_META.deepseek).apiKey,
  enabled: true
};

async function getAIConfig() {
  const [rows] = await pool.query(
    'SELECT config_value FROM system_config WHERE config_key = ?',
    [CONFIG_KEY]
  );
  if (!rows.length) return { ...DEFAULT_CONFIG };
  try {
    const saved = JSON.parse(rows[0].config_value);
    return { ...DEFAULT_CONFIG, ...saved };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

async function saveAIConfig(patch) {
  const current = await getAIConfig();
  const next = { ...current, ...patch };
  await pool.query(
    `INSERT INTO system_config (config_key, config_value) VALUES (?, ?)
     ON CONFLICT (config_key) DO UPDATE SET config_value = EXCLUDED.config_value, update_time = NOW()`,
    [CONFIG_KEY, JSON.stringify(next)]
  );
  return next;
}

async function isAIEnabled() {
  const cfg = await getAIConfig();
  return cfg.enabled !== false;
}

module.exports = { getAIConfig, saveAIConfig, isAIEnabled, PROVIDER_META };
