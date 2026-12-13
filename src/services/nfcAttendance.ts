import dayjs from 'dayjs';
import { parseServerDate, type Schedule } from './schedule';

export type NfcAttendanceChoice = { key: string; scheduleId: number; label: string };

// The schedule list is the authority for attendance IDs, including newly
// created makeup sessions. Makeup requests still reference the original ID.
export function nfcAttendanceChoices(schedules: Schedule[], classId: number, studentId: number, now = new Date()): NfcAttendanceChoice[] {
  const day = dayjs(now);
  return schedules.flatMap(schedule => {
    if (schedule.classId !== classId || schedule.studentId !== studentId || !Number.isSafeInteger(schedule.scheduleId) || schedule.scheduleId <= 0) return [];
    const start = parseServerDate(schedule.startTime);
    const end = parseServerDate(schedule.endTime);
    if (!start.isValid() || !end.isValid() || !end.isAfter(start)) return [];
    // Include the next day only when its attendance window has already opened.
    const relevant = start.isSame(day, 'day') || end.isSame(day, 'day') || (start.isSame(day.add(1, 'day'), 'day') && !day.isBefore(start.subtract(10, 'minute')));
    if (!relevant) return [];
    const endLabel = start.isSame(end, 'day') ? end.format('HH:mm') : end.format('M월 D일 HH:mm');
    return [{ key: `schedule-${schedule.scheduleId}`, scheduleId: schedule.scheduleId, label: `수업 · ${start.format('M월 D일 HH:mm')} ~ ${endLabel}`, sort: start.valueOf() }];
  }).sort((a, b) => a.sort - b.sort).map(({ key, scheduleId, label }) => ({ key, scheduleId, label }));
}
