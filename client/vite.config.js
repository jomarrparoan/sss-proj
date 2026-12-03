import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Sends every /api request to your Node server on port 3002
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { "/api": "http://localhost:3002" } },
});
