# Thiết kế Hệ thống: ICTC Calendar Widget

**Ngày:** 2026-12-31  
**Trạng thái:** Đã phê duyệt (Approved)  
**Tên sản phẩm:** ICTC Calendar Widget (`vn.ictc.calendar-widget`)  
**Nền tảng:** Windows Desktop (Tauri v2 — Rust + SQLite + React 19 + TypeScript + Tailwind CSS v4)

---

## 1. Mục tiêu & Lý do (Intent & Why)

Xây dựng ứng dụng desktop thương mại **ICTC Calendar Widget** lấy cảm hứng từ trải nghiệm nhẹ, mượt và tiện dụng của *Lịch Nhắc Việc Pro*, nhưng được thiết kế lại từ đầu với kiến trúc sạch, thẩm mỹ hiện đại và hướng thẳng vào 4 nhu cầu cốt lõi:

1. **Vừa nhắc lịch, vừa nhắc việc** trong một không gian thống nhất (hỗ trợ đầy đủ Dương lịch & Âm lịch Việt Nam).
2. **Kết nối trực tiếp với lịch làm việc trong hệ sinh thái ICTC** (đồng bộ lịch họp, lịch công tác, đầu việc giao từ hệ thống ICTC).
3. **Sẵn sàng thương mại hóa** (phân gói Free / Pro / ICTC Enterprise, bản quyền ký số Ed25519 xác thực được cả offline lẫn online, bộ cài NSIS chuyên nghiệp).
4. **Tự động cập nhật phiên bản mới (Auto-Update)** có chữ ký bảo mật để phát hành tính năng và bản vá tới người dùng cuối chỉ với một chạm.

---

## 2. Phạm vi: Goals, Non-Goals & Anti-Goals

### Goals (Phiên bản v1.0)
- **Local-first & siêu nhẹ**: Dữ liệu lưu SQLite cục bộ, khởi động < 1 giây, chạy nền System Tray với mức tiêu thụ RAM thấp (< 80 MB khi đóng Hub).
- **Lịch Dương – Âm Việt Nam chính xác**: Chuyển đổi Dương ↔ Âm lịch chuẩn múi giờ UTC+7, Can Chi ngày/tháng/năm, ngày lễ Việt Nam, xem Ngày / Tuần / Tháng / Năm.
- **Quản lý Sự kiện & Công việc song song**: Sự kiện có thời gian (theo Dương hoặc Âm lịch, hỗ trợ lặp lại) và Đầu việc (Task) có mức ưu tiên, trạng thái, hạn chót, checklist con; hỗ trợ **nhập nhanh tiếng Việt tự nhiên** (ví dụ: `"Họp giao ban ICTC 9h sáng mai"`, `"Gửi báo cáo tuần 17h thứ 6"`).
- **Hệ thống Nhắc nhở / Báo thức tin cậy**: Bộ lập lịch nền viết bằng Rust quét mỗi 15 giây, mở cửa sổ popup nổi (`AlarmPopupWindow`) kèm âm thanh, nút **Hoàn thành** và **Nhắc lại (Snooze 5 / 15 / 30 phút)**.
- **Cổng kết nối Hệ sinh thái ICTC (ICTC Sync Connector)**: Kiến trúc adapter mở rộng hỗ trợ:
  - Đồng bộ 2 chiều qua **ICTC REST API** (cấu hình Base URL + API Key / Bearer Token).
  - Đăng ký lịch 1 chiều qua chuẩn **iCal (`.ics`) feed**.
  - **Chế độ ICTC Demo/Sandbox** tích hợp sẵn dữ liệu lịch công tác & đầu việc ICTC mẫu để chạy thử và trình diễn ngay khi chưa đấu nối server thật.
