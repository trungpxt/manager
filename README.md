# Quản Lý Nề Nếp Lớp Học

Ứng dụng web dành cho giáo viên chủ nhiệm giúp theo dõi nề nếp, ghi nhận vi phạm và điểm cộng siêu tốc, nhập/xuất Excel và tổng hợp báo cáo gửi phụ huynh qua Zalo.

## Cấu trúc thư mục

- `/src` (Frontend React JS + Tailwind CSS):
  - `services/api.js`: gọi REST API tập trung tới backend.
  - `components/`: các màn hình `DashboardView`, `QuickLogView`, `StudentsView`, `RulesView`, `HistoryView`, `ZaloModal`, `Modal`, `Toast`.
  - `utils/formatters.js`: xử lý tiếng Việt không dấu, ngày giờ, dán nhanh từ Excel/Google Sheets.
- `/backend` (Node.js + Express REST API):
  - `routes/index.js`: khai báo các route `/api/students`, `/api/rules`, `/api/records`, `/api/stats`, `/api/export`, `/api/demo`.
  - `controllers/`: xử lý logic từng phân hệ, đọc/xuất Excel (`xlsx` + `multer`).
  - `utils/logic.js`: logic thuần (tính điểm, thống kê, phân tích lệnh nhập nhanh, nhận diện cột Excel, tạo tin nhắn Zalo).
  - `data/store.js`: lưu trữ JSON cục bộ tại `backend/data/db.json` kèm dữ liệu mẫu 15 học sinh Việt Nam.
  - `server.js`: điểm khởi chạy độc lập nếu chạy riêng backend.
- `server.ts`: điểm khởi chạy tích hợp Express API + Vite trên cùng cổng `3000`.

## Cài đặt và chạy ứng dụng

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy cả backend & frontend (http://localhost:3000)
npm run dev

# 3. Chạy kiểm thử logic (unit test)
npm test

# 4. Build bản production
npm run build
```

Nếu muốn chạy riêng backend REST API độc lập:
```bash
node backend/server.js
```
