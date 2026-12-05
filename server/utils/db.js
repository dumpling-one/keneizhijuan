/**
 * 数据访问层：连接 Supabase / PostgreSQL
 *
 * 为了尽量少改动原有业务代码，这里在 pg 之上做了一层 mysql2 风格的兼容：
 *  - 支持 `?` 占位符（自动转换为 $1..$n）
 *  - 支持 mysql2 的反引号标识符（自动转换为双引号）
 *  - 支持 `IN (?)` 数组展开、`VALUES ?` 批量插入展开
 *  - 返回值保持 `[rows, fields]` / `[{ insertId, affectedRows }]` 形状
 *  - 支持 pool.getConnection() 与 beginTransaction/commit/rollback
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');

// 读取 server/.env.supabase（优先于 .env 中的同名变量）
const supabaseEnvPath = path.join(__dirname, '..', '.env.supabase');
if (fs.existsSync(supabaseEnvPath)) {
  require('dotenv').config({ path: supabaseEnvPath, override: true });
}

const { Pool, types } = require('pg');

// BIGINT / NUMERIC 默认返回字符串，统一转成数字，保持与原 MySQL 行为一致
types.setTypeParser(20, v => Number(v)); // int8
types.setTypeParser(1700, v => Number(v)); // numeric

const connectionString = process.env.SUPABASE_DB_URL;
if (!connectionString) {
  throw new Error('缺少 SUPABASE_DB_URL，请在 server/.env.supabase 或 server/.env 中配置 Supabase 连接串');
}

const pgPool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false },
  // Supabase 连接池默认 UTC，这里通过连接启动参数把会话时区设为北京时间
  options: '-c timezone=Asia/Shanghai',
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000
});

pgPool.on('error', err => {
  console.error('❌ PostgreSQL 连接池错误:', err.message);
});

/** 把 MySQL 风格的 SQL 转成 PostgreSQL 可接受的形式（处理反引号与引号状态） */
function normalizeSql(sql) {
  let out = '';
  let state = null; // single | double | line | block
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (state === 'single') {
      out += ch;
      if (ch === "'") {
        if (sql[i + 1] === "'") {
          out += "'";
          i++;
        } else {
          state = null;
        }
      }
      continue;
    }
    if (state === 'double') {
      out += ch;
      if (ch === '"') {
        if (sql[i + 1] === '"') {
          out += '"';
          i++;
        } else {
          state = null;
        }
      }
      continue;
    }
    if (state === 'line') {
      out += ch;
      if (ch === '\n') state = null;
      continue;
    }
    if (state === 'block') {
      out += ch;
      if (ch === '*' && sql[i + 1] === '/') {
        out += '/';
        i++;
        state = null;
      }
      continue;
    }
    if (ch === "'") { state = 'single'; out += ch; continue; }
    if (ch === '"') { state = 'double'; out += ch; continue; }
    if (ch === '`') { out += '"'; continue; }
    if (ch === '-' && sql[i + 1] === '-') { state = 'line'; out += '--'; i++; continue; }
    if (ch === '/' && sql[i + 1] === '*') { state = 'block'; out += '/*'; i++; continue; }
    out += ch;
  }
  return out;
}

