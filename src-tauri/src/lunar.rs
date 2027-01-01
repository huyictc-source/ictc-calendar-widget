use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

const TZ_VN: f64 = 7.0;

const CAN: [&str; 10] = [
    "Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý",
];
const CHI: [&str; 12] = [
    "Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi",
];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LunarDate {
    pub day: u32,
    pub month: u32,
    pub year: i32,
    pub is_leap: bool,
    pub can_chi_day: String,
    pub can_chi_month: String,
    pub can_chi_year: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DayCalendarInfo {
    pub solar_date: String,
    pub lunar: LunarDate,
    pub holidays: Vec<String>,
    pub is_hoang_dao: bool,
}

fn jd_from_date(dd: i32, mm: i32, yy: i32) -> i32 {
    let a = (14 - mm) / 12;
    let y = yy + 4800 - a;
    let m = mm + 12 * a - 3;
    let mut jd = dd + (153 * m + 2) / 5 + 365 * y + y / 4 - y / 100 + y / 400 - 32045;
    if jd < 2299161 {
        jd = dd + (153 * m + 2) / 5 + 365 * y + y / 4 - 32083;
    }
    jd
}

fn jd_to_date(jd: i32) -> (u32, u32, i32) {
    let (b, c) = if jd > 2299160 {
        let a = jd + 32044;
        let b = (4 * a + 3) / 146097;
        let c = a - (b * 146097) / 4;
        (b, c)
    } else {
        (0, jd + 32082)
    };
    let d = (4 * c + 3) / 1461;
    let e = c - (1461 * d) / 4;
    let m = (5 * e + 2) / 153;
    let day = e - (153 * m + 2) / 5 + 1;
    let month = m + 3 - 12 * (m / 10);
    let year = b * 100 + d - 4800 + m / 10;
    (day as u32, month as u32, year)
}

fn new_moon(k: i32) -> f64 {
    let kf = k as f64;
    let t = kf / 1236.85;
    let t2 = t * t;
    let t3 = t2 * t;
    let dr = PI / 180.0;
    let mut jd1 = 2415020.75933 + 29.53058868 * kf + 0.0001178 * t2 - 0.000000155 * t3;
    jd1 += 0.00033 * ((166.56 + 132.87 * t - 0.009173 * t2) * dr).sin();
    let m = 359.2242 + 29.10535608 * kf - 0.0000333 * t2 - 0.00000347 * t3;
    let mpr = 306.0253 + 385.81691806 * kf + 0.0107306 * t2 + 0.00001236 * t3;
    let f = 21.2964 + 390.67050646 * kf - 0.0016528 * t2 - 0.00000239 * t3;
    let mut c1 = (0.1734 - 0.000393 * t) * (m * dr).sin() + 0.0021 * (2.0 * m * dr).sin();
    c1 = c1 - 0.4068 * (mpr * dr).sin() + 0.0161 * (2.0 * mpr * dr).sin();
    c1 -= 0.0004 * (3.0 * mpr * dr).sin();
    c1 = c1 + 0.0104 * (2.0 * f * dr).sin() - 0.0051 * ((m + mpr) * dr).sin();
    c1 = c1 - 0.0074 * ((m - mpr) * dr).sin() + 0.0004 * ((2.0 * f + m) * dr).sin();
    c1 = c1 - 0.0004 * ((2.0 * f - m) * dr).sin() - 0.0006 * ((2.0 * f + mpr) * dr).sin();
    c1 = c1 + 0.0010 * ((2.0 * f - mpr) * dr).sin() + 0.0005 * ((2.0 * mpr + m) * dr).sin();
    let delta_t = if t < -11.0 {
        0.001 + 0.000839 * t + 0.0002261 * t2 - 0.00000845 * t3 - 0.000000081 * t * t3
    } else {
        -0.000278 + 0.000265 * t + 0.000262 * t2
    };
    jd1 + c1 - delta_t
}

fn get_new_moon_day(k: i32, tz: f64) -> i32 {
    (new_moon(k) + 0.5 + tz / 24.0).floor() as i32
}

fn sun_longitude(jdn: f64) -> f64 {
    let t = (jdn - 2451545.0) / 36525.0;
    let t2 = t * t;
    let dr = PI / 180.0;
    let m = 357.52910 + 35999.05030 * t - 0.0001559 * t2 - 0.00000048 * t * t2;
    let l0 = 280.46645 + 36000.76983 * t + 0.0003032 * t2;
    let mut dl = (1.914600 - 0.004817 * t - 0.000014 * t2) * (dr * m).sin();
    dl += (0.019993 - 0.000101 * t) * (dr * 2.0 * m).sin() + 0.000290 * (dr * 3.0 * m).sin();
    let mut l = (l0 + dl) * dr;
    l -= PI * 2.0 * (l / (PI * 2.0)).floor();
    l
}

fn get_sun_longitude(day_number: i32, tz: f64) -> i32 {
    (sun_longitude(day_number as f64 - 0.5 - tz / 24.0) / PI * 6.0).floor() as i32
}

fn get_lunar_month_11(yy: i32, tz: f64) -> i32 {
    let off = jd_from_date(31, 12, yy) - 2415021;
    let k = (off as f64 / 29.530588853).floor() as i32;
    let mut nm = get_new_moon_day(k, tz);
    let sun_long = get_sun_longitude(nm, tz);
    if sun_long >= 9 {
        nm = get_new_moon_day(k - 1, tz);
    }
    nm
}

fn get_leap_month_offset(a11: i32, tz: f64) -> i32 {
    let k = ((a11 as f64 - 2415021.076998695) / 29.530588853 + 0.5).floor() as i32;
    let mut i = 1;
    let mut arc = get_sun_longitude(get_new_moon_day(k + i, tz), tz);
    loop {
        let last = arc;
        i += 1;
        arc = get_sun_longitude(get_new_moon_day(k + i, tz), tz);
        if arc == last || i >= 14 {
            break;
        }
    }
    i - 1
}

fn can_chi_pair(can_idx: i32, chi_idx: i32) -> String {
    let c = can_idx.rem_euclid(10) as usize;
    let h = chi_idx.rem_euclid(12) as usize;
    format!("{} {}", CAN[c], CHI[h])
}

pub fn solar_to_lunar(day: u32, month: u32, year: i32) -> LunarDate {
    let day_number = jd_from_date(day as i32, month as i32, year);
    let k = ((day_number as f64 - 2415021.076998695) / 29.530588853).floor() as i32;
    let mut month_start = get_new_moon_day(k + 1, TZ_VN);
    if month_start > day_number {
        month_start = get_new_moon_day(k, TZ_VN);
    }
    let mut a11 = get_lunar_month_11(year, TZ_VN);
    let mut b11 = a11;
    let lunar_year = if a11 >= month_start {
        a11 = get_lunar_month_11(year - 1, TZ_VN);
        year
    } else {
        b11 = get_lunar_month_11(year + 1, TZ_VN);
        year + 1
    };
    let lunar_day = (day_number - month_start + 1) as u32;
    let diff = ((month_start - a11) as f64 / 29.0).floor() as i32;
    let mut lunar_leap = false;
    let mut lunar_month = diff + 11;
    if b11 - a11 > 365 {
        let leap_month_diff = get_leap_month_offset(a11, TZ_VN);
        if diff >= leap_month_diff {
            lunar_month = diff + 10;
            if diff == leap_month_diff {
                lunar_leap = true;
            }
        }
    }
    if lunar_month > 12 {
        lunar_month -= 12;
    }
    let final_lunar_year = if lunar_month >= 11 && diff < 4 {
        lunar_year - 1
    } else {
        lunar_year
    };

    let can_chi_day = can_chi_pair(day_number + 9, day_number + 1);
    let can_chi_month = can_chi_pair(final_lunar_year * 12 + lunar_month + 3, lunar_month + 1);
    let can_chi_year = can_chi_pair(final_lunar_year + 6, final_lunar_year + 8);

    LunarDate {
        day: lunar_day,
        month: lunar_month as u32,
        year: final_lunar_year,
        is_leap: lunar_leap,
        can_chi_day,
        can_chi_month,
        can_chi_year,
    }
}

pub fn lunar_to_solar(
    lunar_day: u32,
    lunar_month: u32,
    lunar_year: i32,
    is_leap: bool,
) -> Option<(u32, u32, i32)> {
    if !(1..=12).contains(&lunar_month) || !(1..=30).contains(&lunar_day) {
        return None;
    }
    let (a11, b11) = if lunar_month < 11 {
        (
            get_lunar_month_11(lunar_year - 1, TZ_VN),
            get_lunar_month_11(lunar_year, TZ_VN),
        )
    } else {
        (
            get_lunar_month_11(lunar_year, TZ_VN),
            get_lunar_month_11(lunar_year + 1, TZ_VN),
        )
    };
    let k = (0.5 + (a11 as f64 - 2415021.076998695) / 29.530588853).floor() as i32;
    let mut off = lunar_month as i32 - 11;
    if off < 0 {
        off += 12;
    }
    if b11 - a11 > 365 {
        let leap_off = get_leap_month_offset(a11, TZ_VN);
        let mut leap_month = leap_off - 2;
        if leap_month <= 0 {
            leap_month += 12;
        }
        if is_leap && lunar_month as i32 != leap_month {
            return None;
        } else if is_leap || off >= leap_off {
            off += 1;
        }
    } else if is_leap {
        return None;
    }

    let month_start = get_new_moon_day(k + off, TZ_VN);
    let next_month_start = get_new_moon_day(k + off + 1, TZ_VN);
    let month_len = (next_month_start - month_start).max(29) as u32;
    // Clamp day 30 to day 29 in a 29-day lunar month (Review Focus #1)
    let effective_day = lunar_day.min(month_len);
    Some(jd_to_date(month_start + effective_day as i32 - 1))
}

pub fn next_lunar_occurrence(
    lunar_day: u32,
    lunar_month: u32,
    is_leap: bool,
    recurrence: &str,
    after_solar: NaiveDate,
) -> Option<NaiveDate> {
    let base_lunar = solar_to_lunar(after_solar.day(), after_solar.month(), after_solar.year());
    match recurrence {
        "monthly" => {
            for offset in 0..=24 {
                let total_months = (base_lunar.year * 12 + base_lunar.month as i32 - 1) + offset;
                let y = total_months.div_euclid(12);
                let m = (total_months.rem_euclid(12) + 1) as u32;
                if let Some((d, mo, yr)) = lunar_to_solar(lunar_day, m, y, false) {
                    if let Some(cand) = NaiveDate::from_ymd_opt(yr, mo, d) {
                        if cand >= after_solar {
                            return Some(cand);
                        }
                    }
                }
            }
            None
        }
        "yearly" => {
            for dy in 0..=5 {
                let target_year = base_lunar.year + dy;
                // Prefer exact leap match if requested; otherwise fall back to regular month
                let resolved = lunar_to_solar(lunar_day, lunar_month, target_year, is_leap)
                    .or_else(|| lunar_to_solar(lunar_day, lunar_month, target_year, false));
                if let Some((d, mo, yr)) = resolved {
                    if let Some(cand) = NaiveDate::from_ymd_opt(yr, mo, d) {
                        if cand >= after_solar {
                            return Some(cand);
                        }
                    }
                }
            }
            None
        }
        _ => {
            for dy in 0..=2 {
                let target_year = base_lunar.year + dy;
                let resolved = lunar_to_solar(lunar_day, lunar_month, target_year, is_leap)
                    .or_else(|| lunar_to_solar(lunar_day, lunar_month, target_year, false));
                if let Some((d, mo, yr)) = resolved {
                    if let Some(cand) = NaiveDate::from_ymd_opt(yr, mo, d) {
                        if cand >= after_solar {
                            return Some(cand);
                        }
                    }
                }
            }
            None
        }
    }
}

pub fn vietnamese_holidays(solar_day: u32, solar_month: u32, lunar: &LunarDate) -> Vec<String> {
    let mut out = Vec::new();
    match (solar_day, solar_month) {
        (1, 1) => out.push("Tết Dương lịch".into()),
        (3, 2) => out.push("Thành lập Đảng CSVN".into()),
        (27, 2) => out.push("Ngày Thầy thuốc Việt Nam".into()),
        (8, 3) => out.push("Quốc tế Phụ nữ 8/3".into()),
        (26, 3) => out.push("Thành lập Đoàn TNCS HCM".into()),
        (30, 4) => out.push("Giải phóng miền Nam 30/4".into()),
        (1, 5) => out.push("Quốc tế Lao động 1/5".into()),
        (19, 5) => out.push("Ngày sinh Chủ tịch Hồ Chí Minh".into()),
        (1, 6) => out.push("Quốc tế Thiếu nhi 1/6".into()),
        (27, 7) => out.push("Ngày Thương binh - Liệt sĩ".into()),
        (2, 9) => out.push("Quốc khánh 2/9".into()),
        (10, 10) => out.push("Ngày Chuyển đổi số Quốc gia".into()),
        (20, 10) => out.push("Ngày Phụ nữ Việt Nam 20/10".into()),
        (20, 11) => out.push("Ngày Nhà giáo Việt Nam 20/11".into()),
        (22, 12) => out.push("Thành lập QĐND Việt Nam".into()),
        (25, 12) => out.push("Lễ Giáng sinh".into()),
        _ => {}
    }
    if !lunar.is_leap {
        match (lunar.day, lunar.month) {
            (1, 1) => out.push("Mùng 1 Tết Nguyên Đán".into()),
            (2, 1) => out.push("Mùng 2 Tết Nguyên Đán".into()),
            (3, 1) => out.push("Mùng 3 Tết Nguyên Đán".into()),
            (15, 1) => out.push("Rằm tháng Giêng (Tết Nguyên Tiêu)".into()),
            (3, 3) => out.push("Tết Hàn Thực".into()),
            (10, 3) => out.push("Giỗ Tổ Hùng Vương".into()),
            (15, 4) => out.push("Lễ Phật Đản".into()),
            (5, 5) => out.push("Tết Đoan Ngọ".into()),
            (15, 7) => out.push("Lễ Vu Lan".into()),
            (15, 8) => out.push("Tết Trung Thu".into()),
            (23, 12) => out.push("Ông Công Ông Táo".into()),
            _ => {}
        }
    }
    out
}

fn is_hoang_dao_day(jd: i32, lunar_month: u32) -> bool {
    // Traditional Hoàng Đạo Chi lookup by lunar month (1..=12)
    let chi_idx = (jd + 1).rem_euclid(12) as u32;
    let good_chis: [u32; 6] = match lunar_month {
        1 | 7 => [0, 1, 4, 5, 7, 10],
        2 | 8 => [2, 3, 6, 7, 9, 0],
        3 | 9 => [4, 5, 8, 9, 11, 2],
        4 | 10 => [6, 7, 10, 11, 1, 4],
        5 | 11 => [8, 9, 0, 1, 3, 6],
        _ => [10, 11, 2, 3, 5, 8],
    };
    good_chis.contains(&chi_idx)
}

pub fn get_day_info(date: NaiveDate) -> DayCalendarInfo {
    let lunar = solar_to_lunar(date.day(), date.month(), date.year());
    let holidays = vietnamese_holidays(date.day(), date.month(), &lunar);
    let jd = jd_from_date(date.day() as i32, date.month() as i32, date.year());
    let is_hoang_dao = is_hoang_dao_day(jd, lunar.month);
    DayCalendarInfo {
        solar_date: date.format("%Y-%m-%d").to_string(),
        lunar,
        holidays,
        is_hoang_dao,
    }
}

pub fn get_month_calendar(year: i32, month: u32) -> Vec<DayCalendarInfo> {
    let mut days = Vec::with_capacity(31);
    for d in 1..=31 {
        if let Some(date) = NaiveDate::from_ymd_opt(year, month, d) {
            days.push(get_day_info(date));
        }
    }
    days
}

#[tauri::command]
pub fn cmd_get_lunar_month(year: i32, month: u32) -> Vec<DayCalendarInfo> {
    get_month_calendar(year, month)
}

#[tauri::command]
pub fn cmd_get_lunar_day(date: String) -> Result<DayCalendarInfo, String> {
    let parsed = NaiveDate::parse_from_str(&date, "%Y-%m-%d")
        .map_err(|e| format!("Ngày không hợp lệ ({date}): {e}"))?;
    Ok(get_day_info(parsed))
}

#[tauri::command]
pub fn cmd_lunar_to_solar(
    day: u32,
    month: u32,
    year: i32,
    is_leap: bool,
) -> Result<String, String> {
    let (d, m, y) = lunar_to_solar(day, month, year, is_leap)
        .ok_or_else(|| "Ngày Âm lịch không tồn tại".to_string())?;
    Ok(format!("{y:04}-{m:02}-{d:02}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_tet_2025_and_2026() {
        let tet25 = solar_to_lunar(29, 1, 2025);
        assert_eq!(
            (tet25.day, tet25.month, tet25.year, tet25.is_leap),
            (1, 1, 2025, false)
        );
        assert_eq!(tet25.can_chi_year, "Ất Tỵ");

        let tet26 = solar_to_lunar(17, 2, 2026);
        assert_eq!(
            (tet26.day, tet26.month, tet26.year, tet26.is_leap),
            (1, 1, 2026, false)
        );
        assert_eq!(tet26.can_chi_year, "Bính Ngọ");
    }

    #[test]
    fn test_leap_month_and_day_30_fallback() {
        let solar = lunar_to_solar(1, 6, 2025, true);
        assert_eq!(solar, Some((25, 7, 2025)));

        // Lunar 30/12 in a 29-day month (lunar year 2025 -> 16/02/2026) clamps cleanly to 29/12
        let next = next_lunar_occurrence(
            30,
            12,
            false,
            "yearly",
            NaiveDate::from_ymd_opt(2026, 1, 1).unwrap(),
        );
        assert_eq!(next, Some(NaiveDate::from_ymd_opt(2026, 2, 16).unwrap()));
    }

    #[test]
    fn test_vietnamese_holidays() {
        let days = get_month_calendar(2026, 2);
        let tet = days.iter().find(|d| d.solar_date == "2026-02-17").unwrap();
        assert!(tet.holidays.iter().any(|h| h.contains("Tết Nguyên Đán")));
    }
}
