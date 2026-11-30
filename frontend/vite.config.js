import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const frontend = fileURLToPath(new URL('.', import.meta.url));
const web = fileURLToPath(new URL('..', import.meta.url));

const apiTarget = `http://127.0.0.1:${process.env.API_PORT ?? 8787}`;
// Những đường dẫn do máy chủ trả lời: API, trang chia sẻ, trang sản phẩm cho công cụ tìm kiếm, ảnh tải lên, sơ đồ trang.
const SERVER_PATHS = ['/api', '/share', '/san-pham', '/uploads', '/sitemap.xml', '/robots.txt'];

// Hai trang: cửa hàng (index.html) và trang giải thích cách hoạt động (cach-hoat-dong.html).
// base './' để thư mục dist mở được từ bất kỳ đường dẫn nào (GitHub Pages, máy chiếu, USB).
export default defineConfig({
  root: frontend,
  base: './',
  // Khi chạy dev, các đường dẫn của máy chủ được chuyển sang cổng 8787 (npm run api); không có máy chủ thì cửa hàng vẫn chạy ở chế độ trình duyệt.
  // fs.allow: giao diện đọc mã dùng chung ở ../shared và tài liệu ở ../docs.
  // host 127.0.0.1: chỉ máy này mở được, và mở được bằng cả localhost lẫn 127.0.0.1 trên mọi máy. Để mặc định thì có máy Vite chỉ nghe
  // địa chỉ IPv6 ::1, gõ 127.0.0.1 hay chạy trong WSL trên Windows sẽ không vào được.
  server: { host: '127.0.0.1', port: 5173, fs: { allow: [web] }, proxy: Object.fromEntries(SERVER_PATHS.map((p) => [p, apiTarget])) },
  build: {
    outDir: fileURLToPath(new URL('../dist', import.meta.url)),
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: { shop: fileURLToPath(new URL('index.html', import.meta.url)), explainer: fileURLToPath(new URL('cach-hoat-dong.html', import.meta.url)) },
    },
  },
});
