import dayjs from 'dayjs';
import { parseServerDate, type Schedule } from './schedule';
import type { Attendance } from './classFeatures';

export type NfcAttendanceChoice = { key: string; scheduleId: number; label: string };

export function completedAttendanceIds(attendance: Attendance[], classId: number, studentId: number): Set<number> {
  return new Set(attendance.filter(item => item.class_id === classId && item.student_id === studentId && (item.status === 'PRESENT' || item.status === 'LATE')).map(item => item.schedule_id));
}

export function mergeAttendance(server: Attendance[], confirmed: Attendance[]): Attendance[] {
  const items = new Map(server.map(item => [`${item.class_id}:${item.student_id}:${item.schedule_id}`, item]));
  for (const item of confirmed) items.set(`${item.class_id}:${item.student_id}:${item.schedule_id}`, item);
  return Array.from(items.values());
}

export function isNfcAttendanceAvailable(schedules: Schedule[], classId: number, studentId: number, now = new Date(), completed: ReadonlySet<number> = new Set()): boolean {
  const current = dayjs(now);
  if (!current.isValid()) return false;
  return schedules.some(schedule => {
    if (schedule.classId !== classId || schedule.studentId !== studentId || !Number.isSafeInteger(schedule.scheduleId) || schedule.scheduleId <= 0 || completed.has(schedule.scheduleId)) return false;
    const start = parseServerDate(schedule.startTime);
    const end = parseServerDate(schedule.endTime);
    return start.isValid() && end.isValid() && end.isAfter(start)
      && !current.isBefore(start.subtract(60, 'minute')) && !current.isAfter(start.add(60, 'minute'));
  });
}

// The schedule list is the authority for attendance IDs, including newly
// created makeup sessions. Makeup requests still reference the original ID.
export function nfcAttendanceChoices(schedules: Schedule[], classId: number, studentId: number, now = new Date()): NfcAttendanceChoice[] {
  const day = dayjs(now);
  return schedules.flatMap(schedule => {
    if (schedule.classId !== classId || schedule.studentId !== studentId || !Number.isSafeInteger(schedule.scheduleId) || schedule.scheduleId <= 0) return [];
    const start = parseServerDate(schedule.startTime);
    const end = parseServerDate(schedule.endTime);
    if (!start.isValid() || !end.isValid() || !end.isAfter(start)) return [];
    // Include adjacent-day sessions while their attendance window is open.
    const inWindow = !day.isBefore(start.subtract(60, 'minute')) && !day.isAfter(start.add(60, 'minute'));
    const relevant = start.isSame(day, 'day') || end.isSame(day, 'day') || inWindow;
    if (!relevant) return [];
    const endLabel = start.isSame(end, 'day') ? end.format('HH:mm') : end.format('M월 D일 HH:mm');
    return [{ key: `schedule-${schedule.scheduleId}`, scheduleId: schedule.scheduleId, label: `수업 · ${start.format('M월 D일 HH:mm')} ~ ${endLabel}`, sort: start.valueOf() }];
  }).sort((a, b) => a.sort - b.sort).map(({ key, scheduleId, label }) => ({ key, scheduleId, label }));
}
