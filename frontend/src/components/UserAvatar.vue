<script setup>
// 用户头像组件：有自定义头像显示图片，否则用首字符圆形兜底
import { computed } from 'vue'

const props = defineProps({ user: Object, size: { type: Number, default: 40 } })

const initial = computed(() => {
  const name = props.user?.username || ''
  return name ? name[0].toUpperCase() : '简'
})
</script>

<template>
  <div class="avatar" :style="{ width: size + 'px', height: size + 'px', fontSize: Math.round(size / 2.4) + 'px' }">
    <img v-if="user?.avatar" :src="user.avatar" alt="avatar" />
    <template v-else>{{ initial }}</template>
  </div>
</template>
