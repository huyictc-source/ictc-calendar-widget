# ICTC Calendar Widget

Ứng dụng desktop Windows siêu nhẹ (**Tauri v2 — Rust + SQLite + React 19**) tích hợp **Lịch Vạn Niên Dương – Âm Việt Nam**, **Nhắc việc & Báo thức nổi**, **Kết nối hệ sinh thái ICTC & Google Calendar (Gmail)**, **7 Desktop Widgets kính mờ** và **Tự động cập nhật (Auto-Update)** có chữ ký số Ed25519.

## Tính năng nổi bật (v1.1.0 — Chào Xuân 2027)
- **Lịch Vạn Niên & Lịch Tuần/Tháng/Năm:** Chuyển đổi Dương ↔ Âm lịch UTC+7, Can Chi, Hoàng Đạo, ngày lễ Việt Nam, nhập nhanh tiếng Việt tự nhiên (`Ctrl + K`).
- **Nhắc việc & Báo thức nổi:** Quản lý đầu việc P1–P4, checklist con, đính kèm tài liệu mở trực tiếp từ popup báo thức, Snooze +5/+15/+30 phút.
- **Kết nối Hệ sinh thái ICTC & Google Calendar (Gmail):** Đồng bộ nền tự động ICTC REST API (mã hóa token bằng Windows DPAPI), Google Calendar `.ics`, và chế độ Demo ICTC.
- **7 Desktop Widgets kính mờ & Khóa xuyên chuột:** Dynamic Pill (đếm ngược họp + nút Vào họp 1 chạm), Lịch Ngày, Lịch Tháng, Lịch & Việc hôm nay, Sticky Note, Pomodoro SVG, Đếm ngược.
- **Global Quick-Capture (`Ctrl + Shift + Space`):** Nhập nhanh lịch/việc ở bất kỳ phần mềm nào trên Windows.
- **Giao diện Xuân 2027 Hoa Mai Vàng / Sáng / Tối** chuẩn UI/UX Pro Max.
- **Bản quyền thương mại Ed25519 & Tự động cập nhật qua GitHub Releases.**

## Phát hành phiên bản mới (Auto-Update)
1. Tăng phiên bản trong `package.json`, `src-tauri/Cargo.toml`, và `src-tauri/tauri.conf.json`.
2. Đẩy tag mới lên GitHub:
   ```bash
   git tag v1.2.0
   git push origin main --tags
   ```
3. GitHub Actions (`.github/workflows/release.yml`) sẽ tự động build, ký số Ed25519, tạo `latest.json` và phát hành bản mới để mọi máy đã cài tự nhận cập nhật.
