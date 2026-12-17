import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Excalidraw falls back to esm.sh for its fonts – keep everything local (app works offline, CSP blocks CDNs)
const localExcalidrawFonts = () => ({
  name: "local-excalidraw-fonts",
  enforce: "pre",
  transform(code, id) {
    if (!id.includes("@excalidraw") || !code.includes("https://esm.sh/")) return null;
    return code.replace(/`https:\/\/esm\.sh\/\$\{M\.PKG_NAME\?`\$\{M\.PKG_NAME\}@\$\{M\.PKG_VERSION\}`:"@excalidraw\/excalidraw"\}\/dist\/prod\/`/,
      '(typeof window!=="undefined"&&typeof window.EXCALIDRAW_ASSET_PATH==="string"?window.EXCALIDRAW_ASSET_PATH:"./")');
  },
});

export default defineConfig({
  base: "./",
  plugins: [localExcalidrawFonts(), react()],
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 4000, target: "chrome120" },
  define: { "process.env.IS_PREACT": JSON.stringify("false") },
});
