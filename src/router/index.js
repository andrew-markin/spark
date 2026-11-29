import { createRouter, createWebHashHistory } from 'vue-router'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomePage.vue') },
    { path: '/settings', name: 'settings', component: () => import('@/views/SettingsPage.vue') },
    { path: '/about', name: 'about', component: () => import('@/views/AboutPage.vue') },
    {
      path: '/country-capital',
      name: 'country-capital',
      component: () => import('@/views/courses/CountryCapital.vue')
    },
    {
      path: '/capital-country',
      name: 'capital-country',
      component: () => import('@/views/courses/CapitalCountry.vue')
    },
    {
      path: '/flag-country',
      name: 'flag-country',
      component: () => import('@/views/courses/FlagCountry.vue')
    },
    {
      path: '/country-flag',
      name: 'country-flag',
      component: () => import('@/views/courses/CountryFlag.vue')
    },
    { path: '/:pathMatch(.*)*', redirect: { name: 'home' } }
  ]
})

// A new version deployed while the app was away or open takes the files of the old one away
// (the service worker skips waiting and claims the page, see vite.config.js), so a page of the
// old one that is not loaded yet can't be fetched and the tap on it does nothing. Reloaded, the
// app starts from the new version, which has the page, so it reloads once and opens it. Vite
// reports a failed preload of a chunk before the router sees the error.
let preloadFailed = false
window.addEventListener('vite:preloadError', () => (preloadFailed = true))
router.onError((error, to) => {
  if (!preloadFailed) return
  preloadFailed = false
  try {
    sessionStorage.setItem('spark:route', to.fullPath)
  } catch {
    // No storage, the current page it is
  }
  window.location.reload()
})

// The page saved above before the reload, opened once the new version is running
router.isReady().then(() => {
  let route
  try {
    route = sessionStorage.getItem('spark:route')
    sessionStorage.removeItem('spark:route')
  } catch {
    // No storage, nothing to restore
  }
  if (route && route !== router.currentRoute.value.fullPath) router.replace(route)
})

export default router