/** 绑定参数：处理 ? 占位符、IN (?) 数组、VALUES ? 批量 */
function bindParams(sql, params) {
  const values = [];
  let out = '';
  let state = null;
  let paramIndex = 0;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (state === 'single') {
      out += ch;
      if (ch === "'") {
        if (sql[i + 1] === "'") { out += "'"; i++; } else { state = null; }
      }
      continue;
    }
    if (state === 'double') {
      out += ch;
      if (ch === '"') {
        if (sql[i + 1] === '"') { out += '"'; i++; } else { state = null; }
      }
      continue;
    }
    if (state === 'line') {
      out += ch;
      if (ch === '\n') state = null;
      continue;
    }
    if (state === 'block') {
      out += ch;
      if (ch === '*' && sql[i + 1] === '/') { out += '/'; i++; state = null; }
      continue;
    }
    if (ch === "'") { state = 'single'; out += ch; continue; }
    if (ch === '"') { state = 'double'; out += ch; continue; }
    if (ch === '-' && sql[i + 1] === '-') { state = 'line'; out += '--'; i++; continue; }
    if (ch === '/' && sql[i + 1] === '*') { state = 'block'; out += '/*'; i++; continue; }

    if (ch === '?') {
      const value = params[paramIndex++];
      const tail = out.trimEnd();
      const isBulkValues = /(^|\s)VALUES$/i.test(tail) && Array.isArray(value) && Array.isArray(value[0]);
      const isInList = /\bIN\s*\($/i.test(tail) && Array.isArray(value);

      if (isBulkValues) {
        if (!value.length) {
          out += '(NULL)';
        } else {
          const rows = value.map(row => {
            const holders = row.map(item => {
              values.push(item);
              return '$' + values.length;
            });
            return '(' + holders.join(', ') + ')';
          });
          out += rows.join(', ');
        }
      } else if (isInList) {
        if (!value.length) {
          out += 'NULL';
        } else {
          out += value.map(item => {
            values.push(item);
            return '$' + values.length;
          }).join(', ');
        }
      } else {
        values.push(value);
        out += '$' + values.length;
      }
      continue;
    }

    out += ch;
  }

  return { sql: out, values };
}

function isSelectLike(sql) {
  return /^\s*(select|with|show|values|table|explain)\b/i.test(sql);
}

function normalizeError(err) {
  if (!err) return err;
  // 把 PostgreSQL 错误码映射回 mysql2 常见错误码，兼容原有判断
  if (err.code === '23505') err.code = 'ER_DUP_ENTRY';
  else if (err.code === '23503') err.code = 'ER_ROW_IS_REFERENCED_2';
  else if (err.code === '23502') err.code = 'ER_BAD_NULL_ERROR';
  return err;
}

async function runQuery(target, sql, params) {
  const normalized = normalizeSql(String(sql));
  const bound = bindParams(normalized, Array.isArray(params) ? params : []);
  try {
    const result = await target.query(bound.sql, bound.values);
    if (isSelectLike(bound.sql)) {
      return [result.rows, result.fields];
    }
    const first = result.rows && result.rows[0];
    return [{
      insertId: first ? first.id : undefined,
      affectedRows: result.rowCount,
      changedRows: result.rowCount
    }, result.fields];
  } catch (err) {
    throw normalizeError(err);
  }
}

const pool = {
  query: (sql, params) => runQuery(pgPool, sql, params),
  // 兼容 mysql2 的 pool.escape：把值转成 SQL 字面量
  escape(value) {
    if (value === null || value === undefined) return 'NULL';
    if (typeof value === 'number') return String(value);
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    if (value instanceof Date) {
      const p = n => String(n).padStart(2, '0');
      return `'${value.getFullYear()}-${p(value.getMonth() + 1)}-${p(value.getDate())} ${p(value.getHours())}:${p(value.getMinutes())}:${p(value.getSeconds())}'`;
    }
    return "'" + String(value).replace(/'/g, "''") + "'";
  },
  async getConnection() {
    const client = await pgPool.connect();
    return {
      query: (sql, params) => runQuery(client, sql, params),
      beginTransaction: () => client.query('BEGIN'),
      commit: () => client.query('COMMIT'),
      rollback: () => client.query('ROLLBACK'),
      release: () => client.release()
    };
  },
  end: () => pgPool.end()
};

// 测试连接
pgPool.query('SELECT 1')
  .then(() => console.log('✅ Supabase PostgreSQL 连接成功'))
  .catch(err => {
    console.error('❌ Supabase PostgreSQL 连接失败:', err.message);
    console.log('请检查 server/.env.supabase 中的 SUPABASE_DB_URL');
  });

module.exports = pool;
