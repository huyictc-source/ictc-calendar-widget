# ICTC Calendar Widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **ICTC Calendar Widget** (`vn.ictc.calendar-widget`), a lightweight commercial Windows desktop app for Vietnamese Solar/Lunar scheduling, task & alarm reminders, ICTC ecosystem synchronization, 6 floating desktop widgets, Ed25519 licensing, and signed auto-updates.

**Architecture:** Tauri v2 desktop application with a Rust backend (`rusqlite` bundled SQLite, single-source-of-truth Vietnamese Lunar engine, 15s background reminder daemon, Windows DPAPI secret encryption, Ed25519 offline license verification, ICTC REST/iCal/Demo sync engine, multi-window widget manager, System Tray, and dynamic-channel `tauri-plugin-updater`) paired with a single-bundle React 19 + TypeScript + Tailwind CSS v4 frontend routed by hash (`#/hub`, `#/widget/:type/:id?`, `#/alarm/:id`).

**Tech Stack:** Tauri v2, Rust, `rusqlite` (bundled), `ed25519-dalek`, `windows-sys` (DPAPI), `reqwest`, `chrono`, `tauri-plugin-updater`, `tauri-plugin-process`, `tauri-plugin-autostart`, React 19, TypeScript, Vite, Tailwind CSS v4, `lucide-react`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-31-ictc-lich-nhac-viec-design.md`

## Global Constraints

- **Product identity:** Name `ICTC Calendar Widget`, identifier `vn.ictc.calendar-widget`, Windows 10/11 x64 WebView2 target.
- **Offline-first:** Calendar, tasks, widgets, alarms, and Ed25519 license verification work with zero network access.
- **Single-source-of-truth Lunar engine:** Lives in Rust (`src-tauri/src/lunar.rs`) so UI and background Reminder Daemon match 100%.
- **Security:** ICTC `auth_token` encrypted at rest via Windows DPAPI (`CryptProtectData`); never logged and never exported in JSON backups.
- **ICTC sync semantics:** `ictc_api` / `ictc_ics` events are read-only on desktop; `ictc_api` tasks allow status push (`todo` | `in_progress` | `done`).
- **Graceful downgrade:** License expiry never deletes user data; excess widgets (>2) and sticky notes (>1) are hidden (`visible = 0`) and Pro/Enterprise sync sources pause (`paused_by_plan`).
- **UI/UX Pro Max Design System:** `Be Vietnam Pro` headings + `Noto Sans` body; Primary `#0D9488`, Accent `#EA580C`, Light (`#F0FDFA`/`#FFFFFF`) & Dark (`#0B1318`/`#111C22`); 100% `lucide-react` SVG icons (no emojis); WCAG AA ≥ 4.5:1 contrast; `cursor-pointer`, 150–200ms hover transitions, visible focus rings, `prefers-reduced-motion: reduce`.

## Review Focus

1. **Lunar leap-month recurrence across year boundaries** — e.g., an event on Lunar 15/6 (leap) or 30/12 (when a lunar year has only 29 days in month 12) must still resolve to a valid solar date (fallback to 29/12) and never panic or skip silently. (Pinned in Task 2)
2. **Duplicate alarm firing & missed-alarm recovery** — if the 15s reminder ticker runs multiple times within the same minute or after laptop sleep, each `(target_type, target_id, occurrence_key)` must fire at most once via `reminder_logs`, while snoozed items re-fire accurately at `snoozed_until`. (Pinned in Task 6)
3. **JSON backup export/import secret isolation & idempotency** — exporting JSON must omit `auth_token_enc` and license secrets, and importing the same JSON twice must be idempotent (deduplicated by `id`, zero duplicate rows). (Pinned in Task 3)
4. **Malformed or expired Ed25519 license & graceful downgrade** — tampered signatures, wrong `machineId`, or past `exp` must cleanly downgrade to `free`, hide excess widgets (>2) and sticky notes (>1), and pause Pro/Enterprise sync sources without deleting a single row. (Pinned in Task 4)
5. **Malformed `.ics` / unreachable ICTC endpoint resilience** — invalid iCal lines or HTTP 500/timeout from ICTC API must record a `sync_logs` error entry and preserve existing synced rows rather than wiping local schedule data. (Pinned in Task 5)

