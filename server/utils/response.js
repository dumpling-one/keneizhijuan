/**
 * 统一响应工具
 */
const success = (res, data = null, msg = '操作成功') => {
  res.json({ code: 200, msg, data });
};

const fail = (res, msg = '操作失败', code = 500, data = null) => {
  res.json({ code, msg, data });
};

module.exports = { success, fail };