- **6 Desktop Widget nổi cốt lõi** + **System Tray** + **Khởi động cùng Windows**:
  1. `calendar-day`: Lịch Ngày (Dương + Âm + Can Chi + ngày lễ).
  2. `calendar-month`: Lịch Tháng mini (hiển thị chấm sự kiện & ngày âm).
  3. `today-hub`: Lịch & Việc hôm nay (tick hoàn thành trực tiếp trên desktop).
  4. `sticky-note`: Ghi chú nổi nhiều cửa sổ độc lập, đổi màu nền.
  5. `pomodoro`: Bộ đếm tập trung 25/5 có thể gắn với 1 đầu việc.
  6. `countdown`: Đếm ngược tới mốc sự kiện / deadline quan trọng.
- **Hệ thống Bản quyền Thương mại (Licensing)**: 3 gói `Free`, `Pro`, `ICTC Enterprise`; xác thực key ký số Ed25519 offline (và tùy chọn kích hoạt online), phân quyền tính năng rõ ràng, không làm gián đoạn dữ liệu người dùng khi hết hạn.
- **Tự động cập nhật (Auto-Updater)**: Tích hợp `tauri-plugin-updater` + `tauri-plugin-process`, kiểm tra `latest.json` có chữ ký Ed25519, hiển thị changelog, tiến trình tải và nút khởi động lại để cập nhật.

### Non-Goals (Không làm ở v1.0 — để dành v2+)
- Không làm Live Wallpaper, kho 15+ widget giải trí (Chứng khoán, Media Player, AI Limits, Thời tiết 3D, System Monitor).
- Không tích hợp đồng bộ Google Calendar / Microsoft Outlook trong v1.0 (ưu tiên hệ sinh thái ICTC và chuẩn mở `.ics` trước).
- Không xây dựng máy chủ Backend SaaS / cổng thanh toán trong repo này (chỉ xây client contract + công cụ CLI nội bộ tạo signed license key & manifest update để sẵn sàng ghép với server thương mại).

### Anti-Goals (Tránh tuyệt đối)
- Không chạy ngốn RAM như Electron khi ẩn xuống khay hệ thống.
- Không khóa dữ liệu người dùng (mọi dữ liệu cục bộ đều có thể xuất JSON/ICS).
- Không dùng emoji làm icon UI hoặc giao diện quá nhiều hiệu ứng blur/gradient nặng làm giật trên máy văn phòng.

---

## 3. Ràng buộc kỹ thuật (Constraints)

- **Hệ điều hành mục tiêu**: Windows 10 / 11 (x64), sử dụng Microsoft Edge WebView2 có sẵn trên Windows.
- **Công nghệ**: Tauri v2 (Rust), SQLite (`rusqlite` bundled), React 19 + TypeScript + Vite + Tailwind CSS v4.
- **Offline-first**: Mọi tính năng lịch, nhắc việc, widget, báo thức, xác thực bản quyền phải hoạt động đầy đủ khi mất kết nối Internet.
- **Bảo mật thương mại**:
  - Mã bản quyền ký bằng **Ed25519** (public key nhúng trong binary Rust, private key chỉ dùng ở công cụ phát hành nội bộ).
  - Bản cập nhật ký số Ed25519 theo chuẩn Tauri Updater.
  - Token kết nối ICTC được lưu cục bộ an toàn (không log ra console/file).

---

## 4. Các phương án đã cân nhắc (Approaches)

| Phương án | Phân tích | Đánh đổi | Quyết định |
| :--- | :--- | :--- | :--- |
| **A. Tauri v2 (Rust + SQLite) + React/TS/Tailwind v4** | Bộ cài ~5–8 MB, RAM nền thấp, hỗ trợ đa cửa sổ trong suốt/frameless cho Desktop Widgets, có sẵn `tauri-plugin-updater` ký số và System Tray native. | Cần biên dịch Rust (máy phát triển đã có sẵn `cargo`/`rustc`). | **Đã chọn** — đáp ứng trọn vẹn hiệu năng chạy nền 24/7 + widget + thương mại. |
| **B. Electron + React + SQLite** | 100% TypeScript, hệ sinh thái quen thuộc. | Bộ cài ~90–120 MB, RAM ~250–400 MB khi mở nhiều cửa sổ widget nổi. | Loại — quá nặng cho máy văn phòng chạy nền cả ngày. |
| **C. Web App / PWA** | Không cần cài đặt, deploy cập nhật tức thì. | Không có Desktop Widget nổi, không có System Tray và báo thức native khi đóng trình duyệt. | Loại — mất trải nghiệm cốt lõi của ứng dụng nhắc việc desktop. |

