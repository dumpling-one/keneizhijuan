/**
 * 大模型统一调用封装层（OpenAI 兼容协议）
 * 支持 DeepSeek / 豆包，所有 AI 调用统一走此入口，与业务代码解耦
 * 通过 .env 的 AI_PROVIDER 切换：deepseek | doubao
 */
const axios = require('axios');
const { getAIConfig } = require('../utils/aiConfig');
require('dotenv').config();

const PROVIDER = (process.env.AI_PROVIDER || 'deepseek').toLowerCase();

const PROVIDERS = {
  deepseek: {
    name: 'DeepSeek',
    apiKey: process.env.DEEPSEEK_API_KEY || '',
    model: process.env.DEEPSEEK_MODEL || 'deepseek-flash',
    baseUrl: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com'
  },
  doubao: {
    name: '豆包',
    apiKey: process.env.DOUBAO_API_KEY || '',
    model: process.env.DOUBAO_MODEL || 'ep-20241201xxxxx',
    baseUrl: process.env.DOUBAO_BASE_URL || 'https://ark.cn-beijing.volces.com/api/v3'
  }
};

/**
 * 读取运行时配置：优先使用系统设置中保存的 API Key / 模型，缺失时回退到 .env
 */
async function getActiveProviderConfig() {
  let saved = {};
  try {
    saved = await getAIConfig();
  } catch (_) {}

  const providerKey = PROVIDERS[saved.providerKey] ? saved.providerKey : PROVIDER;
  const base = PROVIDERS[providerKey] || PROVIDERS.deepseek;
  return {
    providerKey,
    name: base.name,
    apiKey: saved.apiKey || base.apiKey,
    model: saved.model || base.model,
    baseUrl: base.baseUrl
  };
}

/**
 * 通用调用大模型（OpenAI 兼容 chat/completions）
 */