---

### Task 1: Project Scaffold, Design Tokens & Tauri v2 Base

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `vitest.config.ts`
- Create: `src/styles/tokens.css`, `src/styles/index.css`, `src/main.tsx`, `src/App.tsx`
- Create: `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src-tauri/build.rs`, `src-tauri/capabilities/default.json`, `src-tauri/src/main.rs`, `src-tauri/src/lib.rs`, `src-tauri/icons/` (generated app icon)
- Create: `.gitignore`

**Interfaces:**
- Produces: Buildable Tauri v2 + React 19 + Tailwind CSS v4 + Vitest workspace; CSS semantic tokens (`--color-primary`, `--color-accent`, `--color-background`, `--color-card`, `--color-foreground`, `--color-muted-foreground`, `--color-border`, `--color-destructive`, `--font-heading`, `--font-body`) with `[data-theme="dark"]` overrides.

- [ ] **Step 1: Initialize Git repository and create `.gitignore`**

Run: `git init` in workspace root; ignore `node_modules/`, `dist/`, `src-tauri/target/`, `*.local`, and keep `LichNhacViec-Pro-Setup-v2.5.3.exe` untracked (ignored in `.gitignore`).

- [ ] **Step 2: Create frontend configuration and install npm dependencies**

Create `package.json` with scripts `dev`, `build`, `test` (`vitest run`), `tauri` (`tauri`), and dependencies: `react`, `react-dom`, `lucide-react`, `@tauri-apps/api`, `@tauri-apps/plugin-updater`, `@tauri-apps/plugin-process`, `@tauri-apps/plugin-autostart`, `@tauri-apps/plugin-dialog`; devDependencies: `typescript`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `vitest`, `@testing-library/react`, `jsdom`, `@tauri-apps/cli`.
Run: `npm install`

- [ ] **Step 3: Create `src/styles/tokens.css`, `src/styles/index.css`, `index.html`, and minimal `src/App.tsx`**

Include Google Fonts `Be Vietnam Pro` & `Noto Sans` in `index.html`, set `<title>ICTC Calendar Widget</title>`, define Light & Dark semantic variables matching the spec, and `@media (prefers-reduced-motion: reduce)` rule.

- [ ] **Step 4: Create Tauri v2 Rust crate in `src-tauri/`**

Configure `src-tauri/tauri.conf.json` with `productName: "ICTC Calendar Widget"`, `identifier: "vn.ictc.calendar-widget"`, `version: "1.0.0"`, main window `hub` (1180×760, min 920×620), `bundle.targets: ["nsis"]`, and `plugins.updater` with placeholder Ed25519 pubkey (populated in Task 4). Add all required crates in `src-tauri/Cargo.toml` (`tauri`, `tauri-plugin-updater`, `tauri-plugin-process`, `tauri-plugin-autostart`, `tauri-plugin-dialog`, `rusqlite` with `bundled`, `serde`, `serde_json`, `chrono`, `uuid`, `ed25519-dalek`, `base64`, `reqwest` with `json`/`rustls-tls`, `tokio`, `windows-sys` with `Win32_Security_Cryptography` & `Win32_Foundation`). Generate valid PNG/ICO app icons in `src-tauri/icons/`.

- [ ] **Step 5: Verify frontend build and Rust compile**

Run: `npm run build` and `cargo check --manifest-path src-tauri/Cargo.toml`
Expected: Both exit 0 with zero errors.

- [ ] **Step 6: Commit**

```bash
git add .gitignore package.json package-lock.json vite.config.ts tsconfig.json vitest.config.ts index.html src/ src-tauri/
git commit -m "chore: scaffold ICTC Calendar Widget with Tauri v2, React 19, Tailwind v4"
```

---

### Task 2: Rust Vietnamese Lunar Calendar Engine

**Files:**
- Create: `src-tauri/src/lunar.rs`
- Modify: `src-tauri/src/lib.rs` (register module & IPC commands)

