import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { quasar, transformAssetUrls } from '@quasar/vite-plugin'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

import iosSplashScreens from './plugins/ios-splash-screens.js'

const background = '#306ca1'

// The app shows two numbers of its version, like 1.0, the third one is kept at zero only
// because npm needs it in package.json
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)))
const appVersion = version.split('.').slice(0, 2).join('.')

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue({
      template: { transformAssetUrls }
    }),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'inline',
      // robots.txt is matched by no glob pattern, the rest of the files are cached by the
      // patterns below
      includeAssets: ['robots.txt'],
      workbox: {
        // The plugin enables these for autoUpdate only with its own registration
        // script, not with the inline one, so new versions would wait for all tabs to close
        skipWaiting: true,
        clientsClaim: true,
        // Flags (public/flags) included: the service worker is installed only once all of
        // them are loaded, so the courses work offline right after the first visit
        globPatterns: ['**/*.{js,css,html,png,svg,ttf,woff,woff2}'],
        // iOS reads launch screens when the app is added to the home screen, no need to cache them
        globIgnores: ['splash/**'],
        // Files with hashed names are cached by their names alone, a changed file gets a new one
        dontCacheBustURLsMatching: /-[\w-]{8}\.\w+$/
      },
      manifest: {
        name: 'Spark',
        short_name: 'Spark',
        description:
          'Geography trainer: learn the capitals and flags of every country and territory, offline too',
        theme_color: background,
        background_color: background,
        orientation: 'portrait-primary',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any'
          },
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      }
    }),
    iosSplashScreens({ color: background }),
    // @quasar/plugin-vite options list:
    // https://github.com/quasarframework/quasar/blob/dev/vite-plugin/index.d.ts
    quasar({
      sassVariables: fileURLToPath(new URL('./src/quasar-variables.sass', import.meta.url))
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  define: {
    'import.meta.env.APP_VERSION': JSON.stringify(appVersion)
  }
})
