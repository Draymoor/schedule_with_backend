<script setup lang="ts">
import { RouterView } from 'vue-router'
import { useRegisterSW } from 'virtual:pwa-register/vue'

import UiBanner from './components/UiBanner.vue'

const { needRefresh, updateServiceWorker } = useRegisterSW()
</script>

<template>
  <RouterView />
  <UiBanner
    v-if="needRefresh"
    class="pwa-update"
    state="stale"
    text="Доступна новая версия приложения"
    action-label="Обновить"
    @action="updateServiceWorker()"
  />
</template>

<style scoped>
.pwa-update {
  position: fixed;
  inset-inline: var(--space-16-spacing);
  bottom: var(--space-16-spacing);
  z-index: 50;
  width: auto;
  max-width: 560px;
  margin-inline: auto;
}
</style>
