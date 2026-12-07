import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
if (process.env.VERCEL === "1") {
  const origin = process.env.BACKEND_ORIGIN || "";
  let backend: URL;
  try {
    backend = new URL(origin);
  } catch {
    throw Error(
      "Set BACKEND_ORIGIN to the backend HTTPS origin before building.",
    );
  }
  if (
    backend.protocol !== "https:" ||
    backend.origin !== origin ||
    ["localhost", "127.0.0.1", "[::1]"].includes(backend.hostname)
  ) {
    throw Error(
      "BACKEND_ORIGIN must be an HTTPS origin without a path, credentials, or trailing slash.",
    );
  }
}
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
