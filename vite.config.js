import { defineConfig } from "vite";

export default defineConfig({
  root: "static/issue-panel",
  build: {
    outDir: "build",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