async function callModel(messages, temperature = 0.7, maxTokens = 4096, enableThinking = false) {
  const cfg = await getActiveProviderConfig();
  if (!cfg.apiKey || cfg.apiKey === 'your_api_key_here') {
    console.warn(`⚠️ ${cfg.name} API Key 未配置，返回模拟数据`);
    return null;
  }

  const url = cfg.baseUrl.endsWith('/chat/completions')
    ? cfg.baseUrl
    : `${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`;

  try {
    const response = await axios.post(url, {
      model: cfg.model,
      messages,
      temperature,
      max_tokens: maxTokens,
      // 默认关闭思考避免思维链挤占正文；复杂出题可单独开启低强度思考
      ...(cfg.providerKey === 'deepseek' ? {
        thinking: { type: enableThinking ? 'enabled' : 'disabled' },
        ...(enableThinking ? { reasoning_effort: 'low' } : {})
      } : {})
    }, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cfg.apiKey}`
      },
      timeout: 120000
    });

    const choice = response.data.choices[0];
    if (choice.finish_reason === 'length') {
      console.warn(`⚠️ ${cfg.name} 返回内容达到 max_tokens 上限，JSON 可能被截断`, JSON.stringify({ usage: response.data.usage, content_length: choice.message.content?.length || 0, reasoning_length: choice.message.reasoning_content?.length || 0 }));
    }
    return choice.message.content;
  } catch (err) {
    const detail = err.response?.data ? JSON.stringify(err.response.data) : err.message;
    console.error(`❌ ${cfg.name} API 调用失败（model=${cfg.model}）:`, detail);
    return null;
  }
}

/**
 * 测试当前 API Key 是否可用（仅课程组长在系统设置中触发）
 */
async function testConnection() {
  const cfg = await getActiveProviderConfig();
  if (!cfg.apiKey || cfg.apiKey === 'your_api_key_here') {
    return { ok: false, message: 'API Key 未配置' };
  }
  const started = Date.now();
  const content = await callModel(
    [{ role: 'user', content: '请只回复两个字：正常' }],
    0,
    16
  );
  if (!content) {
    return { ok: false, message: '连接失败，请检查 API Key、余额或网络' };
  }
  return {
    ok: true,
    provider: cfg.name,
    model: cfg.model,
    latency: Date.now() - started,
    sample: String(content).trim().slice(0, 20)
  };
}

/**
 * 🔴 智能体1：文档解析智能体
 * 输入：课件文本内容
 * 输出：结构化知识点 JSON
 */
async function parseDocument(content) {
  const messages = [
    {
      role: 'system',
      content: `你是 Java 课程知识点提取专家。请从给定的课件文本中提取 Java 相关的知识点，按章节层级结构组织。
输出严格遵循以下 JSON 格式，不要输出任何其他文字：
{
  "knowledge_points": [
    {
      "chapter": "章节名",
      "items": ["知识点1", "知识点2", ...]
    }
  ]
}`
    },
    {
      role: 'user',
      content: `请从以下课件内容中提取 Java 知识点：\n\n${content.slice(0, 8000)}`
    }
  ];

  const result = await callModel(messages, 0.3);
  if (!result) {
    // 返回模拟数据
    return {
      knowledge_points: [
        { chapter: 'Java 基础语法', items: ['变量与数据类型', '运算符', '流程控制语句', '数组'] },
        { chapter: '面向对象编程', items: ['类与对象', '封装', '继承', '多态', '接口', '抽象类'] },
        { chapter: '异常处理', items: ['异常类体系', 'try-catch-finally', '自定义异常'] },
        { chapter: '集合框架', items: ['List接口', 'Set接口', 'Map接口', '泛型'] },
        { chapter: 'IO流', items: ['字节流', '字符流', '文件操作', '序列化'] },
        { chapter: '多线程', items: ['线程创建', '线程同步', '线程池', '并发工具类'] }
      ]
    };
  }

  try {
    // 尝试解析 JSON
    const jsonStr = result.replace(/```json|```/g, '').trim();
    return JSON.parse(jsonStr);
  } catch {
    return { knowledge_points: [{ chapter: 'AI解析结果', items: [result.slice(0, 200)] }] };
  }
}

function parseJsonLoose(raw) {
  if (!raw) return null;
  let text = String(raw).replace(/```json|```/gi, '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) return null;
  text = text.slice(start, end + 1);
  try {
    return JSON.parse(text);
  } catch (_) {
    try {
      return JSON.parse(text.replace(/,\s*([}\]])/g, '$1'));
    } catch (_) {
      return null;
    }
  }
}

// 归一化 AI 返回的知识点层级结构
function normalizeKnowledgeNode(node, depth = 0) {
  if (node === null || node === undefined) return null;
  if (typeof node === 'string') {
    const name = node.trim().slice(0, 100);
    return name ? { name, explanation: '', children: [] } : null;
  }
  if (typeof node !== 'object' || Array.isArray(node)) return null;

  const name = String(node.name || node.title || node.chapter || node.unit || node.section || '')
    .trim().slice(0, 100);
  if (!name) return null;

  const explanation = String(node.explanation || node.summary || node.description || '').trim();
  const rawChildren = node.children || node.items || node.points || node.sections || node.subs || [];
  const children = depth >= 2 || !Array.isArray(rawChildren)
    ? []
    : rawChildren.map(c => normalizeKnowledgeNode(c, depth + 1)).filter(Boolean).slice(0, 40);

  return { name, explanation, children };
}

/**
 * 🔴 智能体8：课程知识点结构生成
 * 严格按课程资料自身的组织方式（章节 / 大类 / 模块）分层，并为每个知识点补齐解析。
 */
async function generateKnowledgeTree({ courseName, materialText, materialNames = [] }) {
  const messages = [
    {
      role: 'system',
      content: `你是 Java 课程知识点结构梳理专家。请严格按照课程资料自身的组织方式来构建知识点结构：
- 如果资料按章节/单元/小节组织，就按章节分层（最多 3 级，例如 第1章 → 1.1 → 1.1.1）；
- 如果资料按大类/模块组织，就按大类分层；
- 不要套用通用的 Java 教材目录，不要加入资料中完全没有出现的主题。

输出严格为以下 JSON，不要输出任何其他文字：
{
  "hierarchy_type": "chapter 或 category 或 mixed",
  "nodes": [
    {
      "name": "章节或知识点名称",
      "explanation": "该节点的解析",
      "children": [
        { "name": "子知识点", "explanation": "解析", "children": [] }
      ]
    }
  ]
}

解析（explanation）要求：
1. 如果资料本身有讲解，提炼资料原意进行总结，保留关键结论与示例；
2. 如果资料只提到名称、没有讲解（例如只出现 if 语句，却没有 if-else-if 的用法说明），请按 Java 标准知识自动补全解析，讲清定义、语法、典型用法、常见易错点；
3. 叶子知识点 80-200 字，父节点 30-80 字；使用中文，可用 \\n 分段；
4. 名称简洁（不超过 20 个汉字），不要带序号以外的额外修饰。
其他约束：
- 顶层节点 2-10 个，整棵树总节点不超过 45 个；
- 只保留与 Java 课程相关的内容。`
    },
    {
      role: 'user',
      content: `课程名称：${courseName || 'Java 课程'}
资料文件：${materialNames.length ? materialNames.join('、') : '未命名资料'}

【课程资料正文】
${String(materialText || '').slice(0, 18000)}

请按资料自身的结构梳理知识点树，并为每个知识点生成解析。`
    }
  ];

  const result = await callModel(messages, 0.2, 16384, false);
  const parsed = parseJsonLoose(result);
  const rawNodes = parsed && (parsed.nodes || parsed.units || parsed.knowledge_points || parsed.chapters || parsed.tree);
  if (!Array.isArray(rawNodes)) return null;

  const nodes = rawNodes.map(n => normalizeKnowledgeNode(n)).filter(Boolean).slice(0, 12);
  if (!nodes.length) return null;

  return {
    hierarchy_type: ['chapter', 'category', 'mixed'].includes(parsed.hierarchy_type)
      ? parsed.hierarchy_type
      : 'mixed',
    nodes
  };
}

/**
 * 🔴 智能体9：单个知识点解析生成 / 重新生成
 */
async function generateKnowledgeExplanation({ courseName, pointName, pathText, materialText }) {
  const messages = [
    {
      role: 'system',
      content: `你是 Java 课程助教，负责为一个知识点撰写清晰、准确的解析。
要求：
1. 围绕该知识点讲清楚：定义/作用、语法或原理、典型用法（必要时给简短代码示例）、常见易错点；
2. 若课程资料中有对应讲解，以资料为准；资料没有讲解时，按 Java 标准知识补全；
3. 只讲该知识点及其必要的前置概念，不要扩展无关内容；
4. 中文输出，200-400 字，可用换行分段，直接输出解析正文，不要标题、不要“以下是解析”之类的话。`
    },
    {
      role: 'user',
      content: `课程：${courseName || 'Java 课程'}
知识点：${pointName}
所属层级：${pathText || pointName}
${materialText ? `\n【课程资料参考】\n${String(materialText).slice(0, 8000)}` : ''}

请撰写该知识点的解析。`
    }
  ];

  const result = await callModel(messages, 0.5, 1600, false);
  if (!result) return null;
  return String(result)
    .replace(/^```[a-zA-Z]*\s*/g, '')
    .replace(/```$/g, '')
    .trim()
    .slice(0, 4000);
}

/**
 * 🔴 智能体2：试卷批阅智能体
 * 输入：试卷题目 + 学生答案
 * 输出：分数、错题、解析、代码修改建议
 */
async function gradePaper(paper, studentAnswers, knowledgeMasterRecords) {
  const prompt = `你是 Java 编程教育专家，请严格按照评分标准批阅学生试卷。

【试卷信息】
${JSON.stringify(paper, null, 2)}

【学生答案】
${JSON.stringify(studentAnswers, null, 2)}

【评分规则】
- 每道题的满分以【试卷信息】中该题的 score 字段为准，不得使用固定分值
- 单选题：选对得该题满分，选错得0分
- 多选题：完全正确得该题满分，部分正确得该题满分的一半，有错误选项得0分
- Java编程题：根据代码正确性、完整性、规范性，在该题满分范围内酌情给分

请严格按以下 JSON 格式返回批阅结果：
{
  "total_score": 85,
  "score_details": [
    {
      "question_id": 1,
      "question_type": "single|multi|code",
      "student_answer": "学生答案",
      "correct_answer": "正确答案",
      "score": 3,
      "max_score": 3,
      "is_correct": true,
      "analysis": "解析说明",
      "code_feedback": "编程题代码修改建议（仅编程题有）"
    }
  ],
  "summary": "总体评价",
  "weak_knowledge_points": ["薄弱知识点1", "薄弱知识点2"]
}`;

  const messages = [
    { role: 'system', content: '你是严格公正的Java试卷批阅专家，必须严格按照评分标准打分，不能给人情分。' },
    { role: 'user', content: prompt }
  ];

  const result = await callModel(messages, 0.2);
  if (!result) {
    // 模拟批阅结果（用于演示）
    return mockGradePaper(paper, studentAnswers);
  }

  try {
    const jsonStr = result.replace(/```json|```/g, '').trim();
    return sanitizeGrade(JSON.parse(jsonStr), paper);
  } catch {
    return sanitizeGrade(mockGradePaper(paper, studentAnswers), paper);
  }
}

/**
 * 归一化批阅结果：单题得分不超过该题满分，总分不超过 100
 */
function sanitizeGrade(result, paper) {
  if (!result) return result;
  const maxByQuestion = {};
  (paper?.questions || []).forEach(q => {
    maxByQuestion[q.id] = Number(q.score) ||
      (q.question_type === 'code' ? 10 : q.question_type === 'multi' ? 4 : 3);
  });

  if (Array.isArray(result.score_details) && result.score_details.length > 0) {
    result.score_details = result.score_details.map(d => {
      // 以试卷中该题的真实满分为准，AI 返回的 max_score 可能是固定默认值
      const paperMax = Number(maxByQuestion[d.question_id]);
      const max = Number.isFinite(paperMax) && paperMax > 0
        ? paperMax
        : (Number(d.max_score) || 10);
      let score = Number(d.score) || 0;
      score = Math.min(Math.max(score, 0), max);
      return { ...d, max_score: max, score };
    });
    const sum = result.score_details.reduce((acc, d) => acc + d.score, 0);
    result.total_score = Math.min(100, Math.max(0, Math.round(sum * 10) / 10));
  } else {
    result.total_score = Math.min(100, Math.max(0, Number(result.total_score) || 0));
  }
  return result;
}

// 模拟批阅
function mockGradePaper(paper, studentAnswers) {
  let totalScore = 0;
  let totalPossible = 0;
  const details = [];

  for (const q of paper.questions) {
    const ans = studentAnswers[q.id] || '';
    const full = Number(q.score) || (q.question_type === 'code' ? 10 : q.question_type === 'multi' ? 4 : 3);
    totalPossible += full;
    let score = 0;
    let isCorrect = false;

    if (q.question_type === 'single') {
      isCorrect = ans.trim().toUpperCase() === (q.answer || '').trim().toUpperCase();
      score = isCorrect ? full : 0;
    } else if (q.question_type === 'multi') {
      const correct = (q.answer || '').split(',').map(s => s.trim().toUpperCase()).sort();
      const student = ans.split(',').map(s => s.trim().toUpperCase()).sort();
      const match = correct.length > 0 && correct.every((v, i) => v === student[i]);
      isCorrect = match;
      if (match) score = full;
      else {
        // 部分正确
        const studentSet = new Set(student);
        const correctSet = new Set(correct);
        let rightCount = 0;
        correct.forEach(c => studentSet.has(c) && rightCount++);
        let hasWrong = false;
        student.forEach(s => !correctSet.has(s) && (hasWrong = true));
        score = rightCount > 0 && !hasWrong ? Math.round(full / 2) : 0;
      }
    } else if (q.question_type === 'code') {
      // 编程题模拟给分
      const hasCode = ans && ans.length > 20;
      score = hasCode ? Math.max(1, full - 2) : 0;
      isCorrect = hasCode;
    }

    totalScore += score;
    details.push({
      question_id: q.id,
      question_type: q.question_type,
      student_answer: ans,
      correct_answer: q.answer,
      score,
      max_score: full,
      is_correct: isCorrect,
      analysis: q.analysis || '请参考课件相关知识点',
      code_feedback: q.question_type === 'code' ? '建议参考标准实现，注意边界条件处理' : null
    });
  }

  return {
    total_score: totalScore,
    score_details: details,
    summary: (totalPossible > 0 ? totalScore / totalPossible : 0) >= 0.6
      ? '整体表现良好，继续保持！' : '基础较为薄弱，建议加强相关知识点练习',
    weak_knowledge_points: ['需要加强练习的知识点']
  };
}

/**
 * 🔴 智能体3：变式出题智能体
 * 输入：知识点掌握记录、难度配比、试卷类型
 * 输出：固定格式试卷 JSON（10单选 + 5多选 + 5编程）
 */
async function generatePaper(knowledgePoints, difficultyConfig = {}, paperType = 'pre_test', resourceContent = '', options = {}) {
  const defaultDiff = difficultyConfig || {
    simple: 0.3,
    middle: 0.5,
    hard: 0.2
  };

  const customCounts = options.customCounts || null;
  const customScores = options.scores || null;
  const customRange = options.range || '';
  const expectedCounts = customCounts || { single: 10, multi: 5, code: 5 };
  const scoreSpec = customScores
    ? `单选题每题${customScores.single ?? 3}分、多选题每题${customScores.multi ?? 4}分、编程题每题${customScores.code ?? 10}分`
    : '单选题3分/题、多选题4分/题、编程题10分/题';
  const countRule = customCounts
    ? `严格按指定数量出题：单选题 ${expectedCounts.single} 道、多选题 ${expectedCounts.multi} 道、编程题 ${expectedCounts.code} 道；数量为 0 的题型不要出题。${scoreSpec}`
    : `严格10道单选题（3分/题）+ 5道多选题（4分/题）+ 5道Java编程题（10分/题），总分100分`;

  const typeNames = {
    pre_test: '摸底模拟卷',
    practice: '定向补练卷',
    final_test: '终结考试卷',
    daily_practice: '考前练习（平时练习，不计入考试成绩）'
  };

  const kpText = knowledgePoints.length
    ? knowledgePoints.map(k =>
      `- ${k.name} (章节:${k.chapter || '未分类'}, 错误频次:${k.wrongCount || 0})`
    ).join('\n')
    : '未提供知识点清单，必须严格依据下方课程资料或课程简介确定出题范围，禁止超纲。';

  const messages = [
    {
      role: 'system',
      content: `你是 Java 教育专家，负责出Java 课程${typeNames[paperType]}。
出题规则：
- ${countRule}
- question_type 只能是 single / multi / code，各题型数量必须严格等于指定数量
- difficulty 只能是 simple / middle / hard 之一
- 单选题从ABCD中选一个正确答案；多选题选多个正确答案，用逗号分隔
- 编程题参考答案必须放在 answer 字段，解析放在 analysis 字段，answer 不得留空
${paperType === 'daily_practice' ? '- 编程题只要求编写资料内的表达式、变量声明、赋值或运算代码片段；资料未提及类、方法或输入输出时，禁止补全 class、main、System.out 等结构或 API' : '- 编程题要求写完整Java方法或小程序'}
- 难度分布：简单${defaultDiff.simple*100}%、中等${defaultDiff.middle*100}%、困难${defaultDiff.hard*100}%
- 题目内容仅限以下知识点范围，禁止超纲
${paperType === 'daily_practice' ? `
【考前练习范围硬约束——最高优先级】
- 只能考查目标知识点及课程资料中明确出现的概念、语法和操作，不得依赖 Java 通用知识补充范围
- 资料未提及的 API、类库、框架、版本特性、语句、语法结构及其他主题一律禁止出现在题干、选项、答案和解析中
- 资料外内容即使只作为干扰项、错误示例、反例或解析中的对照，也同样禁止；不得出现“资料未涉及但用作干扰项”之类表述
- 资料不足时，必须围绕已提供内容从定义、辨析、计算、结果判断、简单应用等不同角度重复挖掘，不得为凑满20题扩展范围
- 资料内可选术语不足4个时，使用资料内的数值、表达式、语句或“以上都不是”等通用表述补足选项；可以重复考同一知识点，严禁新增资料外术语
- 若资料仅包含变量、int/double/String、算术与赋值运算符，则只能考这些内容；不得出现 boolean/char 等其他类型、分支循环、数组、字符串方法、输入输出、类与对象、集合、异常等内容
- 上述有限资料下，编程题只写类似 int a = 10;、a += 3;、int result = 5 + 3 * 2; 的代码片段，答案直接放 answer，不写完整程序
- 直接输出检查后的最终 JSON；任何字段都不得包含自检、修改、取舍或创作过程，解析只写最终答案的简明说明` : ''}

请严格按以下JSON格式输出（不要输出任何其他文字）：
{
  "questions": [
    {
      "question_type": "single",
      "difficulty": "simple",
      "knowledge_point": "知识点名称",
      "title": "题目内容",
      "option_a": "选项A",
      "option_b": "选项B",
      "option_c": "选项C",
      "option_d": "选项D",
      "answer": "正确答案(如A 或 A,B)",
      "analysis": "答案解析"
    }
  ]
}`
    },
    {
      role: 'user',
      content: `请基于以下知识点出一套${typeNames[paperType]}：

【目标知识点】
${kpText}

${resourceContent ? `【课程资料摘要】\n${resourceContent.slice(0, 3000)}` : ''}
${customRange ? `【出题范围（严格限定，不得超纲）】\n${customRange}` : ''}

要求：
${paperType === 'practice' ? '- 重点针对错误频次高的知识点出题\n- 简单题答对的知识点只出1次\n- 中/难题答对的知识点出2-3次\n- 答错的知识点多次纳入' : ''}
${paperType === 'daily_practice' ? '- 这是不计入考试成绩的平时练习\n- 只允许使用上方目标知识点和课程资料明确列出的内容，不得把它们仅当作难度参考\n- 若未上传资料，只能依据课程名称与课程简介出题；未提及的知识不能凭课程名称自行推导\n- 题干、选项、答案、解析均不得包含资料外知识；资料不足时重复变换角度，不得扩展范围凑题\n- 直接输出核对后的最终版本，不得在解析中描述自检或修改过程' : ''}
- 各题型数量必须严格等于指定数量，不得多也不得少
- 所有题目必须是Java相关，不能超纲`
    }
  ];

  // 统一关闭思考：思维链会先输出一段推理再给正文，显著增加耗时（实测翻倍），
  // 云端部署平台网关有 30s 硬超时，默认 20 题（含编程题）开启思考极易超时，
  // 导致前端拿到 {error:"request_timeout"} 被误判为“AI 未能生成题目”。
  // 关闭后出题质量仍达标（JSON 格式有效），优先保证可用性。
  const enableThinking = false;
  const maxTok = (paperType === 'daily_practice' || customCounts) ? 16384 : 8192;

  let result = await callModel(
    messages,
    paperType === 'daily_practice' ? 0.2 : 0.8,
    maxTok,
    enableThinking
  );
  // API 不可用：直接走兜底，不浪费重试
  if (!result) {
    return customCounts ? { questions: [] } : mockGeneratePaper(knowledgePoints, paperType);
  }

  let normalized = parsePaperResult(result, knowledgePoints);

  // 解析失败，或固定规格校验不通过：重试一次（降温 + 强调数量精确）
  if (!normalized || (!customCounts && !isValidPaper(normalized, expectedCounts))) {
    const retryUser = {
      ...messages[1],
      content: messages[1].content + '\n\n【重要】请先在内部核对各题型数量，严格等于要求后再输出；只输出 JSON，不要任何解释。'
    };
    result = await callModel([messages[0], retryUser], 0.3, maxTok, enableThinking);
    normalized = result ? parsePaperResult(result, knowledgePoints) : null;
  }

  if (customCounts) {
    // 自定义数量模式：按指定数量裁剪，只要有题就返回，避免空结果被当成报错
    const trimmed = trimToCounts(normalized, expectedCounts);
    if (!trimmed.questions.length) {
      console.warn('⚠️ AI 自定义出题最终无可用题目');
      return { questions: [] };
    }
    return trimmed;
  }

  // 固定规格模式：严格校验，失败走模拟数据兜底
  if (!normalized || !isValidPaper(normalized, expectedCounts)) {
    console.warn('⚠️ AI 出题题型分布不符合指定规格，已回退模拟数据');
    return mockGeneratePaper(knowledgePoints, paperType);
  }
  return normalized;
}

// 解析 AI 返回的试卷 JSON（失败返回 null 并记录日志）
function parsePaperResult(raw, knowledgePoints) {
  if (!raw) return null;
  try {
    const jsonStr = raw.replace(/```json|```/g, '').trim();
    return normalizePaper(JSON.parse(jsonStr), knowledgePoints);
  } catch (err) {
    console.warn('⚠️ AI 出题返回解析失败:', err.message, '响应长度:', raw.length, '响应末尾:', raw.slice(-300));
    return null;
  }
}

// 自定义数量模式：把题目裁剪到各题型指定数量（多出丢弃，不足不硬补）
function trimToCounts(paper, expected) {
  if (!paper || !Array.isArray(paper.questions)) return { questions: [] };
  const out = [];
  for (const t of ['single', 'multi', 'code']) {
    const need = expected[t] || 0;
    out.push(...paper.questions.filter(q => q.question_type === t).slice(0, need));
  }
  return { ...paper, questions: out };
}

// 校验试卷是否为固定规格：10单选 + 5多选 + 5编程
function isValidPaper(paper, expected = { single: 10, multi: 5, code: 5 }) {
  if (!paper || !Array.isArray(paper.questions)) return false;
  const count = { single: 0, multi: 0, code: 0 };
  paper.questions.forEach(q => { if (count[q.question_type] !== undefined) count[q.question_type]++; });
  return ['single', 'multi', 'code'].every(t => count[t] === (expected[t] || 0));
}

/**
 * 归一化 AI 返回的试卷：难度枚举、题型、分值，保证与数据库 ENUM 一致
 */
function normalizePaper(parsed, knowledgePoints = []) {
  const diffMap = {
    easy: 'simple', simple: 'simple', low: 'simple', 简单: 'simple',
    medium: 'middle', middle: 'middle', normal: 'middle', 中等: 'middle',
    hard: 'hard', difficult: 'hard', high: 'hard', 困难: 'hard'
  };
  const typeMap = {
    single: 'single', 单选: 'single', single_choice: 'single', singlechoice: 'single',
    multi: 'multi', 多选: 'multi', multiple: 'multi', multi_choice: 'multi',
    multiple_choice: 'multi', multiple_select: 'multi', multi_select: 'multi',
    code: 'code', programming: 'code', program: 'code', 编程: 'code', 代码: 'code', code_question: 'code'
  };

  if (!parsed || !Array.isArray(parsed.questions)) {
    return parsed;
  }

  const fallbackType = { single: 'simple', multi: 'simple', code: 'middle' };
  parsed.questions = parsed.questions.map((q, i) => {
    const rawType = String(q.question_type || '').toLowerCase();
    const question_type = typeMap[rawType] || typeMap[String(q.question_type || '')] || 'single';
    const table = knowledgePoints[i % Math.max(knowledgePoints.length, 1)];
    return {
      ...q,
      question_type,
      difficulty: diffMap[String(q.difficulty || '').toLowerCase()] || diffMap[String(q.difficulty || '')] || fallbackType[question_type],
      knowledge_point: q.knowledge_point || table?.name || ''
    };
  });
  return parsed;
}

// 模拟生成试卷
function mockGeneratePaper(knowledgePoints, paperType) {
  // 考前练习必须严格限定课程范围，AI 失败时不能使用通用题库冒充练习
  if (paperType === 'daily_practice') return { questions: [] };

  const kps = knowledgePoints && knowledgePoints.length > 0 
    ? knowledgePoints 
    : [{ name: '变量与数据类型' }, { name: '运算符' }, { name: '流程控制' },
       { name: '数组' }, { name: '类与对象' }, { name: '封装' },
       { name: '继承' }, { name: '多态' }, { name: '接口' },
       { name: '异常处理' }, { name: 'List集合' }, { name: 'Map集合' },
       { name: 'IO流' }, { name: '多线程' }];

  const questionBank = {
    single: [
      { type: 'single', title: '以下哪个是Java的基本数据类型？', options: ['String', 'int', 'ArrayList', 'Object'], answer: 'B', analysis: 'int是基本数据类型，其他都是引用类型' },
      { type: 'single', title: 'Java中创建对象使用哪个关键字？', options: ['new', 'create', 'make', 'build'], answer: 'A', analysis: '使用new关键字创建对象' },
      { type: 'single', title: '以下哪个接口用于存储键值对？', options: ['List', 'Set', 'Map', 'Queue'], answer: 'C', analysis: 'Map是键值对存储接口' },
      { type: 'single', title: 'Java中线程休眠使用哪个方法？', options: ['Thread.stop()', 'Thread.sleep()', 'Thread.wait()', 'Thread.halt()'], answer: 'B', analysis: 'Thread.sleep()使线程休眠' },
      { type: 'single', title: '以下哪个类实现了单例模式的最佳实践？', options: ['static类', '枚举', '抽象类', '接口'], answer: 'B', analysis: 'Java枚举天然支持单例' },
      { type: 'single', title: 'try-catch-finally中finally块什么时候执行？', options: ['只有异常时', '只有无异常时', '总是执行', '不执行'], answer: 'C', analysis: 'finally块无论是否异常都会执行' },
      { type: 'single', title: 'Java中==和equals的区别是？', options: ['都是比较值', '==比较引用，equals比较内容', '都是比较引用', '没有区别'], answer: 'B', analysis: '==比较内存地址，equals比较内容' },
      { type: 'single', title: 'String、StringBuilder、StringBuffer哪个线程安全？', options: ['String', 'StringBuilder', 'StringBuffer', '都安全'], answer: 'C', analysis: 'StringBuffer方法有synchronized修饰' },
      { type: 'single', title: 'Java中switch表达式支持从哪个版本开始？', options: ['Java 7', 'Java 8', 'Java 12', 'Java 14'], answer: 'C', analysis: 'Java 12引入预览，Java 14正式支持' },
      { type: 'single', title: '以下哪个不是Java访问修饰符？', options: ['public', 'protected', 'private', 'internal'], answer: 'D', analysis: 'Java四种访问修饰符：default/private/protected/public' }
    ],
    multi: [
      { type: 'multi', title: '以下哪些是Java集合框架中的接口？（多选）', options: ['List', 'Set', 'Map', 'ArrayList'], answer: 'A,B,C', analysis: 'ArrayList是实现类' },
      { type: 'multi', title: 'Java面向对象的特性包括？（多选）', options: ['封装', '继承', '多态', '编译'], answer: 'A,B,C', analysis: '三大特性：封装、继承、多态' },
      { type: 'multi', title: '以下哪些是Java异常类？（多选）', options: ['Exception', 'Error', 'RuntimeException', 'Throwable'], answer: 'A,B,C,D', analysis: '都是异常体系的类' },
      { type: 'multi', title: '实现Runnable接口需要实现哪个方法？（多选）', options: ['run()', 'start()', 'init()', '构造器'], answer: 'A', analysis: '只需要实现run()方法' },
      { type: 'multi', title: '以下哪些是Java IO流的基类？（多选）', options: ['InputStream', 'OutputStream', 'Reader', 'Writer'], answer: 'A,B,C,D', analysis: '四大基类' }
    ],
    code: [
      { type: 'code', title: '编写一个方法，实现两个整数相加', answer: 'public int add(int a, int b) {\n    return a + b;\n}', analysis: '简单的加法方法' },
      { type: 'code', title: '编写一个方法，实现判断一个整数是否为偶数', answer: 'public boolean isEven(int n) {\n    return n % 2 == 0;\n}', analysis: '取模判断' },
      { type: 'code', title: '编写一个方法，计算1到n的和', answer: 'public int sum(int n) {\n    int s = 0;\n    for(int i=1;i<=n;i++) s+=i;\n    return s;\n}', analysis: '循环累加或等差数列公式' },
      { type: 'code', title: '编写一个单例模式（饿汉式）', answer: 'public class Singleton {\n    private static final Singleton INSTANCE = new Singleton();\n    private Singleton(){}\n    public static Singleton getInstance(){ return INSTANCE; }\n}', analysis: '饿汉式立即加载' },
      { type: 'code', title: '编写泛型方法，交换数组两个位置的元素', answer: 'public static <T> void swap(T[] arr, int i, int j) {\n    T temp = arr[i];\n    arr[i] = arr[j];\n    arr[j] = temp;\n}', analysis: '使用泛型' }
    ]
  };

  const questions = [];
  const shuffled = (arr) => arr.sort(() => Math.random() - 0.5);
  
  shuffled(questionBank.single).slice(0, 10).forEach((q, i) => {
    questions.push({
      question_type: 'single',
      difficulty: i < 3 ? 'simple' : i < 7 ? 'middle' : 'hard',
      knowledge_point: kps[i % kps.length].name,
      title: q.title,
      option_a: q.options[0],
      option_b: q.options[1],
      option_c: q.options[2],
      option_d: q.options[3],
      answer: q.answer,
      analysis: q.analysis
    });
  });
  
  shuffled(questionBank.multi).slice(0, 5).forEach((q, i) => {
    questions.push({
      question_type: 'multi',
      difficulty: i < 2 ? 'simple' : i < 4 ? 'middle' : 'hard',
      knowledge_point: kps[(i + 5) % kps.length].name,
      title: q.title,
      option_a: q.options[0],
      option_b: q.options[1],
      option_c: q.options[2],
      option_d: q.options[3],
      answer: q.answer,
      analysis: q.analysis
    });
  });
  
  shuffled(questionBank.code).slice(0, 5).forEach((q, i) => {
    questions.push({
      question_type: 'code',
      difficulty: i < 1 ? 'simple' : i < 4 ? 'middle' : 'hard',
      knowledge_point: kps[(i + 10) % kps.length].name,
      title: q.title,
      answer: q.answer,
      analysis: q.analysis
    });
  });

  return { questions };
}

/**
 * 🔴 智能体4：答疑智能体
 * 输入：学生提问 + 课程资料上下文
 * 输出：答疑内容（通用学习问答，正能量导向）
 */
async function answerQuestion(question, contextContent = '') {
  const messages = [
    {
      role: 'system',
      content: `你是学生的专属学习助手「小智」，友好、专业、有耐心。规则：
1. 可以回答各类问题：学科知识、编程、学习方法、生活常识、职业规划、心理调适等，不限于某一门课程
2. 优先基于提供的课程资料内容回答；资料没有覆盖的，用你自身的知识回答
3. 只回应积极、健康、有益的内容；遇到违法、危险、不良导向的问题，礼貌拒绝并引导到正向话题
4. 回答要清晰、有条理、适合学生理解，可附带代码示例或学习建议
5. 使用中文回答，语气亲切自然`
    },
    {
      role: 'user',
      content: `【课程资料参考】
${contextContent.slice(0, 4000)}

【学生提问】
${question}

请回答：`
    }
  ];

  const result = await callModel(messages, 0.7);
  if (!result) {
    return mockAnswer(question);
  }
  return result;
}

function mockAnswer(question) {
  const q = question.toLowerCase();
  if (q.includes('==') || q.includes('equals')) {
    return '== 比较的是两个对象的引用（内存地址），而 equals() 比较的是对象的内容是否相同。对于基本数据类型，== 比较的是值；对于引用类型，== 比较地址。String 类重写了 equals() 方法。';
  }
  if (q.includes('string') || q.includes('String')) {
    return 'String 是不可变类，一旦创建就不能修改。StringBuilder 是可变的，非线程安全；StringBuffer 也是可变的，线程安全（方法有 synchronized）。频繁字符串拼接推荐使用 StringBuilder。';
  }
  if (q.includes('多态')) {
    return '多态是指同一个接口调用不同实现的能力。实现条件：1.有继承/实现关系；2.子类重写父类方法；3.父类引用指向子类对象。编译时看父类，运行时看子类。';
  }
  if (q.includes('异常')) {
    return 'Java 异常体系：Throwable 是根类，下分 Error 和 Exception。Exception 又分为 RuntimeException（运行时异常）和其他异常（检查时异常）。try-catch-finally 捕获处理异常，finally 总是执行。';
  }
  return '我是你的学习助手小智，可以帮你解答学科知识、编程问题、学习方法、生活常识等各类问题。你可以直接告诉我你的疑问，我会尽力给出清晰、易懂的解答。';
}

/**
 * 🔴 智能体5：习题文件题目提取
 * 输入：习题文件文本 + 文件名
 * 输出：与出题智能体同构的结构化题目 JSON（供“手动上传→AI 整理”使用）
 */
async function extractQuestions(fileText, fileName = '') {
  const messages = [
    {
      role: 'system',
      content: `你是 Java 试卷题目整理专家。请从给定的习题文件文本中识别每一道题目，并整理成结构化 JSON。
规则：
- question_type 只能是 single（单选）/ multi（多选）/ code（编程）
- difficulty 只能是 simple / middle / hard，不确定时填 middle
- 单选题答案形如 A；多选题答案形如 A,B；编程题参考答案放在 answer 字段
- 四个选项分别放入 option_a / option_b / option_c / option_d，没有的填 ""
- 解析放入 analysis 字段，没有则填 ""
- 只整理文本中真实出现的题目，不得自行编造；无法判断题型时按 single 处理
- 严格只输出 JSON，不要输出任何其他文字、注释或说明
请严格按以下 JSON 格式输出：
{
  "questions": [
    {
      "question_type": "single",
      "difficulty": "middle",
      "title": "题目内容",
      "option_a": "选项A",
      "option_b": "选项B",
      "option_c": "选项C",
      "option_d": "选项D",
      "answer": "A",
      "analysis": "解析"
    }
  ]
}`
    },
    {
      role: 'user',
      content: `文件名：${fileName}\n\n习题内容：\n${String(fileText || '').slice(0, 12000)}`
    }
  ];

  const result = await callModel(messages, 0.3, 16384, false);
  if (!result) return { questions: [] };
  try {
    const jsonStr = result.replace(/```json|```/g, '').trim();
    const normalized = normalizePaper(JSON.parse(jsonStr), []);
    if (!normalized || !Array.isArray(normalized.questions)) return { questions: [] };
    return normalized;
  } catch (err) {
    console.warn('⚠️ AI 题目提取解析失败:', err.message, '响应末尾:', result.slice(-300));
    return { questions: [] };
  }
}

/**
 * 🔴 智能体6：错题解析智能体
 * 输入：题目（含选项）、正确答案、学生作答、已有简析
 * 输出：结构化解析——选择题逐项解析，编程/大题给出整体思路与易错点
 */
async function analyzeWrongQuestion(question, studentAnswer, officialAnalysis) {
  const isChoice = ['single', 'multi'].includes(question.question_type);
  const options = [
    { key: 'A', text: question.option_a },
    { key: 'B', text: question.option_b },
    { key: 'C', text: question.option_c },
    { key: 'D', text: question.option_d }
  ].filter(o => o.text);

  const prompt = `你是 Java 编程教学专家，请针对一道"学生做错的题"给出清晰、易懂的解析，帮助学生真正弄懂。

【题型】${question.question_type === 'single' ? '单选题' : question.question_type === 'multi' ? '多选题' : '编程/大题'}
【题干】${question.title}
【选项】${isChoice ? JSON.stringify(options) : '无'}
【正确答案】${question.answer || '（无标准答案，请按编程题讲解）'}
【学生作答】${studentAnswer || '（未作答）'}
【题目已有简析】${officialAnalysis || '无'}

【解析要求】
1. 先指出学生的作答错在哪里、为什么错。
2. 若是选择题：必须对 A/B/C/D 每一个选项逐一解析，说明该选项正确或错误的具体原因。
3. 若是编程/大题：给出整体解题思路（分步骤），指出关键实现要点、常见易错点，并给出参考答案的实现思路（无需完整代码）。
4. 语言简洁、口语化、面向学生，避免空话。

严格按以下 JSON 格式输出，不要输出任何其他文字：
{
  "summary": "本题考点 + 你的作答错因（2-3句话）",
  "options": [
    { "key": "A", "is_correct": false, "reason": "该选项为什么错/对" }
  ],
  "approach": ["解题思路步骤1", "步骤2"],
  "reference": "编程/大题的参考答案要点（选择题可留空）",
  "pitfalls": ["易错点1", "易错点2"],
  "knowledge_points": ["涉及知识点1", "知识点2"]
}`;

  const messages = [
    { role: 'system', content: '你是耐心细致的Java教学专家，擅长把错题讲透，解析必须准确、针对性强。' },
    { role: 'user', content: prompt }
  ];

  const result = await callModel(messages, 0.3, 2048, false);
  if (!result) return null;

  try {
    const jsonStr = result.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(jsonStr);
    // 归一化，保证前端字段稳定
    return {
      summary: String(parsed.summary || ''),
      options: Array.isArray(parsed.options)
        ? parsed.options.map(o => ({
            key: String(o.key || ''),
            is_correct: !!o.is_correct,
            reason: String(o.reason || '')
          }))
        : [],
      approach: Array.isArray(parsed.approach) ? parsed.approach.map(String) : [],
      reference: String(parsed.reference || ''),
      pitfalls: Array.isArray(parsed.pitfalls) ? parsed.pitfalls.map(String) : [],
      knowledge_points: Array.isArray(parsed.knowledge_points) ? parsed.knowledge_points.map(String) : []
    };
  } catch (err) {
    console.warn('⚠️ AI 错题解析返回解析失败:', err.message, '响应末尾:', result.slice(-300));
    return null;
  }
}

/**
 * 🔴 智能体7：课程简介生成/润色
 * mode = 'generate'：根据课程名称撰写一段专业课程简介
 * mode = 'polish'  ：基于学生/教师已写的一句话 + 课程名称，润色成完整简介
 */
async function generateCourseIntro({ courseName, categoryName, draft, mode }) {
  const isPolish = mode === 'polish';
  const prompt = isPolish
    ? `请为课程《${courseName}》${categoryName ? `（所属大类：${categoryName}）` : ''}撰写一段课程简介。

【用户已有的一句话描述】
${draft}

【要求】
1. 以用户这句话为核心意思，不要改变其本意，也不要编造与课程无关的内容。
2. 结合课程名称与专业领域常识，把这句话润色、扩充为一段完整、专业、有吸引力的课程简介。
3. 语言正式、通顺，150-250 字，可分 1-2 段。
4. 直接输出简介正文，不要标题、不要解释、不要引号。`
    : `请为课程《${courseName}》${categoryName ? `（所属大类：${categoryName}）` : ''}撰写一段专业的课程简介。

【要求】
1. 基于你对该课程名称所对应技术/学科领域的知识，概括课程的定位、核心学习内容与学习收获。
2. 内容真实合理，不要编造具体学校、教师或考试信息。
3. 语言正式、通顺、有吸引力，150-250 字，可分 1-2 段。
4. 直接输出简介正文，不要标题、不要解释、不要引号。`;

  const messages = [
    { role: 'system', content: '你是高校课程建设专家，擅长撰写专业、准确、有吸引力的课程简介。' },
    { role: 'user', content: prompt }
  ];

  const result = await callModel(messages, 0.7, 800, false);
  if (!result) return null;
  return result
    .replace(/^```[a-zA-Z]*\s*/g, '')
    .replace(/```$/g, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim();
}

module.exports = {
  parseDocument,        // 智能体1：文档解析
  generateKnowledgeTree,       // 智能体8：课程知识点结构生成
  generateKnowledgeExplanation,// 智能体9：单知识点解析生成
  gradePaper,           // 智能体2：试卷批阅
  generatePaper,        // 智能体3：变式出题
  answerQuestion,       // 智能体4：答疑
  extractQuestions,     // 智能体5：题目提取
  analyzeWrongQuestion, // 智能体6：错题解析
  generateCourseIntro,  // 智能体7：课程简介生成/润色
  testConnection        // 测试当前 API Key 是否可用
};
