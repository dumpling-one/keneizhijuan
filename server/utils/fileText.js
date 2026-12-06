/**
 * 从上传的试卷/资料文件中提取纯文本，供 AI 解析使用
 * 支持任意文件：按扩展名 + 文件魔数自动识别。
 *   - 文本类（txt/md/java/csv...）→ 直接读 utf8
 *   - PDF → pdf-parse 优先，失败则回退到 pdfjs-dist（兼容 xref stream 等）
 *   - Word docx（zip 结构）→ mammoth
 *   - 其余未知类型：若判定为文本则按 utf8 读取；纯二进制（旧版 .doc、图片等）返回空串
 * 注意：解析失败时绝不把文件原始字节返回给 AI，避免乱码污染。
 */
const fs = require('fs');
const path = require('path');

const TEXT_EXTS = ['txt', 'md', 'java', 'text', 'csv', 'json', 'xml', 'html', 'htm', 'log', 'py', 'js', 'ts', 'c', 'cpp', 'sql'];

function headStr(buf, n) {
  return Buffer.from(buf.slice(0, n)).toString('latin1');
}
function isPdf(buf) {
  return buf.length >= 4 && headStr(buf, 4) === '%PDF';
}
function isZip(buf) {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b; // PK：docx/pptx 等 Office 文档
}

// 解码 XML 实体（pptx slide 文本里常见 &amp; &lt; 等）
function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

/**
 * 从 pptx（zip 结构）提取幻灯片文本：解析 ppt/slides/slideN.xml 中的 <a:t> 节点
 */
async function pptxText(buf) {
  let JSZip;
  try {
    JSZip = require('jszip');
  } catch (_) {
    return '';
  }
  const zip = await JSZip.loadAsync(buf);
  const slideFiles = Object.keys(zip.files)
    .filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => {
      const na = +(a.match(/slide(\d+)\.xml/) || [])[1];
      const nb = +(b.match(/slide(\d+)\.xml/) || [])[1];
      return na - nb;
    });
  let text = '';
  for (const f of slideFiles) {
    const xml = await zip.file(f).async('string');
    const matches = xml.match(/<a:t>([\s\S]*?)<\/a:t>/g) || [];
    const line = matches
      .map(m => decodeXmlEntities(m.replace(/<\/?a:t>/g, '')))
      .filter(s => s && s.trim())
      .join('');
    if (line) text += line + '\n';
  }
  return text;
}
function looksLikeText(buf) {
  // 二进制文件通常含大量 0x00；文本文件极少出现
  if (buf.length === 0) return false;
  let nullCount = 0;
  const sample = buf.length > 8192 ? 8192 : buf.length;
  for (let i = 0; i < sample; i++) if (buf[i] === 0) nullCount++;
  return nullCount / sample <= 0.01;
}

// pdfjs-dist 配置（惰性加载，避免服务启动时的 canvas 警告）
let _pdfjsReady = false;
function getPdfjs() {
  if (_pdfjsReady) return require('pdfjs-dist/legacy/build/pdf.js');
  const pdfjsLib = require('pdfjs-dist/legacy/build/pdf.js');
  pdfjsLib.GlobalWorkerOptions.workerSrc = require.resolve('pdfjs-dist/legacy/build/pdf.worker.min.js');
  _pdfjsReady = true;
  return pdfjsLib;
}

async function pdfTextViaPdfjs(buf) {
  const pdfjsLib = getPdfjs();
  const base = path.dirname(require.resolve('pdfjs-dist/package.json'));
  const fileUrl = p => 'file:///' + p.replace(/\\/g, '/');
  const doc = await pdfjsLib.getDocument({
    data: new Uint8Array(buf),
    useSystemFonts: true,
    cMapUrl: fileUrl(path.join(base, 'cmaps')) + '/',
    cMapPacked: true,
    standardFontDataUrl: fileUrl(path.join(base, 'standard_fonts')) + '/',
  }).promise;
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    text += content.items.map(it => it.str).join('') + '\n';
  }
  return text;
}

async function extractText(filePath, fileType) {
  if (!filePath) return '';
  const ext = String(fileType || (Buffer.isBuffer(filePath) ? '' : path.extname(filePath))).toLowerCase().replace(/^\./, '');

  let buf;
  try {
    // 支持直接传入内存中的文件内容（对象存储上传场景不再落盘）
    buf = Buffer.isBuffer(filePath) ? filePath : fs.readFileSync(filePath);
  } catch (err) {
    console.warn('⚠️ 读取文件失败:', err.message);
    return '';
  }
  if (!buf || buf.length === 0) return '';

  // 1. 明确的文本格式
  if (TEXT_EXTS.includes(ext)) {
    return buf.toString('utf8');
  }

  // 2. PDF：pdf-parse 优先，失败回退 pdfjs-dist
  if (isPdf(buf) || ext === 'pdf') {
    try {
      const pdfParse = require('pdf-parse');
      const data = await pdfParse(buf, { version: 'v2.0.550' });
      if (data && data.text && data.text.trim()) return data.text;
    } catch (err) {
      console.warn('⚠️ pdf-parse 提取失败，尝试 pdfjs 回退:', err.message);
    }
    try {
      const text = await pdfTextViaPdfjs(buf);
      if (text && text.trim()) return text;
    } catch (err) {
      console.warn('⚠️ pdfjs 提取失败:', err.message);
    }
    return ''; // 两种都失败：不返回原始字节
  }

  // 3. Office 文档（zip 结构）：pptx 提取幻灯片文本，docx/doc 用 mammoth
  if (isZip(buf) || ['pptx', 'docx', 'doc'].includes(ext)) {
    if (ext === 'pptx') {
      try {
        const text = await pptxText(buf);
        if (text && text.trim()) return text;
      } catch (err) {
        console.warn('⚠️ pptx 文本提取失败:', err.message);
      }
      return '';
    }
    // docx / doc 或未知 zip：先尝试 Word，再尝试 pptx
    try {
      const mammoth = require('mammoth');
      // filePath 可能是内存 Buffer（multer memoryStorage 场景）或磁盘路径，
      // 统一用已就绪的 buf 入参，避免把 Buffer 当路径传给 mammoth 导致解析为空
      const result = await mammoth.extractRawText({ buffer: buf });
      if (result && result.value && result.value.trim()) return result.value;
    } catch (err) {
      console.warn('⚠️ Word 文本提取失败:', err.message);
    }
    try {
      const text = await pptxText(buf);
      if (text && text.trim()) return text;
    } catch (_) {}
    return '';
  }

  // 4. 兜底：未识别但本质是文本的文件（如无扩展名文本），按 utf8 读取
  if (looksLikeText(buf)) {
    return buf.toString('utf8');
  }

  return '';
}

module.exports = { extractText };
