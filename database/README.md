# Database

SQLite qua mô-đun có sẵn `node:sqlite`; không cần cài cơ sở dữ liệu riêng. Một tệp duy nhất, dễ sao lưu và dễ chạy trên máy giảng viên. Các câu lệnh chỉ dùng SQL chuẩn, nên chuyển sang PostgreSQL chỉ là đổi lớp này.

```
connection.js        openDb() (bật khóa ngoại, WAL, auto_vacuum) và transaction()
schema.js            toàn bộ DDL (CREATE TABLE IF NOT EXISTS), chạy mỗi lần mở
migrations.js        nâng cấp tệp cũ lên lược đồ hiện tại
repositories/        mọi câu SQL, chia theo nhóm dữ liệu: customers, sessions, orders, products, reviews,
                     chat, metrics, settings, contact, uploads, audit; index.js gom lại một cửa
maintenance.js       xóa theo lô và thu gọn tệp (chính sách giữ bao lâu ở backend/jobs/retention.js)
backup.js            sao lưu nhất quán bằng VACUUM INTO, mỗi ngày một tệp
seeds/demo.js        dữ liệu mẫu 90 ngày cho dashboard (cờ sample, xóa được mà không đụng đơn thật)
data/                tệp lachtach.db và sao-luu/ (không đưa vào git)
```

Mọi câu lệnh dùng tham số (không ghép chuỗi từ dữ liệu người dùng) nên không bị chèn SQL. Không cột nào chứa số thẻ: đơn chỉ lưu phương thức, trạng thái và bốn số cuối.

## Bảng

| Nhóm           | Bảng                                                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Khách hàng     | `customers` (mật khẩu băm scrypt, mã giới thiệu), `sessions` (chỉ lưu SHA-256 của mã đăng nhập)                                               |
| Bán hàng       | `products` (cột lõi cộng JSON `data`), `orders` (cột lõi cộng JSON `payload`), `order_items`, `reviews` (một đánh giá mỗi khách mỗi sản phẩm) |
| Trợ lý         | `chat_messages` (theo tài khoản), `chat_stats` (số đếm ẩn danh)                                                                               |
| Vận hành       | `settings` (hồ sơ cửa hàng, ngân hàng nhận tiền), `contact_messages`, `audit_log`, `uploads` (ảnh sản phẩm)                                   |
| Số đếm ẩn danh | `events` (hành vi theo ngày), `shares` (lượt chia sẻ), `referrals` (thưởng giới thiệu)                                                        |

## Làm việc với cơ sở dữ liệu

```bash
npm run api                                      # tự tạo tệp và lược đồ ở lần chạy đầu
sqlite3 database/data/lachtach.db ".tables"      # xem bảng (nếu máy có sqlite3)
```

Sao lưu: máy chủ tự tạo `database/data/sao-luu/lachtach-YYYY-MM-DD.db` mỗi ngày (giữ `BACKUP_KEEP` bản); khu quản trị có nút tải một bản ngay. **Hãy chép thư mục sao lưu ra ngoài máy chủ định kỳ**: nếu ổ đĩa hỏng thì bản sao cùng ổ cũng mất.