---

## 5. Kiến trúc hệ thống (Architecture)

```text
+-------------------------------------------------------------------+
|                     Frontend (React 19 + TS)                      |
|  +------------------+  +------------------+  +-----------------+  |
|  | HubApp (Main)    |  | WidgetShell (x6) |  | AlarmPopupWindow|  |
|  | - Lịch Vạn Niên  |  | - Calendar Day   |  | - Báo thức nổi  |  |
|  | - Nhắc Việc      |  | - Calendar Month |  | - Chime Audio   |  |
|  | - ICTC Sync      |  | - Today Hub      |  | - Snooze / Done |  |
|  | - Widgets Store  |  | - Sticky Note    |  |                 |  |
|  | - License & Cài  |  | - Pomodoro       |  |                 |  |
|  |   đặt & Update   |  | - Countdown      |  |                 |  |
|  +--------+---------+  +--------+---------+  +--------+--------+  |
+-----------|---------------------|---------------------|-----------+
            +---------------------+---------------------+
                                  | Tauri IPC (invoke / events)
+---------------------------------v---------------------------------+
|                     Backend (Rust — Tauri v2)                     |
|  +---------------+ +-----------------+ +-----------------------+  |
|  | SQLite Store  | | Reminder Daemon | | ICTC Sync Engine      |  |
|  | (rusqlite)    | | (15s ticker)    | | (REST + ICS + Demo)   |  |
|  +---------------+ +-----------------+ +-----------------------+  |
|  +---------------+ +-----------------+ +-----------------------+  |
|  | Window & Tray | | License Engine  | | Auto-Updater          |  |
|  | Manager       | | (Ed25519 verify)| | (tauri-plugin-updater)|  |
|  +---------------+ +-----------------+ +-----------------------+  |
+-------------------------------------------------------------------+
```

### 5.1. Cơ chế đa cửa sổ (Multi-Window)
- Dùng chung 1 bundle React, phân tuyến theo hash/query (`#/hub`, `#/widget/calendar-day`, `#/widget/sticky-note/:id`, `#/alarm/:id`).
- Đóng cửa sổ `HubApp` mặc định **ẩn xuống System Tray** (không thoát hẳn) để bộ nhắc việc và các widget vẫn hoạt động.
- Vị trí (`x`, `y`), kích thước (`width`, `height`), độ mờ (`opacity`), trạng thái ghim (`always_on_top`, `visible`) của từng widget được lưu vào bảng `widget_configs` trong SQLite và tự khôi phục khi khởi động lại app.

### 5.2. Cơ chế Lịch Vạn Niên & Nhập nhanh Tiếng Việt
- **Engine Lịch Âm Việt Nam (Rust Single Source of Truth — đề xuất kỹ thuật)**: Đặt toàn bộ thuật toán chuyển đổi Dương ↔ Âm lịch (UTC+7), Can Chi (ngày/tháng/năm), tháng nhuận, ngày lễ Việt Nam và tính toán lần lặp Âm lịch tiếp theo trong Rust (`src-tauri/src/lunar.rs`), mở IPC batch (`get_lunar_month`, `get_lunar_day`, `lunar_to_solar`) cho Frontend. Cách này đảm bảo **100% đồng nhất** giữa giao diện và **Reminder Daemon nền bằng Rust** (nhắc sự kiện Âm lịch lặp lại chính xác kể cả khi đã đóng HubApp).
- **Bộ phân tích ngôn ngữ tự nhiên tiếng Việt (`nlpVietnamese`)**: tách tiêu đề, giờ (`9h`, `14:30`, `9h sáng`, `3h chiều`), ngày tương đối (`hôm nay`, `ngày mai`, `thứ 2`, `cuối tuần`), ngày Dương (`15/05`) hoặc ngày Âm (`15/4 âm`, `rằm tháng 4`), tự điền form sự kiện/công việc.

