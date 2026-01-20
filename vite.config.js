import { defineConfig } from "vite";
import { resolve } from "path";

export default defineConfig({
  base: "/fed/2025/t4/",
  server: {
    port: 3000,
    open: true,
  },
  build: {
    rollupOptions: {
      input: {
        index: resolve(__dirname, "index.html"),
        game: resolve(__dirname, "game.html"),
        mainMenu: resolve(__dirname, "mainMenu.html"),
      },
    },
  },
});
