import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: "web",
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 3921,
    strictPort: true,
    proxy: {
      "/api": "http://127.0.0.1:3920",
      "/v1": "http://127.0.0.1:3920",
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
