# Hợp đồng API Hệ sinh thái ICTC (v1)

Tài liệu mô tả chuẩn kết nối giữa ứng dụng desktop **ICTC Calendar Widget** và máy chủ lịch làm việc trong hệ sinh thái ICTC.

## Xác thực
Mọi request từ desktop gửi kèm header:
- `Authorization: Bearer <API_TOKEN>` (token được mã hóa bằng Windows DPAPI trên máy người dùng)
- `X-Client-App: ictc-calendar-widget/<version>`

## 1. Kéo Lịch & Đầu việc (`GET /api/v1/schedule`)
- **Query parameter**: `since` (tùy chọn, ISO-8601 UTC của lần đồng bộ thành công gần nhất)
- **Phản hồi `200 OK`**:
```json
{
  "events": [
    {
      "externalId": "ev-2026-001",
      "title": "Họp giao ban Trung tâm ICTC",
      "description": "Nội dung họp tuần",
      "startAt": "2026-12-31T09:00:00",
      "endAt": "2026-12-31T10:30:00",
      "allDay": false,
      "location": "Phòng họp tầng 3",
      "category": "ictc",
      "deleted": false
    }
  ],
  "tasks": [
    {
      "externalId": "tk-2026-042",
      "title": "Nộp báo cáo tiến độ tuần",
      "description": "Gửi trước 17h00",
      "status": "todo",
      "priority": "p1",
      "dueAt": "2026-12-31T17:00:00",
      "remindAt": "2026-12-31T16:30:00",
      "deleted": false
    }
  ]
}
```
- **Xóa bản ghi từ server**: Trả `"deleted": true` (hoặc `"deletedAt": "<iso>"`) cho `externalId` tương ứng; desktop sẽ tự ẩn bản ghi đó.

## 2. Đẩy trạng thái Đầu việc (`POST /api/v1/tasks/{externalId}/status`)
- **Body**:
```json
{
  "status": "done",
  "updatedAt": "2026-12-31T09:15:00Z"
}
```
- Các giá trị `status`: `todo` | `in_progress` | `done`.

## 3. Hỗ trợ iCal Feed (`.ics`)
Ngoài REST API, ứng dụng hỗ trợ đăng ký bất kỳ URL lịch chuẩn RFC 5545 (`VEVENT`, `VTODO`).
