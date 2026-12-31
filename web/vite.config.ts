import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [react()],
  /* The 3D library is one large file. The page shows its name while it loads. */
  build: {
    chunkSizeWarningLimit: 1400,
    rollupOptions: { input: { front: "index.html", tool: "try.html" } },
  },
});
