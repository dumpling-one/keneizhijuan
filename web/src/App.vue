<template>
  <router-view />
</template>

<script setup>
// 根组件，仅作为路由出口
</script>

<style>
/* 全局基础样式 */
html, body, #app {
  height: 100%;
  margin: 0;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  background: #f5f7fa;
  color: #303133;
}

* {
  box-sizing: border-box;
}

/* Element Plus 主题色覆盖（与教师端深蓝侧边栏统一） */
:root {
  --el-color-primary: #1d5ba0;
  --el-color-primary-light-3: #4a82bd;
  --el-color-primary-light-5: #7ba7d1;
  --el-color-primary-light-7: #a9c4de;
  --el-color-primary-light-8: #c0d3e6;
  --el-color-primary-light-9: #e9f1f9;
  --el-color-primary-dark-2: #174a86;
}

/* 滚动条美化 */
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
::-webkit-scrollbar-thumb {
  background: #c0c4cc;
  border-radius: 3px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
</style>
