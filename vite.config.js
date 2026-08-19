import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        admin: resolve(__dirname, 'admin.html'),
        waiter: resolve(__dirname, 'waiter.html'),
        kitchen: resolve(__dirname, 'kitchen.html'),
        digitalMenu: resolve(__dirname, 'digital-menu.html'),
      }
    }
  }
});