**Interfaces:**
- Produces:
  - `pub struct LunarDate { pub day: u32, pub month: u32, pub year: i32, pub is_leap: bool, pub can_chi_day: String, pub can_chi_month: String, pub can_chi_year: String }`
  - `pub struct DayCalendarInfo { pub solar_date: String, pub lunar: LunarDate, pub holidays: Vec<String>, pub is_hoang_dao: bool }`
  - `pub fn solar_to_lunar(day: u32, month: u32, year: i32) -> LunarDate`
  - `pub fn lunar_to_solar(lunar_day: u32, lunar_month: u32, lunar_year: i32, is_leap: bool) -> Option<(u32, u32, i32)>`
  - `pub fn next_lunar_occurrence(lunar_day: u32, lunar_month: u32, is_leap: bool, recurrence: &str, after_solar: NaiveDate) -> Option<NaiveDate>`
  - `pub fn get_month_calendar(year: i32, month: u32) -> Vec<DayCalendarInfo>`
  - Tauri IPC commands: `cmd_get_lunar_month(year: i32, month: u32)`, `cmd_get_lunar_day(date: String)`, `cmd_lunar_to_solar(day: u32, month: u32, year: i32, is_leap: bool)`

- [ ] **Step 1: Write failing unit tests in `src-tauri/src/lunar.rs`**

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;

    #[test]
    fn test_tet_2025_and_2026() {
        let tet25 = solar_to_lunar(29, 1, 2025);
        assert_eq!((tet25.day, tet25.month, tet25.year, tet25.is_leap), (1, 1, 2025, false));
        assert_eq!(tet25.can_chi_year, "Ất Tỵ");
        let tet26 = solar_to_lunar(17, 2, 2026);
        assert_eq!((tet26.day, tet26.month, tet26.year, tet26.is_leap), (1, 1, 2026, false));
        assert_eq!(tet26.can_chi_year, "Bính Ngọ");
    }

    #[test]
    fn test_leap_month_and_day_30_fallback() {
        // 2025 has leap month 6; lunar 30/12 in a 29-day month must fallback to 29/12
        let solar = lunar_to_solar(1, 6, 2025, true);
        assert!(solar.is_some());
        let next = next_lunar_occurrence(30, 12, false, "yearly", NaiveDate::from_ymd_opt(2026, 1, 1).unwrap());
        assert!(next.is_some());
    }

    #[test]
    fn test_vietnamese_holidays() {
        let days = get_month_calendar(2026, 2);
        let tet = days.iter().find(|d| d.solar_date == "2026-02-17").unwrap();
        assert!(tet.holidays.iter().any(|h| h.contains("Tết Nguyên Đán")));
    }
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --manifest-path src-tauri/Cargo.toml lunar`
Expected: FAIL (unimplemented).

- [ ] **Step 3: Implement Ho Ngoc Duc astronomical UTC+7 lunar engine in `src-tauri/src/lunar.rs`**

Implement Julian day number conversion, New Moon (`get_new_moon_day`) and Sun longitude (`get_sun_longitude`) with UTC+7 offset (`7.0`), `solar_to_lunar`, `lunar_to_solar` (with day-30-in-29-day-month clamping fallback), Can Chi tables, Vietnamese Solar + Lunar holiday lookup, Hoàng Đạo day indicator, `next_lunar_occurrence`, and Tauri IPC commands.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml lunar`
Expected: PASS (all lunar tests green).

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/lunar.rs src-tauri/src/lib.rs
git commit -m "feat(rust): add Vietnamese Lunar Calendar engine with Can Chi and recurrence"
```

---

### Task 3: Rust SQLite Store, DPAPI Crypto & JSON/ICS Portability

**Files:**
- Create: `src-tauri/src/crypto.rs`
- Create: `src-tauri/src/db.rs`
- Create: `src-tauri/src/models.rs`
- Modify: `src-tauri/src/lib.rs` (expose DB state + CRUD & backup IPC commands)

**Interfaces:**
- Produces:
  - `crypto::encrypt_secret(plain: &str) -> Result<String, String>` (Windows DPAPI `CryptProtectData` → base64)
  - `crypto::decrypt_secret(encoded: &str) -> Result<String, String>` (base64 → `CryptUnprotectData`)
  - `db::Database` (thread-safe `Mutex<Connection>`), `Database::open(path)`, `Database::open_in_memory()`
  - CRUD methods & IPC commands for `Event`, `Task` + `TaskChecklist`, `Note`, `Countdown`, `WidgetConfig`, `AppSettings`
  - `export_backup_json(&self) -> Result<String, String>` (excludes `auth_token_enc` and `license_key`)
  - `import_backup_json(&self, json: &str) -> Result<ImportSummary, String>` (idempotent merge by `id`)
  - `export_events_ics(&self) -> Result<String, String>` (valid RFC 5545 `VCALENDAR`)

- [ ] **Step 1: Write failing unit tests in `src-tauri/src/crypto.rs` and `src-tauri/src/db.rs`**

Test DPAPI round-trip (`encrypt_secret` → `decrypt_secret`), full schema migration on in-memory DB, Event + Task + Checklist + Note + Countdown CRUD, and **Review Focus #3**: `export_backup_json` must not contain any `auth_token` plaintext/ciphertext or `license_key`, and calling `import_backup_json` twice produces zero duplicate rows.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml db crypto`
Expected: FAIL.

