import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
const django = {
  target: process.env.HIRELINE_API_TARGET || "http://127.0.0.1:8043",
  changeOrigin: false,
};
export default defineConfig({
  server: {
    proxy: {
      "/api": django,
      "/admin": django,
      "/static/admin/": django,
    },
  },
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { environment: "jsdom", include: ["src/**/*.test.{ts,tsx}"] },
});
