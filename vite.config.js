import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import aiAssistantHandler from './api/ai-assistant.js'
import sendWelcomeEmailHandler from './api/send-welcome-email.js'

function vercelApiDevPlugin() {
  return {
    name: 'zentro-vercel-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const urlPath = (req.url || '').split('?')[0]
        const handlers = {
          '/api/ai-assistant': aiAssistantHandler,
          '/api/send-welcome-email': sendWelcomeEmailHandler,
        }
        const fn = handlers[urlPath]
        if (!fn) return next()

        // Reload latest .env values on every dev request so adding GEMINI_API_KEY works immediately
        const env = loadEnv('development', process.cwd(), '')
        Object.assign(process.env, env)

        let rawBody = ''
        req.on('data', (chunk) => {
          rawBody += chunk
        })
        req.on('end', async () => {
          try {
            req.body = rawBody ? JSON.parse(rawBody) : {}
          } catch {
            req.body = {}
          }

          const resAdapter = {
            statusCode: 200,
            status(code) {
              this.statusCode = code
              return this
            },
            json(payload) {
              res.statusCode = this.statusCode
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify(payload))
              return this
            },
          }

          try {
            await fn(req, resAdapter)
          } catch (err) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ message: err?.message || 'Internal dev server error' }))
          }
        })
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  Object.assign(process.env, env)

  return {
    plugins: [
      vercelApiDevPlugin(),
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.js',
        devOptions: {
          enabled: false,
          type: 'module',
        },
        injectManifest: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024
        },
        manifest: {
          short_name: 'Zentro Cleaner',
          name: 'Zentro Cleaner — Gestión de Tintorería',
          icons: [
            {
              src: '/vite.svg',
              type: 'image/svg+xml',
              sizes: '512x512'
            }
          ],
          start_url: '/',
          display: 'standalone',
          theme_color: '#0096c7',
          background_color: '#ffffff'
        }
      })
    ]
  }
})