- [ ] **Step 3: Implement `models.rs`, `crypto.rs`, and `db.rs`**

Create all 11 tables from spec §5.3 (`events`, `tasks`, `task_checklists`, `notes`, `countdowns`, `reminder_logs`, `sync_sources`, `sync_logs`, `widget_configs`, `license_state`, `app_settings`) + `schema_migrations`, default seed for `app_settings` and `widget_configs` (6 core widgets), DPAPI wrapper using `windows_sys::Win32::Security::Cryptography`, and JSON/ICS export & idempotent JSON import.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml db crypto`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/models.rs src-tauri/src/crypto.rs src-tauri/src/db.rs src-tauri/src/lib.rs
git commit -m "feat(rust): add SQLite store, DPAPI secret encryption, and JSON/ICS backup"
```

---

### Task 4: Commercial Licensing Engine (Ed25519) & Keygen CLI

**Files:**
- Create: `src-tauri/src/license.rs`
- Create: `scripts/generate-license.mjs`
- Modify: `src-tauri/src/lib.rs` (add license IPC commands)

**Interfaces:**
- Consumes: `db::Database`, `models::LicenseState`
- Produces:
  - `pub enum Plan { Free, Pro, Enterprise }`
  - `pub struct PlanEntitlements { pub plan: Plan, pub max_widgets: usize, pub max_sticky_notes: usize, pub allow_ics_sync: bool, pub allow_ictc_api: bool, pub allow_org_branding: bool, pub enterprise_update_channel: bool }`
  - `pub fn verify_license_key(key: &str, pubkey_bytes: &[u8; 32], current_machine_id: &str, now_ts: i64) -> Result<LicensePayload, String>`
  - `pub fn enforce_plan_limits(db: &Database, plan: &Plan) -> Result<DowngradeReport, String>`
  - `pub fn get_machine_id() -> String`
  - IPC commands: `cmd_get_license_status`, `cmd_activate_license(key: String)`, `cmd_clear_license`

- [ ] **Step 1: Write failing unit tests in `src-tauri/src/license.rs`**

Test valid Pro & Enterprise keys signed with a test Ed25519 keypair, **Review Focus #4**: tampered signature rejection, wrong `machineId` rejection, expired `exp` fallback to `Free`, and `enforce_plan_limits` hiding widgets beyond 2 & sticky notes beyond 1 and pausing Pro/Enterprise sync sources (`paused_by_plan`) while keeping row counts unchanged.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml license`
Expected: FAIL.

- [ ] **Step 3: Implement `src-tauri/src/license.rs` and `scripts/generate-license.mjs`**

