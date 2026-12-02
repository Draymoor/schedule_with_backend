import { createRouter, createWebHistory } from 'vue-router'

import SchedulePage from './pages/SchedulePage.vue'
import ComponentsPage from './pages/ComponentsPage.vue'
import LoginPage from './pages/LoginPage.vue'
import BookingEditPage from './pages/BookingEditPage.vue'
import BookingsAccess from './pages/BookingsAccess.vue'
import MyBookingsPage from './pages/MyBookingsPage.vue'
import BookingNewPage from './pages/BookingNewPage.vue'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'schedule', component: SchedulePage },
    { path: '/login', name: 'login', component: LoginPage },
    {
      path: '/bookings',
      component: BookingsAccess,
      children: [
        { path: '', name: 'my-bookings', component: MyBookingsPage },
        { path: 'new', name: 'booking-new', component: BookingNewPage },
      ],
    },
    { path: '/bookings/:id/edit', name: 'booking-edit', component: BookingEditPage, props: true },
    { path: '/components', name: 'components', component: ComponentsPage },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior (to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 24 }
    return { top: 0 }
  },
})
