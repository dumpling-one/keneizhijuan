<template>
  <header class="page-header">
    <div class="ph-main">
      <span v-if="eyebrow" class="ph-eyebrow">{{ eyebrow }}</span>
      <div class="ph-title-row">
        <h2 class="ph-title">{{ title }}</h2>
        <span v-if="badge" class="ph-badge">{{ badge }}</span>
      </div>
      <p v-if="desc" class="ph-desc">{{ desc }}</p>
    </div>

    <div v-if="hasStats || $slots.actions" class="ph-side">
      <div v-if="hasStats" class="ph-stats">
        <div v-for="item in stats" :key="item.label" class="ph-stat">
          <span class="ph-stat-num">{{ item.value }}</span>
          <span class="ph-stat-label">{{ item.label }}</span>
        </div>
      </div>
      <div v-if="$slots.actions" class="ph-actions">
        <slot name="actions" />
      </div>
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  desc: { type: String, default: '' },
  eyebrow: { type: String, default: '' },
  badge: { type: String, default: '' },
  stats: { type: Array, default: () => [] }
})

const hasStats = computed(() => Array.isArray(props.stats) && props.stats.length > 0)
</script>