### 5.3. Lược đồ Cơ sở dữ liệu SQLite (Schema)
Tự động migrate qua bảng `schema_migrations` khi mở app:

- `events`: `id`, `title`, `description`, `start_at`, `end_at`, `all_day`, `calendar_type` (`solar` | `lunar`), `lunar_day`, `lunar_month`, `lunar_leap`, `recurrence` (`none` | `daily` | `weekly` | `monthly` | `yearly`), `remind_before_min`, `category`, `location`, `source` (`local` | `ictc_api` | `ictc_ics`), `external_id`, `updated_at`, `deleted_at`
- `tasks`: `id`, `title`, `description`, `status` (`todo` | `in_progress` | `done`), `priority` (`p1` | `p2` | `p3` | `p4`), `due_at`, `remind_at`, `snoozed_until`, `tags_json`, `source` (`local` | `ictc_api`), `external_id`, `completed_at`, `updated_at`, `deleted_at`
- `task_checklists`: `id`, `task_id`, `content`, `is_done`, `sort_order`
- `notes`: `id`, `title`, `content`, `color`, `pinned_widget`, `updated_at`
- `countdowns`: `id`, `title`, `target_date`, `calendar_type`, `color`, `created_at`
- `reminder_logs`: `id`, `target_type` (`event` | `task`), `target_id`, `occurrence_key`, `status` (`fired` | `snoozed` | `dismissed` | `done`), `fired_at`
- `sync_sources`: `id`, `name`, `provider` (`ictc_api` | `ictc_ics` | `ictc_demo`), `endpoint_url`, `auth_token_enc` *(mã hóa bằng Windows DPAPI `CryptProtectData`, không lưu plaintext, không xuất ra JSON backup và không ghi log)*, `sync_interval_min`, `enabled`, `last_sync_at`, `last_status`, `last_error`
- `sync_logs`: `id`, `source_id`, `started_at`, `finished_at`, `status`, `items_pulled`, `items_pushed`, `message`
- `widget_configs`: `widget_id`, `widget_type`, `visible`, `x`, `y`, `width`, `height`, `opacity`, `always_on_top`, `settings_json`
- `license_state`: `id` (singleton `1`), `license_key`, `plan` (`free` | `pro` | `enterprise`), `holder_name`, `org_name`, `expires_at`, `activated_at`, `verified_offline`
- `app_settings`: `key`, `value_json` (theme `light`|`dark`|`system`, autostart, sound enabled/preset, default remind minutes, updater endpoint, minimize-to-tray).

### 5.4. Hợp đồng Kết nối Hệ sinh thái ICTC (ICTC Sync Connector)
Định nghĩa giao thức chuẩn v1 (greenfield contract, xuất kèm tài liệu `docs/ictc-api-contract.md`) để khi hệ sinh thái ICTC triển khai endpoint thật chỉ cần nhập URL + Token là chạy:
- **ICTC REST API (`ictc_api`)**:
  - `GET {baseUrl}/api/v1/schedule?since={iso}` → trả `{ events: [...], tasks: [...] }` (mỗi bản ghi hỗ trợ cờ `deleted_at` / `deleted: true` để đồng bộ xóa từ server).
  - `POST {baseUrl}/api/v1/tasks/{externalId}/status` → đẩy trạng thái hoàn thành (`todo` | `in_progress` | `done`) từ desktop về ICTC.
  - Header: `Authorization: Bearer {auth_token}`, `X-Client-App: ictc-lich-cong-viec/{version}`.
  - Chính sách quyền & xung đột *(đề xuất kỹ thuật)*: Sự kiện nguồn `ICTC` là **chỉ đọc (read-only)** trên desktop để tránh sửa nhầm lịch cơ quan (vẫn cho phép snooze/tắt chuông cục bộ); Đầu việc nguồn `ICTC` cho phép cập nhật trạng thái hoàn thành và đẩy ngược về server (Last-Write-Wins theo `updated_at`), hiển thị badge `ICTC` phân biệt với lịch cá nhân.
