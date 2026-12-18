import { defineConfig } from "vite";

// Forge Custom UI runs in a sandboxed iframe, where module scripts and
// crossorigin assets fail CORS. Emit a classic deferred script instead.
const forgeClassicScript = {
  name: "forge-classic-script",
  enforce: "post",
  transformIndexHtml(html) {
    const out = html
      .replace(/<script type="module" crossorigin /g, "<script defer ")
      .replace(/<link rel="stylesheet" crossorigin /g, '<link rel="stylesheet" ');
    if (/\scrossorigin|type="module"/.test(out)) {
      throw new Error("forge-classic-script: unexpected module/crossorigin tag left in index.html");
    }
    return out;
  },
};

export default defineConfig({
  root: "static/issue-panel",
  base: "./",
  plugins: [forgeClassicScript],
  build: {
    outDir: "build",
    emptyOutDir: true,
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: {
      output: { format: "iife", inlineDynamicImports: true },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
