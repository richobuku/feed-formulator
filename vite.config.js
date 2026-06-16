import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        runtimeCaching: [
          {
            urlPattern: /\/api\/(ingredients|requirements)$/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "hnf-api-data",
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 7 },
            },
          },
          {
            urlPattern: /\/api\/formulate$/,
            handler: "NetworkFirst",
            options: { cacheName: "hnf-formulate", networkTimeoutSeconds: 10 },
          },
        ],
      },
      includeAssets: ["favicon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Harvest Nutritious Feeds",
        short_name: "HNF",
        description: "Least-cost poultry feed formulation for farmers in Uganda",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#f5f6f3",
        theme_color: "#15803d",
        orientation: "any",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
          { src: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
        ],
        categories: ["utilities", "food"],
        shortcuts: [
          { name: "Formulate Feed", url: "/formulate" },
          { name: "Ingredients", url: "/ingredients" },
          { name: "Feed QC", url: "/verify" },
        ],
      },
    }),
  ],
});
