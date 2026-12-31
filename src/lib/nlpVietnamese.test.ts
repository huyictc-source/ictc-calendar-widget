import { describe, expect, it } from 'vitest';
import { parseVietnameseQuickAdd } from './nlpVietnamese';

describe('parseVietnameseQuickAdd', () => {
  const ref = new Date('2026-12-31T08:00:00+07:00');

  it('parses relative day and morning time', () => {
    const res = parseVietnameseQuickAdd('Họp giao ban ICTC 9h sáng mai', ref);
    expect(res.title).toBe('Họp giao ban ICTC');
    expect(res.kind).toBe('event');
    expect(res.calendarType).toBe('solar');
    expect(res.date).toBe('2027-01-01');
    expect(res.time).toBe('09:00');
  });

  it('parses afternoon time and task intent with urgent priority', () => {
    const res = parseVietnameseQuickAdd('Nộp báo cáo tuần 3h30 chiều hôm nay gấp', ref);
    expect(res.kind).toBe('task');
    expect(res.time).toBe('15:30');
    expect(res.priority).toBe('p1');
    expect(res.date).toBe('2026-12-31');
  });

  it('parses Vietnamese lunar date and rằm tháng', () => {
    const res = parseVietnameseQuickAdd('Cúng rằm 15/4 âm', ref);
    expect(res.title).toBe('Cúng rằm');
    expect(res.calendarType).toBe('lunar');
    expect(res.lunarDay).toBe(15);
    expect(res.lunarMonth).toBe(4);

    const ram = parseVietnameseQuickAdd('Lễ rằm tháng 7 ưu tiên cao', ref);
    expect(ram.calendarType).toBe('lunar');
    expect(ram.lunarDay).toBe(15);
    expect(ram.lunarMonth).toBe(7);
    expect(ram.priority).toBe('p1');
  });
});
