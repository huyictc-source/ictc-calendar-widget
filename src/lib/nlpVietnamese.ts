export interface ParsedQuickItem {
  title: string;
  kind: 'event' | 'task';
  calendarType: 'solar' | 'lunar';
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  lunarDay?: number;
  lunarMonth?: number;
  priority: 'p1' | 'p2' | 'p3' | 'p4';
}

function fmtDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseVietnameseQuickAdd(
  rawInput: string,
  now: Date = new Date(),
): ParsedQuickItem {
  let text = rawInput.trim();
  const target = new Date(now.getTime());
  let time = '09:00';
  let calendarType: 'solar' | 'lunar' = 'solar';
  let lunarDay: number | undefined;
  let lunarMonth: number | undefined;
  let priority: 'p1' | 'p2' | 'p3' | 'p4' = 'p2';

  // Priority detection (Unicode-safe boundaries for Vietnamese)
  if (/(?:^|\s)(gấp|khẩn|p1|ưu tiên cao)(?=$|\s|[,.!])/i.test(text)) {
    priority = 'p1';
    text = text.replace(/(?:^|\s)(gấp|khẩn|p1|ưu tiên cao)(?=$|\s|[,.!])/gi, ' ');
  }

  // Task vs Event heuristic
  const isTask = /(?:^|\s)(nhắc việc|việc|nộp|gửi|làm|hoàn thành|kiểm tra|todo)(?=$|\s|[,.!])/i.test(text);

  // Lunar date: e.g., "15/4 âm", "15/04 âm lịch", or "rằm tháng 4"
  const ramMatch = text.match(/(?:^|\s)rằm\s+tháng\s*(\d{1,2})(?=$|\s|[,.!])/i);
  const lunarMatch = text.match(/(\d{1,2})[/-](\d{1,2})\s*(?:âm lịch|âm|al)(?=$|\s|[,.!])/i);
  if (ramMatch) {
    calendarType = 'lunar';
    lunarDay = 15;
    lunarMonth = Number(ramMatch[1]);
    text = text.replace(ramMatch[0], ' ');
  } else if (lunarMatch) {
    calendarType = 'lunar';
    lunarDay = Number(lunarMatch[1]);
    lunarMonth = Number(lunarMatch[2]);
    text = text.replace(lunarMatch[0], ' ');
  } else {
    // Solar date: e.g., "15/05" or "15/05/2027"
    const solarMatch = text.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/);
    if (solarMatch) {
      const d = Number(solarMatch[1]);
      const m = Number(solarMatch[2]);
      const y = solarMatch[3] ? Number(solarMatch[3]) : now.getFullYear();
      target.setFullYear(y, m - 1, d);
      text = text.replace(solarMatch[0], '');
    } else if (/\b(ngày mai|mai)\b/i.test(text)) {
      target.setDate(target.getDate() + 1);
      text = text.replace(/\b(ngày mai|mai)\b/gi, '');
    } else if (/\b(ngày kia|mốt)\b/i.test(text)) {
      target.setDate(target.getDate() + 2);
      text = text.replace(/\b(ngày kia|mốt)\b/gi, '');
    } else if (/\b(hôm nay)\b/i.test(text)) {
      text = text.replace(/\b(hôm nay)\b/gi, '');
    } else {
      const weekdayMatch = text.match(/\bthứ\s*([2-7])\b/i);
      if (weekdayMatch) {
        const wanted = Number(weekdayMatch[1]) - 1; // Mon=1..Sat=6
        const current = now.getDay() === 0 ? 7 : now.getDay();
        let diff = wanted - current;
        if (diff <= 0) diff += 7;
        target.setDate(target.getDate() + diff);
        text = text.replace(weekdayMatch[0], '');
      }
    }
  }

  // Time: e.g. "9h30", "14:30", "9h sáng", "3h chiều", "8h tối"
  const timeMatch = text.match(/\b(\d{1,2})(?:h|:)(\d{2})?\s*(sáng|trưa|chiều|tối)?\b/i);
  if (timeMatch) {
    let hour = Number(timeMatch[1]);
    const min = timeMatch[2] ? Number(timeMatch[2]) : 0;
    const period = (timeMatch[3] || '').toLowerCase();
    if ((period === 'chiều' || period === 'tối') && hour < 12) {
      hour += 12;
    }
    if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
      time = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
    text = text.replace(timeMatch[0], '');
  }

  const cleanTitle = text.replace(/\s+/g, ' ').replace(/^[-,:\s]+|[-,:\s]+$/g, '').trim();

  return {
    title: cleanTitle || rawInput.trim(),
    kind: isTask ? 'task' : 'event',
    calendarType,
    date: fmtDate(target),
    time,
    lunarDay,
    lunarMonth,
    priority,
  };
}
