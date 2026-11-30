// npm run dev — chạy máy chủ API (cổng 8787) rồi giao diện Vite (cổng 5173), gom log vào một cửa sổ; Ctrl+C tắt cả hai.
// Vite chỉ khởi động sau khi máy chủ đã trả lời, nên giao diện luôn thấy máy chủ ngay từ lần mở đầu (trợ lý, tài khoản, ưu đãi).
// Nếu máy chủ đã chạy sẵn ở cổng đó (từ lần trước chưa tắt) thì dùng lại, không mở thêm.
import { spawn } from 'node:child_process';
import { join } from 'node:path';

import { WEB } from './paths.mjs';

// Cổng riêng cho API (API_PORT, mặc định 8787). Không dùng biến PORT chung vì nhiều công cụ đặt PORT cho trang web và sẽ làm API chiếm cổng của Vite.
const API_PORT = Number(process.env.API_PORT ?? 8787);
/** null: chưa có máy chủ ở cổng này; ngược lại là câu trả lời của /api/health. */
const probe = async () => {
  try {
    const res = await fetch(`http://127.0.0.1:${API_PORT}/api/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
};

const children = [];
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill('SIGTERM');
  setTimeout(() => process.exit(0), 300);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

function run(name, command, args, { onLine, env = {} } = {}) {
  const child = spawn(command, args, { cwd: WEB, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, API_PORT: String(API_PORT), ...env } });
  const tag = `[${name}] `;
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (chunk) => {
      const text = String(chunk);
      process.stdout.write(text.replace(/^(?=.)/gm, tag));
      onLine?.(text);
    });
  }
  child.on('exit', (code) => {
    console.log(`${tag}đã dừng (mã ${code ?? 'tín hiệu'})`);
    stop();
  });
  children.push(child);
  return child;
}

const running = await probe();
if (running && !running.accounts) {
  // Máy chủ của lần chạy cũ (chưa có tài khoản khách) vẫn đang giữ cổng: dùng lại sẽ làm tính năng mới không hiện
  console.error(
    `Cổng ${API_PORT} đang bị một máy chủ phiên bản cũ giữ (từ lần chạy trước). Hãy tắt nó (Ctrl + C ở cửa sổ đã chạy, hoặc: trên macOS/Linux: lsof -ti :${API_PORT} | xargs kill) rồi chạy lại npm run dev.`,
  );
  process.exit(1);
} else if (running) {
  console.log(`Máy chủ API đã chạy sẵn ở cổng ${API_PORT}, dùng lại.`);
} else {
  await new Promise((resolve) => {
    run('api', process.execPath, ['--disable-warning=ExperimentalWarning', 'backend/server.js'], {
      env: { PORT: String(API_PORT), LOG_REQUESTS: '1' }, // in từng yêu cầu tới máy chủ để thấy giao diện đang gọi backend
      onLine: (t) => t.includes('http://localhost') && resolve(),
    });
    setTimeout(resolve, 8000); // phòng khi dòng khởi động đổi: vẫn tiếp tục sau 8 giây
  });
}
if (!stopping) {
  // Gọi thẳng Vite bằng chính Node đang chạy, không qua npx: trên Windows npx là tệp .cmd, Node không cho gọi trực tiếp nên giao diện sẽ không lên.
  run('web', process.execPath, [join(WEB, 'node_modules', 'vite', 'bin', 'vite.js'), '--config', 'frontend/vite.config.js']);
  console.log('\nMở http://localhost:5173 (cửa hàng). Trang quản trị: http://localhost:5173/#/quan-tri\n');
}
