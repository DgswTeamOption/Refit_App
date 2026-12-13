import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSession } from '../auth/Session';
import { makeupApi, type Availability, type Makeup } from '../services/makeup';
import { scheduleApi, type Schedule } from '../services/schedule';
import { DateTimeField } from './DateTimeField';

export function ServerMakeup({ classId, teacher, settings, students = [] }: { classId: number; teacher: boolean; settings: boolean; students?: { id: number; name: string }[] }) {
  const { session } = useSession();
  const token = session?.accessToken;
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [slots, setSlots] = useState<Availability[]>([]);
  const [requests, setRequests] = useState<Makeup[]>([]);
  const [scheduleId, setScheduleId] = useState<number>();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [capacity, setCapacity] = useState('1');
  const [editing, setEditing] = useState<Availability | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const loadingVersion = useRef(0);
  const submitting = useRef(false);
  const focused = useRef(false);
  const load = useCallback(async () => {
    if (!token) return;
    const version = ++loadingVersion.current;
    setLoading(true);
    try {
      const [nextSchedules, nextRequests] = await Promise.all([scheduleApi.list(classId, token), makeupApi.list(classId, token)]);
      if (!Array.isArray(nextSchedules) || !Array.isArray(nextRequests)) throw new Error('보강 정보를 확인할 수 없어요.');
      const responses = teacher ? [await makeupApi.slots(classId, token)] : await Promise.all(nextSchedules.map(schedule => makeupApi.slots(classId, token, schedule.scheduleId)));
      if (!responses.every(Array.isArray)) throw new Error('가능 시간을 확인할 수 없어요.');
      const nextSlots = responses.flatMap(items => items ?? []);
      if (version !== loadingVersion.current) return;
      setSchedules(nextSchedules); setRequests(teacher ? nextRequests : nextRequests.filter(item => item.student_id === session?.user.id));
      setSlots(Array.from(new Map(nextSlots.map(slot => [slot.id, slot])).values())); setError('');
    } catch (e) { if (version === loadingVersion.current) setError(e instanceof Error ? e.message : '보강 정보를 불러오지 못했어요.'); }
    finally { if (version === loadingVersion.current) setLoading(false); }
  }, [classId, token, teacher, session?.user.id]);
  useFocusEffect(useCallback(() => { focused.current = true; setBusy(submitting.current); void load(); return () => { focused.current = false; loadingVersion.current += 1; }; }, [load]));
  async function run(operation: () => Promise<unknown>, success?: { title: string; message?: string }) {
    if (submitting.current) return;
    submitting.current = true;
    loadingVersion.current += 1;
    setBusy(true);
    try { await operation(); if (focused.current) { setEditing(null); if (success) Alert.alert(success.title, success.message); await load(); } }
    catch (e) { if (focused.current) { setLoading(false); Alert.alert('처리 실패', e instanceof Error ? e.message : '다시 시도해주세요.'); } }
    finally { submitting.current = false; if (focused.current) setBusy(false); }
  }
  const status = ['승인 대기', '승인', '거절', '취소'];
  const nameOf = (id: number) => students.find(student => student.id === id)?.name ?? (id === session?.user.id ? session.user.name : `학생 #${id}`);
  return <View style={styles.container}>
    {!!error && <Pressable onPress={() => void load()}><Text style={styles.error}>{error} · 다시 시도</Text></Pressable>}
    {loading && <Text accessibilityLiveRegion="polite" style={styles.label}>보강 정보를 불러오는 중이에요.</Text>}
    {teacher && settings && <>
      <Text style={styles.title}>{editing ? '가능 시간 수정' : '가능 시간 등록'}</Text>
      {!editing && <><Text style={styles.label}>수업 회차 선택</Text>{schedules.map(item => <ActionButton key={item.scheduleId} busy={busy} label={`${item.startTime} · ${nameOf(item.studentId)}${scheduleId === item.scheduleId ? ' ✓' : ''}`} onPress={() => setScheduleId(item.scheduleId)} />)}</>}
      {(!editing || editing.can_change_time) && <><Text style={styles.label}>보강 날짜</Text><DateTimeField mode="date" value={date} onChange={setDate} /><Text style={styles.label}>보강 시간</Text><DateTimeField mode="time" value={time} onChange={setTime} /></>}
      <Text style={styles.label}>정원{editing ? ` (최소 ${editing.min_capacity})` : ''}</Text><TextInput style={styles.input} keyboardType="number-pad" value={capacity} onChangeText={setCapacity} accessibilityLabel="정원" />
      <ActionButton label="저장" busy={busy} onPress={() => { const count = Number(capacity); if (!Number.isInteger(count) || count < 1 || (editing && count < editing.min_capacity)) return Alert.alert('정원을 확인해주세요.'); if ((!editing || editing.can_change_time) && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time))) return Alert.alert('날짜와 시간을 선택해주세요.'); if (!editing && !scheduleId) return Alert.alert('수업 회차를 선택해주세요.'); const nextTime = `${date}T${time}:00`; void run(() => editing ? makeupApi.updateSlot(editing.id, { capacity: count, ...(editing.can_change_time ? { makeup_time: nextTime } : {}) }, token!) : makeupApi.createSlot(classId, scheduleId!, nextTime, count, token!)); }} />
      {editing && <ActionButton label="수정 취소" busy={busy} onPress={() => setEditing(null)} />}
    </>}
    {(!teacher || settings) && <><Text style={styles.title}>보강 가능 시간</Text>{!loading && !error && !slots.length && <Text style={styles.label}>등록된 시간이 없어요.</Text>}{slots.map(slot => <View key={slot.id} style={styles.card}><Text>{slot.makeup_time.replace('T', ' ').slice(0, 16)} · 회차 #{slot.schedule_id}</Text><Text style={styles.label}>신청 {slot.applied_count}/{slot.capacity} · {slot.is_full ? '마감' : `잔여 ${slot.remaining_capacity}명`}</Text>{teacher ? <>{!!slot.lock_reason && <Text style={styles.label}>{slot.lock_reason}</Text>}<ActionButton label="수정" busy={busy} onPress={() => { setEditing(slot); setDate(slot.makeup_time.slice(0, 10)); setTime(slot.makeup_time.slice(11, 16)); setCapacity(String(slot.capacity)); }} /><ActionButton label="삭제" busy={busy} disabled={!slot.can_delete} onPress={() => Alert.alert('가능 시간을 삭제할까요?', '', [{ text: '취소' }, { text: '삭제', style: 'destructive', onPress: () => void run(() => makeupApi.removeSlot(slot.id, token!)) }])} /></> : <ActionButton label="신청" busy={busy} disabled={slot.is_full} onPress={() => void run(() => makeupApi.apply(classId, slot.schedule_id, slot.makeup_time, token!), { title: '보강 신청 완료', message: '신청이 접수됐어요. 선생님의 승인을 기다려주세요.' })} />}</View>)}</>}
    {!settings && <><Text style={styles.title}>보강 신청 내역</Text>{!loading && !error && !requests.length && <Text style={styles.label}>신청 내역이 없어요.</Text>}{requests.map(item => <View key={item.id} style={styles.card}><Text>{nameOf(item.student_id)} · {item.makeup_time.replace('T', ' ').slice(0, 16)}</Text><Text style={styles.label}>{status[item.approval_status] ?? '상태 확인 필요'}</Text>{item.approval_status === 0 && (teacher ? <><ActionButton label="승인" busy={busy} onPress={() => void run(() => makeupApi.approve(item.id, 1, token!), { title: '보강 승인 완료', message: '보강 일정이 생성돼요. 일정 목록을 확인해주세요.' })} /><ActionButton label="거절" busy={busy} onPress={() => void run(() => makeupApi.approve(item.id, 2, token!), { title: '보강 신청을 거절했어요.' })} /></> : <ActionButton label="신청 취소" busy={busy} onPress={() => void run(() => makeupApi.cancel(item.id, token!), { title: '보강 신청을 취소했어요.' })} />)}</View>)}</>}
  </View>;
}
function ActionButton({ label, onPress, busy, disabled = false }: { label: string; onPress: () => void; busy: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled || busy} onPress={onPress} style={[styles.button, (disabled || busy) && styles.disabled]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
}
const styles = StyleSheet.create({ container: { padding: 20 }, title: { fontSize: 16, fontWeight: '700', marginVertical: 16 }, label: { color: '#666', marginVertical: 7 }, card: { padding: 14, marginVertical: 6, borderColor: '#ddd', borderWidth: 1, borderRadius: 8 }, button: { backgroundColor: '#0099ff', padding: 10, borderRadius: 8, marginVertical: 4, alignItems: 'center' }, disabled: { opacity: 0.45 }, buttonText: { color: '#fff', fontWeight: '700' }, input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 10 }, error: { color: '#d33' } });