- **iCal Feed (`ictc_ics`)**: Parse chuẩn RFC 5545 (`VEVENT`, `VTODO`, `DTSTART`, `DTEND`, `SUMMARY`, `LOCATION`, `RRULE`) từ bất kỳ URL `.ics` nào của ICTC hoặc lịch công tác cơ quan.
- **ICTC Demo Mode (`ictc_demo`)**: Nạp bộ lịch công tác & đầu việc ICTC mẫu (họp giao ban, hạn nộp báo cáo, lịch trực, lịch hội nghị) để người dùng trải nghiệm ngay quy trình đồng bộ & đánh dấu hoàn thành.

### 5.5. Phân quyền Thương mại (Licensing Matrix)
Mã bản quyền dạng `ICTC.<base64url_payload>.<base64url_ed25519_sig>` với payload JSON `{ plan, holder, org, exp, keyId, machineId? }`:
- **Xác thực v1.0** *(đề xuất kỹ thuật)*: Xác thực **offline Ed25519** ngay trong Rust (không bắt buộc có server bản quyền để chạy). Trường `machineId` là **tùy chọn**: nếu key có gắn `machineId`, app đối chiếu vân tay máy cục bộ; nếu bỏ trống, key dùng được linh hoạt theo tổ chức (Enterprise site key).
- **Hạ cấp an toàn khi hết hạn (Graceful Downgrade)** *(đề xuất kỹ thuật)*: Tuyệt đối không xóa dữ liệu người dùng. Khi hết hạn về gói Free, các widget vượt quá 2 và sticky note vượt quá 1 sẽ tạm ẩn (`visible = 0`, giữ nguyên nội dung), các nguồn đồng bộ Pro/Enterprise tạm dừng (`paused_by_plan`) kèm thông báo gia hạn nhẹ nhàng.
- **Thương hiệu đơn vị (Enterprise)** *(đề xuất kỹ thuật)*: Hiển thị `org_name` từ license trên thanh tiêu đề Hub và hỗ trợ chọn file logo đơn vị (PNG/SVG) cục bộ trong Cài đặt.
- **Sao lưu & di chuyển dữ liệu** *(đề xuất kỹ thuật)*: Hỗ trợ **Xuất JSON**, **Xuất `.ics`** và **Nhập lại JSON backup** (gộp dữ liệu, bỏ qua bản ghi trùng `id`, không chứa token nhạy cảm).

| Tính năng | Free | Pro | ICTC Enterprise |
| :--- | :---: | :---: | :---: |
| Lịch Vạn Niên (Dương – Âm) & Sự kiện cục bộ | Không giới hạn | Không giới hạn | Không giới hạn |
| Nhắc việc, Checklist & Báo thức nổi | Không giới hạn | Không giới hạn | Không giới hạn |
| Desktop Widgets hiển thị đồng thời | Tối đa 2 widget | Không giới hạn (cả 6 loại) | Không giới hạn (cả 6 loại) |
| Sticky Notes ghim màn hình | Tối đa 1 | Không giới hạn | Không giới hạn |
| Đồng bộ iCal (`.ics`) | — | Có | Có |
| Đồng bộ 2 chiều ICTC REST API + Thương hiệu đơn vị | Chế độ Demo | Chế độ Demo | Đầy đủ (2 chiều) |
| Tự động cập nhật phiên bản mới | Có | Có | Có + kênh Enterprise |

*(Đi kèm 1 script CLI nội bộ `scripts/generate-license.mjs` để tạo cặp khóa Ed25519 và cấp key Pro / Enterprise khi thử nghiệm hoặc bán hàng.)*

