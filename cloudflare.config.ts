import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'tup-sure',
    compatibilityDate: '2026-12-08',
    entrypoint: './worker/index.ts',
    domains: ['tuptakip.app', 'www.tuptakip.app', 'app.tuptakip.app'],
    observability: {
      enabled: true,
      traces: {
        enabled: true
      }
    },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: true
    },
    env: {
      ASSETS: bindings.assets(),
      WEB_ALLOWED_IPS: bindings.text('159.146.69.219'),
      DB: bindings.d1({
        id: 'ebee4ecd-6dc0-4a1b-9daf-da497959435e',
        name: 'tup-takip-db'
      })
    }
  }
});
