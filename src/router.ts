import { createRouter, createWebHistory } from 'vue-router'

import SchedulePage from './pages/SchedulePage.vue'
import ComponentsPage from './pages/ComponentsPage.vue'
import LoginPage from './pages/LoginPage.vue'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'schedule', component: SchedulePage },
    { path: '/login', name: 'login', component: LoginPage },
    { path: '/components', name: 'components', component: ComponentsPage },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior (to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 24 }
    return { top: 0 }
  },
})
