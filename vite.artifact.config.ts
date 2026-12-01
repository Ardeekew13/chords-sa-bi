// Builds Chordbook as ONE self-contained HTML file for a Claude artifact.
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  root: "artifact",
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  define: { "process.env.NEXT_PUBLIC_TARGET": JSON.stringify("artifact"), "process.env.NODE_ENV": JSON.stringify("production") },
  build: { outDir: "../dist-artifact", emptyOutDir: true },
});