Generate a dedicated Ed25519 keypair for the app, embed the public key constant in `license.rs`, implement `ICTC.<base64url_payload>.<base64url_sig>` verification with `ed25519-dalek`, implement `enforce_plan_limits`, and create `scripts/generate-license.mjs` (using Node's built-in `crypto` Ed25519) to issue Free/Pro/Enterprise keys for testing & commercial packaging.

- [ ] **Step 4: Run tests and verify keygen CLI**

Run: `cargo test --manifest-path src-tauri/Cargo.toml license` and `node scripts/generate-license.mjs --help`
Expected: PASS and CLI prints usage.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/license.rs scripts/generate-license.mjs src-tauri/src/lib.rs
git commit -m "feat(license): add Ed25519 offline licensing, graceful downgrade, and keygen CLI"
```

---

### Task 5: ICTC Sync Engine (REST API + iCal `.ics` + Demo Mode)

**Files:**
- Create: `src-tauri/src/sync.rs`
- Create: `docs/ictc-api-contract.md`
- Modify: `src-tauri/src/lib.rs` (add sync IPC commands & background sync ticker)

**Interfaces:**
- Consumes: `db::Database`, `crypto::{encrypt_secret, decrypt_secret}`, `license::PlanEntitlements`
- Produces:
  - `pub fn parse_ics_content(ics: &str) -> Result<(Vec<SyncedEventDto>, Vec<SyncedTaskDto>), String>`
  - `pub async fn sync_source_now(db: &Database, source_id: &str) -> Result<SyncLog, String>`
  - `pub async fn push_task_status_to_ictc(db: &Database, task_id: &str, new_status: &str) -> Result<(), String>`
  - IPC commands: `cmd_list_sync_sources`, `cmd_upsert_sync_source`, `cmd_delete_sync_source`, `cmd_run_sync(source_id: String)`, `cmd_list_sync_logs`

- [ ] **Step 1: Write failing unit tests in `src-tauri/src/sync.rs`**

Test `ictc_demo` provider seeding realistic Vietnamese ICTC events & tasks, `parse_ics_content` with `VEVENT` + `VTODO` + UTF-8 Vietnamese summaries, tombstone soft-delete (`deleted: true`), and **Review Focus #5**: malformed `.ics` input returns error and logs failure without deleting existing synced events.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml sync`
Expected: FAIL.

- [ ] **Step 3: Implement `src-tauri/src/sync.rs` and `docs/ictc-api-contract.md`**

Implement `ictc_demo`, `ictc_ics` (RFC 5545 parser + `reqwest` fetcher), and `ictc_api` (`GET /api/v1/schedule?since={iso}` and `POST /api/v1/tasks/{externalId}/status` with `Authorization: Bearer` decrypted via DPAPI). Enforce read-only guard on ICTC-sourced events in DB update path. Document the v1 JSON schema in `docs/ictc-api-contract.md`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml sync`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/sync.rs docs/ictc-api-contract.md src-tauri/src/lib.rs
git commit -m "feat(sync): add ICTC Sync Engine (REST API, iCal .ics, Demo mode) and API contract"
```

---

### Task 6: Rust Reminder Daemon, Multi-Window Manager, Tray & Auto-Updater

**Files:**
- Create: `src-tauri/src/reminder.rs`
- Create: `src-tauri/src/windows.rs`
- Create: `src-tauri/src/updater.rs`
- Modify: `src-tauri/src/lib.rs` (wire Tray, close-to-tray, autostart, background tasks, IPC commands)

**Interfaces:**
- Consumes: `db::Database`, `lunar`, `license::PlanEntitlements`
- Produces:
  - `reminder::evaluate_due_reminders(db: &Database, now: DateTime<Local>) -> Vec<DueAlarm>`
  - `reminder::snooze_alarm(db: &Database, target_type: &str, target_id: &str, minutes: i64)`
  - `reminder::complete_alarm(db: &Database, target_type: &str, target_id: &str, occurrence_key: &str)`
  - `windows::open_or_focus_widget(app: &AppHandle, widget_id: &str)`, `windows::open_alarm_popup(app: &AppHandle, alarm: &DueAlarm)`
  - `updater::resolve_updater_endpoint(plan: &Plan, custom_override: Option<&str>) -> String`
  - IPC commands: `cmd_toggle_widget`, `cmd_update_widget_config`, `cmd_list_widgets`, `cmd_snooze_alarm`, `cmd_dismiss_alarm`, `cmd_complete_alarm`, `cmd_get_pending_alarms`, `cmd_check_update`, `cmd_install_update`, `cmd_set_autostart`

- [ ] **Step 1: Write failing unit tests in `src-tauri/src/reminder.rs` and `src-tauri/src/updater.rs`**

Test **Review Focus #2**: evaluating due reminders twice within the same minute fires each `(target_type, target_id, occurrence_key)` only once; snoozing 15 minutes suppresses firing until `now >= snoozed_until` then fires once. Test `resolve_updater_endpoint` returning standard channel for Free/Pro, enterprise channel for Enterprise, and custom URL when IT admin override is set.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml reminder updater`
Expected: FAIL.

- [ ] **Step 3: Implement `reminder.rs`, `windows.rs`, `updater.rs`, and wire `lib.rs`**

Implement 15-second `tokio::spawn` reminder loop calling `evaluate_due_reminders` (handling both Solar and Lunar recurrence via `lunar.rs`) and opening `AlarmPopupWindow` (`always_on_top: true`, frameless). Implement System Tray with Vietnamese menu (`Mở ICTC Calendar Widget`, `Bật/tắt tất cả Widget`, `Kiểm tra cập nhật`, `Thoát`), close-to-tray handler on `hub`, widget window geometry persistence (`on_window_event`), and dynamic `tauri-plugin-updater` endpoint check/install.

- [ ] **Step 4: Run all Rust tests and check compilation**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: PASS (all backend modules green).

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/reminder.rs src-tauri/src/windows.rs src-tauri/src/updater.rs src-tauri/src/lib.rs
git commit -m "feat(rust): add reminder daemon, multi-window widget manager, tray, and auto-updater"
```

---

### Task 7: Frontend Core — Typed IPC Client, Vietnamese NLP Parser & App Shell

**Files:**
- Create: `src/types/models.ts`
- Create: `src/lib/tauri.ts`
- Create: `src/lib/nlpVietnamese.ts`
- Create: `src/lib/nlpVietnamese.test.ts`
- Create: `src/components/AppShell.tsx`
- Modify: `src/App.tsx` (hash router for `#/hub`, `#/widget/:type/:id?`, `#/alarm/:id`)

**Interfaces:**
- Produces:
  - TypeScript interfaces mirroring `src-tauri/src/models.ts`
  - `api.*` typed Tauri IPC wrappers (with clean browser-dev fallback when `window.__TAURI_INTERNALS__` is absent)
  - `parseVietnameseQuickAdd(input: string, now?: Date): ParsedQuickItem` (`title`, `kind: 'event' | 'task'`, `calendarType: 'solar' | 'lunar'`, `date`, `time`, `lunarDay?`, `lunarMonth?`, `priority?`)
  - `AppShell` layout (fixed 240px sidebar, top quick-add bar with NLP preview, Light/Dark toggle, Enterprise `org_name` & custom logo slot)

- [ ] **Step 1: Write failing Vitest unit tests in `src/lib/nlpVietnamese.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { parseVietnameseQuickAdd } from './nlpVietnamese';

describe('parseVietnameseQuickAdd', () => {
  const ref = new Date('2026-12-31T08:00:00+07:00');

  it('parses relative day and morning time', () => {
    const res = parseVietnameseQuickAdd('Họp giao ban ICTC 9h sáng mai', ref);
    expect(res.title).toBe('Họp giao ban ICTC');
    expect(res.calendarType).toBe('solar');
    expect(res.date).toBe('2027-01-01');
    expect(res.time).toBe('09:00');
  });

  it('parses lunar date', () => {
    const res = parseVietnameseQuickAdd('Cúng rằm 15/4 âm', ref);
    expect(res.calendarType).toBe('lunar');
    expect(res.lunarDay).toBe(15);
    expect(res.lunarMonth).toBe(4);
  });
});
```

- [ ] **Step 2: Run Vitest to verify it fails**

Run: `npm test`
Expected: FAIL.

- [ ] **Step 3: Implement `src/types/models.ts`, `src/lib/tauri.ts`, `src/lib/nlpVietnamese.ts`, `src/components/AppShell.tsx`, and `src/App.tsx`**

Follow UI/UX Pro Max Flat Modern Workspace rules (Lucide icons only, crisp 1px borders, Teal `#0D9488` active nav, Orange `#EA580C` quick-add CTA, keyboard shortcut `Ctrl+K` to focus quick-add).

- [ ] **Step 4: Run tests and build**

Run: `npm test` and `npm run build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/types/ src/lib/ src/components/AppShell.tsx src/App.tsx
git commit -m "feat(ui): add typed IPC client, Vietnamese NLP quick-add, and App Shell"
```

---

### Task 8: Hub Views — Calendar (Vạn Niên / Day / Week / Month / Year) & Task Manager

**Files:**
- Create: `src/views/CalendarView.tsx`
- Create: `src/views/TasksView.tsx`
- Create: `src/components/EventModal.tsx`
- Create: `src/components/TaskDrawer.tsx`
- Modify: `src/App.tsx` (wire Calendar & Tasks tabs)

**Interfaces:**
- Consumes: `api.*`, `parseVietnameseQuickAdd`, `AppShell`
- Produces:
  - `CalendarView`: Month grid (Solar + Lunar day + holiday pill + event dots), Week & Day timeline, Year overview, right-side Day Detail panel (Can Chi, Hoàng Đạo, day's events & tasks).
  - `EventModal`: Create/Edit event (Solar or Lunar picker, recurrence, remind-before minutes, location, category; locks edit fields with clear `ICTC` read-only badge when `source !== 'local'`).
  - `TasksView` + `TaskDrawer`: Filterable table/list (Hôm nay / Quá hạn / Sắp tới / ICTC / Đã xong), priority badges P1–P4, inline status toggle (pushes to ICTC when `source === 'ictc_api'`), slide-over detail drawer with sub-checklists and reminder time picker.

- [ ] **Step 1: Implement `CalendarView.tsx` and `EventModal.tsx`**

Render crisp 7-column Vietnamese calendar grid (T2–CN), lunar dates from `cmd_get_lunar_month`, holiday highlights, and full create/edit/delete flow.

- [ ] **Step 2: Implement `TasksView.tsx` and `TaskDrawer.tsx`**

Render KPI status strip (Hôm nay / Quá hạn / Hoàn thành), filter bar, dense task rows with `cursor-pointer`, checklist sub-items, and due/remind pickers.

- [ ] **Step 3: Verify typecheck and build**

Run: `npx tsc --noEmit` and `npm run build`
Expected: Exit 0 with zero TypeScript or Vite errors.

- [ ] **Step 4: Commit**

```bash
git add src/views/CalendarView.tsx src/views/TasksView.tsx src/components/EventModal.tsx src/components/TaskDrawer.tsx src/App.tsx
git commit -m "feat(ui): implement Solar/Lunar Calendar views and Task & Checklist Manager"
```

---

### Task 9: Hub Views — ICTC Sync, Widgets Store, License & Settings/Updater

**Files:**
- Create: `src/views/SyncView.tsx`
- Create: `src/views/WidgetsView.tsx`
- Create: `src/views/SettingsView.tsx`
- Modify: `src/App.tsx` (wire Sync, Widgets, Settings tabs)

**Interfaces:**
- Consumes: `api.*`, `PlanEntitlements`
- Produces:
  - `SyncView`: Add/edit ICTC REST API, iCal `.ics`, or 1-click ICTC Demo source; manual "Đồng bộ ngay" button; sync history table (`sync_logs`); plan gating badge when Free.
  - `WidgetsView`: 6 widget cards (`calendar-day`, `calendar-month`, `today-hub`, `sticky-note`, `pomodoro`, `countdown`) with On/Off switch, opacity slider (60–100%), Always-on-Top toggle, Sticky Note list manager, and Free-plan quota indicator (2 widgets / 1 sticky note).
  - `SettingsView`: Theme (`Light` / `Dark` / `System`), Autostart with Windows, Minimize to Tray, Alarm sound preview, **License & Plans** panel (paste key, view plan/holder/org/expiry, Enterprise local logo picker), **Backup & Portability** (Export JSON, Export `.ics`, Import JSON), and **Auto-Update** card (current version, channel badge, custom IT endpoint input, Check / Download Progress / Restart button).

- [ ] **Step 1: Implement `SyncView.tsx`, `WidgetsView.tsx`, and `SettingsView.tsx`**

Wire every control to its real Tauri IPC command with clear inline feedback and accessible labels.

- [ ] **Step 2: Verify typecheck and build**

Run: `npx tsc --noEmit` and `npm run build`
Expected: Exit 0.

- [ ] **Step 3: Commit**

```bash
git add src/views/SyncView.tsx src/views/WidgetsView.tsx src/views/SettingsView.tsx src/App.tsx
git commit -m "feat(ui): implement ICTC Sync, Widgets Store, Licensing, Backup, and Auto-Updater views"
```

---

### Task 10: Desktop Widgets (6 Core Widgets), Alarm Popup Window & Full Verification

**Files:**
- Create: `src/lib/sound.ts` (Web Audio API gentle chime synthesizer)
- Create: `src/widgets/WidgetShell.tsx`
- Create: `src/widgets/CalendarDayWidget.tsx`
- Create: `src/widgets/CalendarMonthWidget.tsx`
- Create: `src/widgets/TodayHubWidget.tsx`
- Create: `src/widgets/StickyNoteWidget.tsx`
- Create: `src/widgets/PomodoroWidget.tsx`
- Create: `src/widgets/CountdownWidget.tsx`
- Create: `src/windows/AlarmPopupWindow.tsx`
- Modify: `src/App.tsx` (mount all 6 widget routes and `#/alarm/:id`)

**Interfaces:**
- Consumes: `api.*`, `sound.ts`, Tauri Window API (`startDragging`, `setAlwaysOnTop`, `close`)
- Produces:
  - `WidgetShell`: Frameless drag header (`data-tauri-drag-region`), pin toggle, opacity-aware surface, close-to-hide button.
  - All 6 desktop widgets live-synced with SQLite via Tauri events (`data-changed`).
  - `AlarmPopupWindow`: Always-on-top alert card showing event/task title, time, source badge (`ICTC` / `Cá nhân`), Web Audio chime + Mute, **Hoàn thành**, **Nhắc lại 5p / 15p / 30p**, **Đóng**.

- [ ] **Step 1: Implement `src/lib/sound.ts`, `WidgetShell.tsx`, and all 6 desktop widgets**

Ensure crisp contrast on both Light and Dark desktop wallpapers, zero emojis, and instant tick-to-complete in `TodayHubWidget`.

- [ ] **Step 2: Implement `AlarmPopupWindow.tsx` and wire all routes in `src/App.tsx`**

Listen for alarm payload via IPC `cmd_get_pending_alarms`, play chime if sound enabled, and call `cmd_complete_alarm` / `cmd_snooze_alarm` / `cmd_dismiss_alarm`.

- [ ] **Step 3: Run complete verification suite**

Run:
1. `npm test` (Vitest)
2. `npx tsc --noEmit` (TypeScript)
3. `npm run build` (Vite production bundle)
4. `cargo test --manifest-path src-tauri/Cargo.toml` (all Rust unit tests: lunar, db, crypto, license, sync, reminder, updater)
5. `cargo build --manifest-path src-tauri/Cargo.toml` (full Windows desktop binary)

Expected: All 5 commands exit 0 with zero errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/sound.ts src/widgets/ src/windows/ src/App.tsx
git commit -m "feat(widgets): add 6 floating desktop widgets and AlarmPopupWindow"
```
