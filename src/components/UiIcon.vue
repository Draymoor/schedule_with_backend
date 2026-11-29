<script setup lang="ts">
import { icons } from './icons.ts'

import type { IconName } from './icons.ts'

withDefaults(defineProps<{ name: IconName; size?: number }>(), { size: 16 })
</script>

<template>
  <component
    :is="icons[name]"
    :size="size"
    :stroke-width="2"
    absolute-stroke-width
    class="ui-icon"
  />
</template>

<style scoped>
.ui-icon {
  display: inline-block;
  flex-shrink: 0;
  vertical-align: middle;
}
</style>
