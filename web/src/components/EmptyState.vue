<template>
  <div class="empty-state">
    <div class="empty-illus">
      <el-icon><component :is="icon" /></el-icon>
    </div>
    <h4>{{ title }}</h4>
    <p v-if="desc">{{ desc }}</p>
    <el-button v-if="actionText" type="primary" @click="$emit('action')">
      {{ actionText }}
    </el-button>
    <slot />
  </div>
</template>

<script setup>
defineProps({
  icon: { type: [String, Object], default: 'Box' },
  title: { type: String, default: '暂无数据' },
  desc: { type: String, default: '' },
  actionText: { type: String, default: '' }
})

defineEmits(['action'])
</script>
