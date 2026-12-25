import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "avelia-bloom",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-25",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      NEXT_PUBLIC_SITE_URL: bindings.text("https://avelia-bloom.aveliabloom-official.workers.dev"),
      NEXT_PUBLIC_SUPABASE_URL: bindings.text("https://etbdmiauzlmxywfgfukd.supabase.co"),
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: bindings.text("sb_publishable_bIEmcra9BtPNvk-8ztXypA_X-07ySAl"),
      CLOUDFLARE_SUPPORT_AI_URL: bindings.text("https://avelia-support-ai.aveliabloom-official.workers.dev/v1/answer"),
      SUPPORT_AI_ENABLED: bindings.text("false"),
    },
  }),
});
