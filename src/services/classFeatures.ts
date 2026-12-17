import { jsonBody, request, withRequestTimeout } from './http';

export type ServerNotice = { noticeId: number; classId: number; writerId: number; title: string; content: string; createdAt: string };
export type Attendance = { id: number; class_id: number; schedule_id: number; student_id: number; attendance_date: string; status: 'PRESENT' | 'ABSENT' | 'LATE' | 'NOT_CHECKED' };
export type AttendanceRow = { schedule_id: number; student_id: number; student_name: string; status: Attendance['status'] };
export type AttendanceStats = { student_id: number; present_count: number; absent_count: number; late_count: number };
function read<T>(path: string, token: string) {
  return withRequestTimeout(signal => request<T>(path, { signal }, token), 15000,
    () => new Error('수업 정보를 불러오는 데 시간이 걸리고 있어요. 다시 시도해주세요.'));
}
export const noticeApi = {
  list: (id: number, token: string) => read<ServerNotice[]>(`/api/class/notice/${id}`, token),
  create: (id: number, title: string, content: string, token: string) => request<number>(`/api/class/notice/${id}`, { method: 'POST', ...jsonBody({ title, content }) }, token),
  update: (id: number, noticeId: string, title: string, content: string, token: string) => request<void>(`/api/class/notice/${id}/${noticeId}`, { method: 'PATCH', ...jsonBody({ title, content }) }, token),
  remove: (id: number, noticeId: string, token: string) => request<void>(`/api/class/notice/${id}/${noticeId}`, { method: 'DELETE' }, token),
};
export const attendanceApi = {
  nfc: (tagToken: string, scheduleId: number, token: string) => withRequestTimeout(signal => request<Attendance>('/api/class/nfc/attendance', { method: 'POST', ...jsonBody({ token: tagToken, schedule_id: scheduleId }), signal }, token), 20000, () => new Error('출석 결과를 확인하지 못했어요. 출석 내역을 확인한 뒤 다시 시도해주세요.')),
  mine: (id: number, year: number, month: number, token: string) => read<Attendance[]>(`/api/class/attendance/${id}/me?year=${year}&month=${month}`, token),
  list: (id: number, date: string, token: string) => read<AttendanceRow[]>(`/api/class/attendance/${id}?date=${date}`, token),
  stats: (id: number, year: number, month: number, token: string) => read<AttendanceStats[]>(`/api/class/attendance/stats/${id}?year=${year}&month=${month}`, token),
  cancel: (id: number, scheduleId: number, token: string) => withRequestTimeout(signal => request<void>(`/api/class/attendance/${id}/${scheduleId}`, { method: 'DELETE', signal }, token), 20000, () => new Error('출석 취소 결과를 확인하지 못했어요. 출석 내역을 확인해주세요.')),
  set: (id: number, scheduleId: number, status: 'PRESENT' | 'ABSENT', token: string) => request<Attendance>(`/api/class/attendance/${id}/${scheduleId}`, { method: 'PATCH', ...jsonBody({ status }) }, token),
};
