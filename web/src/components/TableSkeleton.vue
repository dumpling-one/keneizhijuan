<template>
  <div class="table-skeleton">
    <div class="ts-row ts-head">
      <span v-for="c in columns" :key="'h' + c"></span>
    </div>
    <div v-for="r in rows" :key="r" class="ts-row">
      <span v-for="c in columns" :key="c"></span>
    </div>
  </div>
</template>

<script setup>
defineProps({
  rows: { type: Number, default: 6 },
  columns: { type: Number, default: 5 }
})
</script>
