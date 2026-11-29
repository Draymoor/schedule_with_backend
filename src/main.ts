import { createApp } from 'vue'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { router } from './router.ts'

import App from './App.vue'
import './styles/index.css'

createApp(App).use(VueQueryPlugin).use(router).mount('#app')
