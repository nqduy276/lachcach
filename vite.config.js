import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const page = (file) => fileURLToPath(new URL(file, import.meta.url));

const apiTarget = `http://localhost:${process.env.API_PORT ?? 8787}`;

// Hai trang: cửa hàng (index.html) và trang giải thích cách hoạt động (cach-hoat-dong.html).
// base './' để thư mục dist mở được từ bất kỳ đường dẫn nào (GitHub Pages, máy chiếu, USB).
export default defineConfig({
  base: './',
  // Khi chạy dev, /api và /share được chuyển sang máy chủ (npm run api, cổng 8787); không có máy chủ thì cửa hàng vẫn chạy ở chế độ trình duyệt.
  server: { port: 5173, proxy: { '/api': apiTarget, '/share': apiTarget } },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: { shop: page('index.html'), explainer: page('cach-hoat-dong.html') },
    },
  },
});
