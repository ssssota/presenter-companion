import { defineConfig } from "vite";
import { voidPlugin } from "void";

export default defineConfig({
  plugins: [voidPlugin()],
  optimizeDeps: {
    include: [
      "preact",
      "preact/hooks",
      "preact/jsx-runtime",
      "@preact/signals",
      "preact-iso",
      "markdown-it",
      "qrcode",
      "pdfjs-dist",
      "void/ws",
      "valibot",
    ],
  },
});
