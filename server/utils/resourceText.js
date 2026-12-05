/**
 * 汇总课程资料正文，供 AI 出题时作为严格的范围依据。
 * 支持 txt/md/java/pdf/docx/pptx 等格式（依赖 utils/fileText.extractText）。
 */
const path = require('path');
const pool = require('./db');
const { extractText } = require('./fileText');
const { readFile } = require('./storage');

/**
 * @param {number} courseId
 * @param {number} maxFiles 最多取多少份资料
 * @param {number} maxTotalChars 汇总文本最大长度
 * @returns {Promise<{hasResources:boolean, resourceNames:string[], text:string}>}
 */
async function gatherCourseResources(courseId, maxFiles = 12, maxTotalChars = 12000) {
  const [resources] = await pool.query(
    'SELECT file_name, file_path, file_type FROM course_resource WHERE course_id = ? AND is_available = 1 ORDER BY id',
    [courseId]
  );

  const parts = [];
  const names = [];
  for (const r of resources.slice(0, maxFiles)) {
    names.push(r.file_name);
    let body = '';
    try {
      const buf = await readFile(r.file_path);
      body = buf ? await extractText(buf, r.file_type || path.extname(r.file_name)) : '';
    } catch (_) {
      body = '';
    }
    parts.push(`【资料】${r.file_name}\n${(body || '').slice(0, 4000)}`);
  }

  return {
    hasResources: resources.length > 0,
    resourceNames: names,
    text: parts.join('\n\n').slice(0, maxTotalChars)
  };
}

module.exports = { gatherCourseResources };
