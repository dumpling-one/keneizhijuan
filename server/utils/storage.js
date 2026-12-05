/**
 * 对象存储（Supabase Storage）
 *
 * 后端部署到云平台后本地磁盘是临时的，上传的文件必须存到对象存储。
 * 配置来自 server/.env.supabase 或部署平台的环境变量：
 *   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / SUPABASE_BUCKET
 * 未配置时自动回退到本地 uploads 目录，保证本地开发可用。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const BUCKET = process.env.SUPABASE_BUCKET || 'uploads';

const LOCAL_ROOT = path.join(__dirname, '../../uploads');

function isStorageEnabled() {
  return Boolean(SUPABASE_URL && SERVICE_KEY);
}

function buildKey(folder, originalName) {
  const ext = path.extname(originalName || '').toLowerCase();
  const stamp = Date.now();
  const rand = crypto.randomBytes(4).toString('hex');
  const safeFolder = String(folder || '').replace(/^\/+|\/+$/g, '');
  return safeFolder ? `${safeFolder}/${stamp}_${rand}${ext}` : `${stamp}_${rand}${ext}`;
}

/**
 * 保存文件
 * @param {Buffer} buffer 文件内容
 * @param {string} originalName 原始文件名（用于取扩展名）
 * @param {string} folder 存储目录，如 papers / avatars / resources
 * @returns {Promise<{ key: string, url: string, storage: 'supabase'|'local' }>}
 */
async function saveFile(buffer, originalName, folder) {
  const key = buildKey(folder, originalName);

  if (!isStorageEnabled()) {
    const localPath = path.join(LOCAL_ROOT, key);
    fs.mkdirSync(path.dirname(localPath), { recursive: true });
    fs.writeFileSync(localPath, buffer);
    return { key, url: `/uploads/${key}`, storage: 'local' };
  }

  const uploadUrl = `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${key}`;
  const resp = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/octet-stream',
      'x-upsert': 'true'
    },
    body: buffer
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`上传到对象存储失败(${resp.status}): ${text.slice(0, 200)}`);
  }

  return {
    key,
    url: `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${key}`,
    storage: 'supabase'
  };
}

/**
 * 把数据库里的 file_path 归一化为存储对象的 key
 * 兼容三种历史写法：  "resources/a.pdf"、"/uploads/resources/a.pdf"、完整云端 URL
 */
function normalizeKey(filePathOrUrl) {
  let rel = String(filePathOrUrl || '').replace(/\\/g, '/');
  const publicPrefix = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;
  if (SUPABASE_URL && rel.startsWith(publicPrefix)) rel = rel.slice(publicPrefix.length);
  if (rel.startsWith('/uploads/')) rel = rel.slice('/uploads/'.length);
  else if (rel.startsWith('uploads/')) rel = rel.slice('uploads/'.length);
  return rel.replace(/^\/+/, '');
}

/** 生成可供前端直接访问的 URL */
function publicUrl(filePathOrUrl) {
  if (!filePathOrUrl) return '';
  const raw = String(filePathOrUrl);
  if (/^https?:\/\//i.test(raw)) return raw;
  const key = normalizeKey(raw);
  if (!isStorageEnabled()) return `/uploads/${key}`;
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${key}`;
}

/**
 * 读取文件内容为 Buffer（云端优先，未配置或失败时回退本地）
 * @returns {Promise<Buffer|null>}
 */
async function readFile(filePathOrUrl) {
  if (!filePathOrUrl) return null;
  const key = normalizeKey(filePathOrUrl);

  if (isStorageEnabled()) {
    try {
      const resp = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${key}`, {
        headers: { Authorization: `Bearer ${SERVICE_KEY}` }
      });
      if (resp.ok) return Buffer.from(await resp.arrayBuffer());
      console.warn(`读取云端文件失败(${resp.status}): ${key}`);
    } catch (err) {
      console.warn('读取云端文件异常:', err.message);
    }
  }

  const localPath = path.join(LOCAL_ROOT, key);
  try {
    if (fs.existsSync(localPath)) return fs.readFileSync(localPath);
  } catch (err) {
    console.warn('读取本地文件失败:', err.message);
  }
  return null;
}

/**
 * 删除文件，兼容对象存储 URL、相对 key 和旧的本地路径
 */
async function deleteFile(filePathOrUrl) {
  if (!filePathOrUrl) return;
  const key = normalizeKey(filePathOrUrl);

  if (isStorageEnabled()) {
    try {
      const resp = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${key}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${SERVICE_KEY}` }
      });
      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        console.warn(`删除云端文件失败(${resp.status}): ${text.slice(0, 200)}`);
      }
    } catch (err) {
      console.warn('删除云端文件异常:', err.message);
    }
  }

  const localPath = path.join(LOCAL_ROOT, key);
  try {
    if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
  } catch (err) {
    console.warn('删除本地文件失败:', err.message);
  }
}

module.exports = { isStorageEnabled, saveFile, deleteFile, readFile, publicUrl, normalizeKey, BUCKET };
