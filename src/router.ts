import { createRouter, createWebHistory } from 'vue-router'

import SchedulePage from './pages/SchedulePage.vue'
import ScheduleLayout from './pages/ScheduleLayout.vue'
import ComponentsPage from './pages/ComponentsPage.vue'
import LoginPage from './pages/LoginPage.vue'
import BookingEditPage from './pages/BookingEditPage.vue'
import BookingsAccess from './pages/BookingsAccess.vue'
import MyBookingsPage from './pages/MyBookingsPage.vue'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      component: ScheduleLayout,
      children: [
        { path: '', name: 'schedule', component: SchedulePage },
        {
          path: 'organizer/review',
          name: 'booking-review',
          meta: { organizerOnly: true },
          component: () => import('./pages/BookingReviewPage.vue'),
        },
        {
          path: 'organizer/events',
          name: 'event-management',
          meta: { organizerOnly: true },
          component: () => import('./pages/EventManagementPage.vue'),
        },
      ],
    },
    { path: '/login', name: 'login', component: LoginPage },
    {
      path: '/bookings',
      component: BookingsAccess,
      children: [
        { path: '', name: 'my-bookings', component: MyBookingsPage },
        { path: 'new', name: 'booking-new', component: () => import('./pages/BookingNewPage.vue') },
        {
          path: 'change/:eventId',
          name: 'event-change-request',
          component: () => import('./pages/EventChangeRequestPage.vue'),
          props: true,
        },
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
