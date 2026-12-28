import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    strictPort: true,
    cors: false,
    proxy: {
      "/users/": "http://127.0.0.1:8000",
      "/listings/": "http://127.0.0.1:8000",
    },
  },
});