### 5.6. Cơ chế Auto-Update
- Sử dụng `tauri-plugin-updater` + `tauri-plugin-process` với builder động (`app.updater_builder().endpoints(...)`) *(đề xuất kỹ thuật)*:
  - Kênh mặc định trỏ tới `latest.json`; gói `ICTC Enterprise` tự chuyển sang kênh `latest-enterprise.json`.
  - Cho phép quản trị viên IT ghi đè URL máy chủ cập nhật nội bộ trong Cài đặt (`app_settings.updater_endpoint`), mọi gói tải về vẫn bắt buộc xác thực chữ ký Ed25519 nhúng sẵn.
- Kiểm tra cập nhật tự động sau khi khởi động 10 giây (không làm chậm startup) và nút **Kiểm tra cập nhật** thủ công trong mục Cài đặt & System Tray.
- Khi có bản mới: hiển thị phiên bản, ghi chú thay đổi (release notes), thanh tiến trình tải xuống, nút **Cập nhật & Khởi động lại**.

---

## 6. Hệ thống Giao diện (UI/UX Pro Max Design System)

Thiết kế theo phong cách **Flat Modern Workspace** (App Shell: Sidebar cố định + Filter/Search Bar + Vùng nội dung chính + Detail Panel), mật độ vừa phải (Density 7/10), tối ưu tốc độ quét thông tin và thao tác bàn phím:

- **Typography (tối ưu tiếng Việt)**:
  - Heading: `Be Vietnam Pro` (weights 500, 600, 700)
  - Body / UI: `Noto Sans` (weights 400, 500, 600)
- **Bảng màu Semantic (Light Mode mặc định + Dark Mode đầy đủ)**:
  - Primary (Teal Focus): `#0D9488` (hover `#0F766E`)
  - Secondary: `#14B8A6`
  - Accent / CTA (Action Orange — dùng cho nút Tạo mới, Báo thức, Hạn gấp): `#EA580C`
  - Background (Light): `#F0FDFA` / Card Surface: `#FFFFFF` / Border 1px: `#CCFBF1` (hoặc `#E2E8F0` trung tính cho bảng dữ liệu)
  - Text chính: `#0F172A` / Text phụ: `#475569` (đảm bảo tương phản WCAG AA ≥ 4.5:1)
  - Destructive / Quá hạn: `#DC2626`
  - Dark Mode: Background `#0B1318`, Surface `#111C22`, Border `#1E2E36`, Primary `#14B8A6`, Text `#F1F5F9`
- **Nguyên tắc UI/UX bắt buộc**:
  - 100% icon SVG từ `lucide-react` (tuyệt đối không dùng emoji làm icon).
  - Mọi phần tử bấm được đều có `cursor-pointer`, hover transition `150–200ms`, focus ring rõ ràng (`#0D9488`).
  - Tôn trọng `prefers-reduced-motion: reduce`.
  - Desktop Widgets dùng nền kính sạch (clean surface + viền mảnh 1px, chỉnh được độ mờ 60–100%), chữ sắc nét dễ đọc trên mọi hình nền Windows.

---

## 7. Những phần để lại cho Builder quyết định

- Phiên bản minor cụ thể của các crate Rust (`rusqlite`, `ed25519-dalek`, `reqwest`, `ical`, `chrono`, `tauri-plugin-*`) và npm packages tương thích với Tauri v2 hiện hành.
- Cấu trúc chia thư mục chi tiết trong `src/` (React) và `src-tauri/src/` (Rust) miễn giữ rõ ranh giới giữa các module ở Mục 5.
- Chi tiết micro-animation (CSS transitions / keyframes) trong phạm vi tốc độ 150–300ms.
- Âm thanh báo thức mặc định dùng Web Audio API tổng hợp (nhẹ, không cần file audio bản quyền ngoài) kèm tùy chọn chọn file `.mp3`/`.wav` cục bộ.
