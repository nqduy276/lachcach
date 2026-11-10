// Bộ định tuyến tối giản: khớp phương thức và đường dẫn có tham số (`/api/orders/:id`), kèm tùy chọn từng tuyến
// (`bucket`/`max` để giới hạn tần suất, `admin` để yêu cầu đăng nhập quản trị, `bodyLimit` để nới giới hạn kích thước).

export function createRouter() {
  const routes = [];

  /** Đăng ký một tuyến; `handler({ req, res, url, params, body })` trả về dữ liệu JSON, `{ status, body }` hoặc `null` nếu tự trả lời. */
  const route = (method, pattern, handler, options = {}) => {
    routes.push({ method, pattern, regex: new RegExp(`^${pattern.replace(/:([a-z]+)/g, '(?<$1>[^/]+)')}$`), handler, ...options });
  };

  /** Tuyến khớp với (phương thức, đường dẫn) kèm tham số, hoặc null. */
  const match = (method, pathname) => {
    for (const r of routes) {
      if (r.method !== method) continue;
      const m = r.regex.exec(pathname);
      if (m) return { route: r, params: m.groups ?? {} };
    }
    return null;
  };

  /** Danh sách tuyến đã đăng ký (phương thức, mẫu đường dẫn, tùy chọn): dùng để kiểm tra tài liệu API khớp với mã. */
  const list = () => routes.map(({ method, pattern, bucket, max, admin }) => ({ method, pattern, bucket, max, admin: Boolean(admin) }));

  return { route, match, list };
}
