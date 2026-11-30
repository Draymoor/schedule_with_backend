import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useEventListener, useOnline } from '@vueuse/core'

export const useConnectionStore = defineStore('connection', () => {
  const online = useOnline()
  const unreachable = ref(false)
  const offline = computed(() => !online.value || unreachable.value)

  function markOffline () {
    unreachable.value = true
  }

  function retry () {
    unreachable.value = false
  }

  useEventListener('online', retry)

  return {
    online,
    unreachable,
    offline,
    markOffline,
    retry,
  }
})
