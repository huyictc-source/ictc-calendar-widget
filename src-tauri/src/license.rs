use crate::db::Database;
use crate::models::LicenseState;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use chrono::Utc;
use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

// Embedded Ed25519 public key (32 bytes) matching .license-private.pem (gitignored).
pub const EMBEDDED_PUBKEY_B64: &str = "aso9dKI5mdGLBekBXIZ2fcH6eeGdShTUG4QR7cxhiKw=";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Plan {
    Free,
    Pro,
    Enterprise,
}

impl Plan {
    pub fn from_str_strict(s: &str) -> Result<Self, String> {
        match s.to_lowercase().as_str() {
            "free" => Ok(Self::Free),
            "pro" => Ok(Self::Pro),
            "enterprise" => Ok(Self::Enterprise),
            other => Err(format!("Gói bản quyền không hợp lệ trong payload: {other}")),
        }
    }

    pub fn from_str_lossy(s: &str) -> Self {
        Self::from_str_strict(s).unwrap_or(Self::Free)
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Free => "free",
            Self::Pro => "pro",
            Self::Enterprise => "enterprise",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanEntitlements {
    pub plan: Plan,
    pub max_widgets: usize,
    pub max_sticky_notes: usize,
    pub allow_ics_sync: bool,
    pub allow_ictc_api: bool,
    pub allow_org_branding: bool,
    pub enterprise_update_channel: bool,
}

impl Plan {
    pub fn entitlements(&self) -> PlanEntitlements {
        match self {
            Plan::Free => PlanEntitlements {
                plan: Plan::Free,
                max_widgets: 2,
                max_sticky_notes: 1,
                allow_ics_sync: false,
                allow_ictc_api: false,
                allow_org_branding: false,
                enterprise_update_channel: false,
            },
            Plan::Pro => PlanEntitlements {
                plan: Plan::Pro,
                max_widgets: 64,
                max_sticky_notes: 64,
                allow_ics_sync: true,
                allow_ictc_api: false,
                allow_org_branding: false,
                enterprise_update_channel: false,
            },
            Plan::Enterprise => PlanEntitlements {
                plan: Plan::Enterprise,
                max_widgets: 64,
                max_sticky_notes: 64,
                allow_ics_sync: true,
                allow_ictc_api: true,
                allow_org_branding: true,
                enterprise_update_channel: true,
            },
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LicensePayload {
    pub plan: String,
    pub holder: String,
    pub org: String,
    pub exp: i64, // Unix timestamp seconds (0 = perpetual)
    pub key_id: String,
    #[serde(default)]
    pub machine_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LicenseStatusResponse {
    pub state: LicenseState,
    pub entitlements: PlanEntitlements,
    pub machine_id: String,
    pub expired: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DowngradeReport {
    pub hidden_widgets: usize,
    pub hidden_sticky_notes: usize,
    pub paused_sync_sources: usize,
}

pub fn get_machine_id() -> String {
    // Prefer immutable Windows MachineGuid from registry; fallback to host+user hash
    #[cfg(windows)]
    let raw_id = {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let reg_out = std::process::Command::new("reg")
            .args([
                "query",
                r"HKLM\SOFTWARE\Microsoft\Cryptography",
                "/v",
                "MachineGuid",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .ok()
            .and_then(|o| String::from_utf8(o.stdout).ok())
            .and_then(|txt| {
                txt.lines()
                    .find(|l| l.contains("MachineGuid"))
                    .and_then(|l| l.split_whitespace().last())
                    .map(|s| s.to_string())
            });
        reg_out.unwrap_or_else(|| {
            let host = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "unknown-host".into());
            let user = std::env::var("USERNAME").unwrap_or_else(|_| "user".into());
            format!("{host}::{user}")
        })
    };
    #[cfg(not(windows))]
    let raw_id = {
        let host = std::env::var("HOSTNAME").unwrap_or_else(|_| "unknown-host".into());
        let user = std::env::var("USER").unwrap_or_else(|_| "user".into());
        format!("{host}::{user}")
    };

    let mut hasher = Sha256::new();
    hasher.update(format!("ictc-cal-widget::{raw_id}"));
    let digest = hasher.finalize();
    format!(
        "ICTC-{:02X}{:02X}-{:02X}{:02X}-{:02X}{:02X}",
        digest[0], digest[1], digest[2], digest[3], digest[4], digest[5]
    )
}

pub fn verify_license_key(
    key: &str,
    pubkey_bytes: &[u8; 32],
    current_machine_id: &str,
    now_ts: i64,
) -> Result<LicensePayload, String> {
    let trimmed = key.trim();
    let parts: Vec<&str> = trimmed.split('.').collect();
    if parts.len() != 3 || parts[0] != "ICTC" {
        return Err("Định dạng mã bản quyền không hợp lệ (cần ICTC.<payload>.<signature>).".into());
    }
    let payload_bytes = URL_SAFE_NO_PAD
        .decode(parts[1])
        .map_err(|_| "Payload bản quyền bị lỗi mã hóa Base64.".to_string())?;
    let sig_bytes = URL_SAFE_NO_PAD
        .decode(parts[2])
        .map_err(|_| "Chữ ký bản quyền bị lỗi mã hóa Base64.".to_string())?;
    if sig_bytes.len() != 64 {
        return Err("Độ dài chữ ký Ed25519 không hợp lệ.".into());
    }

    let verifying_key = VerifyingKey::from_bytes(pubkey_bytes)
        .map_err(|_| "Khóa công khai Ed25519 không hợp lệ.".to_string())?;
    let signature = Signature::from_slice(&sig_bytes)
        .map_err(|_| "Chữ ký Ed25519 không hợp lệ.".to_string())?;

    verifying_key
        .verify(parts[1].as_bytes(), &signature)
        .map_err(|_| "Chữ ký bản quyền không hợp lệ hoặc đã bị chỉnh sửa.".to_string())?;

    let payload: LicensePayload = serde_json::from_slice(&payload_bytes)
        .map_err(|e| format!("Nội dung JSON bản quyền không hợp lệ: {e}"))?;

    if let Some(ref bound_machine) = payload.machine_id {
        if !bound_machine.is_empty() && bound_machine != current_machine_id {
            return Err(format!(
                "Mã bản quyền này được gắn cho thiết bị {bound_machine}, không khớp máy hiện tại ({current_machine_id})."
            ));
        }
    }

    if payload.exp > 0 && now_ts > payload.exp {
        return Err("Mã bản quyền đã hết hạn sử dụng.".into());
    }

    Ok(payload)
}

pub fn enforce_plan_limits(db: &Database, plan: &Plan) -> Result<DowngradeReport, String> {
    let ent = plan.entitlements();
    let mut report = DowngradeReport {
        hidden_widgets: 0,
        hidden_sticky_notes: 0,
        paused_sync_sources: 0,
    };

    let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;

    // 1. Hide excess visible widgets beyond ent.max_widgets (never delete rows)
    let mut stmt = conn
        .prepare("SELECT widget_id FROM widget_configs WHERE visible = 1 ORDER BY widget_id ASC")
        .map_err(|e| e.to_string())?;
    let visible_widgets: Vec<String> = stmt
        .query_map([], |r| r.get(0))
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    drop(stmt);

    if visible_widgets.len() > ent.max_widgets {
        for wid in visible_widgets.into_iter().skip(ent.max_widgets) {
            conn.execute(
                "UPDATE widget_configs SET visible = 0 WHERE widget_id = ?1",
                params![wid],
            )
            .map_err(|e| e.to_string())?;
            report.hidden_widgets += 1;
        }
    }

    // 2. Unpin excess sticky notes beyond ent.max_sticky_notes (never delete notes)
    let mut nstmt = conn
        .prepare("SELECT id FROM notes WHERE pinned_widget = 1 ORDER BY updated_at DESC")
        .map_err(|e| e.to_string())?;
    let pinned_notes: Vec<String> = nstmt
        .query_map([], |r| r.get(0))
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    drop(nstmt);

    if pinned_notes.len() > ent.max_sticky_notes {
        for nid in pinned_notes.into_iter().skip(ent.max_sticky_notes) {
            conn.execute(
                "UPDATE notes SET pinned_widget = 0 WHERE id = ?1",
                params![nid],
            )
            .map_err(|e| e.to_string())?;
            report.hidden_sticky_notes += 1;
        }
    }

    // 3. Pause Pro/Enterprise sync sources if not entitled (never delete sources)
    if !ent.allow_ics_sync {
        let changed = conn
            .execute(
                "UPDATE sync_sources SET enabled = 0, last_status = 'paused_by_plan'
                 WHERE provider = 'ictc_ics' AND enabled = 1",
                [],
            )
            .map_err(|e| e.to_string())?;
        report.paused_sync_sources += changed;
    }
    if !ent.allow_ictc_api {
        let changed = conn
            .execute(
                "UPDATE sync_sources SET enabled = 0, last_status = 'paused_by_plan'
                 WHERE provider = 'ictc_api' AND enabled = 1",
                [],
            )
            .map_err(|e| e.to_string())?;
        report.paused_sync_sources += changed;
    }

    Ok(report)
}

pub fn get_license_state(db: &Database) -> Result<LicenseState, String> {
    let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
    conn.query_row(
        "SELECT license_key, plan, holder_name, org_name, expires_at, activated_at, verified_offline
         FROM license_state WHERE id = 1",
        [],
        |r| {
            Ok(LicenseState {
                license_key: r.get(0)?,
                plan: r.get(1)?,
                holder_name: r.get(2)?,
                org_name: r.get(3)?,
                expires_at: r.get(4)?,
                activated_at: r.get(5)?,
                verified_offline: r.get::<_, i32>(6)? != 0,
            })
        },
    )
    .map_err(|e| e.to_string())
}

pub fn get_effective_license_status(db: &Database) -> Result<LicenseStatusResponse, String> {
    let mut state = get_license_state(db)?;
    let machine_id = get_machine_id();
    let mut expired = false;

    if state.plan != "free" {
        if let Some(ref exp_str) = state.expires_at {
            if let Ok(exp_dt) = chrono::DateTime::parse_from_rfc3339(exp_str) {
                if Utc::now() > exp_dt.with_timezone(&Utc) {
                    expired = true;
                    state.plan = "free".into();
                    let _ = enforce_plan_limits(db, &Plan::Free);
                }
            }
        }
    }

    let plan = Plan::from_str_lossy(&state.plan);
    Ok(LicenseStatusResponse {
        entitlements: plan.entitlements(),
        state,
        machine_id,
        expired,
    })
}

pub fn embedded_pubkey_bytes() -> Result<[u8; 32], String> {
    use base64::engine::general_purpose::STANDARD;
    let decoded = STANDARD
        .decode(EMBEDDED_PUBKEY_B64)
        .map_err(|_| "Khóa công khai bản quyền bị lỗi cấu hình.".to_string())?;
    if decoded.len() != 32 {
        return Err("Độ dài khóa công khai bản quyền không hợp lệ.".to_string());
    }
    let mut arr = [0u8; 32];
    arr.copy_from_slice(&decoded);
    Ok(arr)
}

pub fn activate_license_with_pubkey(
    db: &Database,
    key: &str,
    pubkey: &[u8; 32],
) -> Result<LicenseStatusResponse, String> {
    let machine_id = get_machine_id();
    let now = Utc::now();
    let payload = verify_license_key(key, pubkey, &machine_id, now.timestamp())?;

    let expires_at = if payload.exp > 0 {
        chrono::DateTime::<Utc>::from_timestamp(payload.exp, 0).map(|dt| dt.to_rfc3339())
    } else {
        None
    };

    let plan = Plan::from_str_strict(&payload.plan)?;
    {
        let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.execute(
            "UPDATE license_state SET license_key=?1, plan=?2, holder_name=?3, org_name=?4,
             expires_at=?5, activated_at=?6, verified_offline=1 WHERE id=1",
            params![
                key.trim(),
                plan.as_str(),
                payload.holder,
                payload.org,
                expires_at,
                now.to_rfc3339()
            ],
        )
        .map_err(|e| e.to_string())?;
    }
    let _ = enforce_plan_limits(db, &plan);
    get_effective_license_status(db)
}

pub fn clear_license(db: &Database) -> Result<LicenseStatusResponse, String> {
    {
        let conn = db.conn.lock().map_err(|_| "DB lock poisoned")?;
        conn.execute(
            "UPDATE license_state SET license_key='', plan='free', holder_name='Người dùng cá nhân',
             org_name='', expires_at=NULL, activated_at=NULL, verified_offline=0 WHERE id=1",
            [],
        )
        .map_err(|e| e.to_string())?;
    }
    let _ = enforce_plan_limits(db, &Plan::Free);
    get_effective_license_status(db)
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};

    fn make_key(signing: &SigningKey, payload: &LicensePayload) -> String {
        let p_b64 = URL_SAFE_NO_PAD.encode(serde_json::to_vec(payload).unwrap());
        let sig = signing.sign(p_b64.as_bytes());
        let s_b64 = URL_SAFE_NO_PAD.encode(sig.to_bytes());
        format!("ICTC.{p_b64}.{s_b64}")
    }

    #[test]
    fn test_ed25519_license_verification_and_downgrade() {
        let signing = SigningKey::from_bytes(&[7u8; 32]);
        let pubkey = signing.verifying_key().to_bytes();
        let now = 1_767_150_000;

        let valid_payload = LicensePayload {
            plan: "enterprise".into(),
            holder: "Nguyễn Văn A".into(),
            org: "Trung tâm ICTC".into(),
            exp: now + 86_400 * 365,
            key_id: "K-001".into(),
            machine_id: None,
        };
        let key = make_key(&signing, &valid_payload);
        let parsed = verify_license_key(&key, &pubkey, "ICTC-AA-BB-CC", now).unwrap();
        assert_eq!(parsed.plan, "enterprise");
        assert_eq!(parsed.org, "Trung tâm ICTC");

        // Tampered signature must fail
        let tampered = format!("{key}X");
        assert!(verify_license_key(&tampered, &pubkey, "ICTC-AA-BB-CC", now).is_err());

        // Wrong machine_id must fail
        let bound_payload = LicensePayload {
            machine_id: Some("ICTC-11-22-33".into()),
            ..valid_payload.clone()
        };
        let bound_key = make_key(&signing, &bound_payload);
        assert!(verify_license_key(&bound_key, &pubkey, "ICTC-99-88-77", now).is_err());
        assert!(verify_license_key(&bound_key, &pubkey, "ICTC-11-22-33", now).is_ok());

        // Expired key must fail
        let expired_payload = LicensePayload {
            exp: now - 10,
            ..valid_payload
        };
        let expired_key = make_key(&signing, &expired_payload);
        assert!(verify_license_key(&expired_key, &pubkey, "ICTC-AA-BB-CC", now).is_err());

        // Graceful downgrade hides excess widgets (>2), excess sticky notes (>1), pauses Pro/Enterprise sync without deleting data
        let db = Database::open_in_memory().unwrap();
        {
            let conn = db.conn.lock().unwrap();
            conn.execute("UPDATE widget_configs SET visible = 1", []).unwrap();
            conn.execute(
                "INSERT INTO notes (id, title, content, color, pinned_widget, updated_at) VALUES
                 ('n1', 'Ghi chú 1', 'A', '#FEF3C7', 1, '2026-12-31T08:00:00Z'),
                 ('n2', 'Ghi chú 2', 'B', '#DBEAFE', 1, '2026-12-31T09:00:00Z')",
                [],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO sync_sources (id, name, provider, endpoint_url, auth_token_enc, sync_interval_min, enabled)
                 VALUES ('api1', 'ICTC Live', 'ictc_api', 'https://ictc.vn', '', 15, 1)",
                [],
            )
            .unwrap();
        }
        let report = enforce_plan_limits(&db, &Plan::Free).unwrap();
        assert_eq!(report.hidden_widgets, 5); // 7 seeded -> 2 remain visible
        assert_eq!(report.hidden_sticky_notes, 1); // 2 pinned -> 1 remains pinned
        assert_eq!(report.paused_sync_sources, 1);
        assert_eq!(db.list_notes().unwrap().len(), 2); // Zero data deleted!
    }
}
