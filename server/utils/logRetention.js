/**
 * 操作日志保留策略
 *
 * operation_log 仅用于「设备与操作监控」和最近操作的撤回审计。
 * 为控制数据库存储，只保留最近 48 小时，超出部分自动清理。
 *
 * 说明：该清理只删除审计日志，不会影响试卷、资源、课程、作答等业务数据。
 */
const pool = require('./db');

const RETENTION_HOURS = 48;
const CLEAN_INTERVAL_MS = 60 * 60 * 1000; // 每小时清理一次
const BATCH_SIZE = 5000; // 分批删除，避免一次性长事务

let timer = null;

async function purgeExpiredLogs() {
  try {
    let total = 0;
    for (;;) {
      const [result] = await pool.query(
        `DELETE FROM operation_log
         WHERE id IN (
           SELECT id FROM operation_log
           WHERE created_at < CURRENT_TIMESTAMP - (? * INTERVAL '1 hour')
           LIMIT ?
         )`,
        [RETENTION_HOURS, BATCH_SIZE]
      );
      const affected = result?.affectedRows || 0;
      total += affected;
      if (affected < BATCH_SIZE) break;
    }
    if (total > 0) {
      console.log(`🧹 操作日志清理完成：删除 ${total} 条（仅保留最近 ${RETENTION_HOURS} 小时）`);
    }
  } catch (err) {
    console.error('操作日志清理失败:', err.message);
  }
}

/** 启动时清理一次，之后每小时清理一次 */
function startLogRetention() {
  if (timer) return;
  purgeExpiredLogs();
  timer = setInterval(purgeExpiredLogs, CLEAN_INTERVAL_MS);
  if (timer.unref) timer.unref();
}

module.exports = { startLogRetention, purgeExpiredLogs, RETENTION_HOURS };
