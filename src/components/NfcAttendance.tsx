import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Alert, AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSession } from '../auth/Session';
import { attendanceApi, type Attendance } from '../services/classFeatures';
import { readAttendanceToken } from '../services/nfc';
import { completedAttendanceIds, isNfcAttendanceAvailable, nfcAttendanceChoices, type NfcAttendanceChoice } from '../services/nfcAttendance';
import { parseServerDate, scheduleApi, validateScheduleList, type Schedule } from '../services/schedule';

async function loadAvailability(classId: number, studentId: number, token: string): Promise<{ schedules: Schedule[]; attendance: Attendance[] }> {
  const schedules = validateScheduleList(await scheduleApi.list(classId, token), classId);
  const now = new Date();
  const months = new Set([`${now.getFullYear()}-${now.getMonth() + 1}`]);
  for (const schedule of schedules) {
    const start = parseServerDate(schedule.startTime);
    const end = parseServerDate(schedule.endTime);
    if (schedule.classId === classId && schedule.studentId === studentId && start.isValid() && end.isValid()
      && start.valueOf() <= now.getTime() + 86400000 && end.valueOf() >= now.getTime() - 86400000) {
      const [year, month] = schedule.startTime.slice(0, 7).split('-').map(Number);
      months.add(`${year}-${month}`);
    }
  }
  const pages = await Promise.all([...months].map(month => {
    const [year, number] = month.split('-').map(Number);
    return attendanceApi.mine(classId, year, number, token);
  }));
  if (!pages.every(Array.isArray)) throw new Error('출석 내역을 확인하지 못했어요. 다시 시도해주세요.');
  return { schedules, attendance: pages.flatMap(page => page ?? []).filter(item => item && item.class_id === classId && item.student_id === studentId) };
}

export function NfcAttendance({ classId, confirmedAttendance = [], onComplete, onCancelAttendance }: { classId: number; confirmedAttendance?: Attendance[]; onComplete?: (result?: Attendance) => void; onCancelAttendance?: (scheduleId: string) => Promise<void> }) {
  const { session } = useSession();
  const [items, setItems] = useState<NfcAttendanceChoice[]>([]);
  const [open, setOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  const [availabilityError, setAvailabilityError] = useState('');
  const [availability, setAvailability] = useState<{ token: string; studentId: number; classId: number; schedules: Schedule[]; attendance: Attendance[] } | null>(null);
  const working = useRef(false);
  const activeScan = useRef<AbortController | null>(null);
  const focused = useRef(false);
  const availabilitySequence = useRef(0);
  const token = session?.accessToken;
  const studentId = session?.user.id;
  const refreshAvailability = useCallback(async () => {
    if (!token || !studentId) return;
    const sequence = ++availabilitySequence.current;
    try {
      const result = await loadAvailability(classId, studentId, token);
      if (focused.current && sequence === availabilitySequence.current) { setAvailability({ token, studentId, classId, ...result }); setAvailabilityError(''); }
    } catch {
      if (focused.current && sequence === availabilitySequence.current) { setAvailability(null); setAvailabilityError('일정 또는 출석 내역을 불러오지 못했어요.'); }
    }
  }, [classId, token, studentId]);
  useFocusEffect(useCallback(() => { focused.current = true; setBusy(working.current); if (!working.current) setScanning(false); return () => { focused.current = false; activeScan.current?.abort(); }; }, []));
  useFocusEffect(useCallback(() => {
    setClock(Date.now());
    void refreshAvailability();
    const timer = setInterval(() => setClock(Date.now()), 1000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') { setClock(Date.now()); void refreshAvailability(); }
    });
    return () => { availabilitySequence.current++; clearInterval(timer); subscription.remove(); };
  }, [refreshAvailability]));
  const completed = completedAttendanceIds([...(availability?.attendance ?? []), ...confirmedAttendance], classId, studentId ?? 0);
  const available = !!token && !!studentId && availability?.token === token && availability.studentId === studentId && availability.classId === classId
    && isNfcAttendanceAvailable(availability.schedules, classId, studentId, new Date(clock), completed);

  const completedChoices = availability && studentId ? nfcAttendanceChoices(availability.schedules, classId, studentId, new Date(clock)).filter(choice => completed.has(choice.scheduleId)) : [];

  async function cancelAttendance(item: NfcAttendanceChoice) {
    if (!onCancelAttendance || working.current) return;
    working.current = true; setBusy(true); setCancelOpen(false);
    try {
      await onCancelAttendance(String(item.scheduleId));
      if (focused.current) {
        setAvailability(previous => previous ? { ...previous, attendance: previous.attendance.filter(record => record.schedule_id !== item.scheduleId) } : previous);
        Alert.alert('출석 취소 완료', '출석 가능 시간에는 NFC로 다시 출석할 수 있어요.');
      }
    } catch (error) {
      if (focused.current) Alert.alert('출석 취소 실패', error instanceof Error ? error.message : '다시 시도해주세요.');
    } finally {
      working.current = false;
      if (focused.current) { setBusy(false); void refreshAvailability(); }
    }
  }
  function confirmCancel(item: NfcAttendanceChoice) {
    setCancelOpen(false);
    Alert.alert('출석을 취소할까요?', item.label, [
      { text: '돌아가기', style: 'cancel' },
      { text: '출석 취소', style: 'destructive', onPress: () => void cancelAttendance(item) },
    ]);
  }

  async function show() {
    if (!session || working.current) return;
    working.current = true; setBusy(true);
    const sequence = ++availabilitySequence.current;
    let only: NfcAttendanceChoice | undefined;
    try {
      const result = await loadAvailability(classId, session.user.id, session.accessToken);
      if (!focused.current) return;
      if (sequence === availabilitySequence.current) setAvailability({ token: session.accessToken, studentId: session.user.id, classId, ...result });
      setClock(Date.now());
      const done = completedAttendanceIds([...result.attendance, ...confirmedAttendance], classId, session.user.id);
      const allChoices = nfcAttendanceChoices(result.schedules, classId, session.user.id);
      const eligible = new Set(result.schedules.filter(schedule => isNfcAttendanceAvailable([schedule], classId, session.user.id)).map(schedule => schedule.scheduleId));
      const choices = allChoices.filter(choice => eligible.has(choice.scheduleId) && !done.has(choice.scheduleId));
      if (!choices.length) {
        if (allChoices.length) return Alert.alert('출석을 완료했어요', '오늘 일정의 출석 내역을 확인해주세요.');
        return Alert.alert('오늘 출석할 일정이 없어요', '정규 수업 또는 승인된 보강 일정을 확인해주세요.');
      }
      if (choices.length === 1) only = choices[0];
      else {
        setItems(choices);
        setOpen(true);
      }
    } catch (e) { if (focused.current) { if (sequence === availabilitySequence.current) setAvailability(null); Alert.alert('일정 조회 실패', e instanceof Error ? e.message : '다시 시도해주세요.'); } }
    finally { working.current = false; if (focused.current) setBusy(false); }
    // After finally, so scan() sees the lock released.
    if (only && focused.current) await scan(only);
  }

  async function scan(item: NfcAttendanceChoice) {
    if (!session || working.current) return;
    working.current = true; setOpen(false); setBusy(true);
    const controller = new AbortController();
    activeScan.current = controller;
    setScanning(true);
    let submitted = false;
    let notified = false;
    try {
      const tagToken = await readAttendanceToken(controller.signal);
      if (controller.signal.aborted || !focused.current) return;
      setScanning(false);
      submitted = true;
      const result = await attendanceApi.nfc(tagToken, item.scheduleId, session.accessToken);
      if (!result || !Number.isSafeInteger(result.id) || result.id <= 0 || result.class_id !== classId || result.schedule_id !== item.scheduleId || result.student_id !== session.user.id || typeof result.attendance_date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(result.attendance_date) || (result.status !== 'PRESENT' && result.status !== 'LATE')) throw new Error('출석 결과를 확인하지 못했어요. 출석 내역을 확인해주세요.');
      if (focused.current) { setAvailability(previous => previous ? { ...previous, attendance: [...previous.attendance.filter(record => record.schedule_id !== result.schedule_id), result] } : previous); onComplete?.(result); notified = true; Alert.alert(result.status === 'LATE' ? '지각 처리 완료' : '출석 완료', `${item.label}\n상태: ${result.status === 'LATE' ? '지각' : '출석'}`); }
    } catch (e) { if (!controller.signal.aborted && focused.current) Alert.alert('NFC 출석 실패', e instanceof Error ? e.message : '다시 시도해주세요.', [{ text: '닫기', style: 'cancel' }, { text: '다시 시도', onPress: () => void show() }]); }
    finally { if (submitted) { if (!notified) onComplete?.(); if (focused.current) void refreshAvailability(); } if (activeScan.current === controller) activeScan.current = null; working.current = false; if (focused.current) { setScanning(false); setBusy(false); } }
  }

  return <>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !available, busy }} disabled={busy || !available} onPress={show} style={[styles.button, available && !busy && styles.availableButton]}><Text style={[styles.buttonText, available && !busy && styles.availableButtonText]}>{busy ? '처리 중...' : 'NFC 태그하기'}</Text></Pressable>
    {!!completedChoices.length && !!onCancelAttendance && <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => completedChoices.length === 1 ? confirmCancel(completedChoices[0]) : setCancelOpen(true)} style={[styles.button, styles.availableButton]}><Text style={[styles.buttonText, styles.availableButtonText]}>출석 취소</Text></Pressable>}
    <Modal transparent visible={cancelOpen} onRequestClose={() => setCancelOpen(false)}><View style={styles.overlay}><View style={styles.dialog}><Text style={styles.title}>취소할 출석을 선택해주세요</Text><ScrollView style={styles.options}>{completedChoices.map(item => <Pressable accessibilityRole="button" key={item.key} style={styles.option} onPress={() => confirmCancel(item)}><Text>{item.label}</Text></Pressable>)}</ScrollView><Pressable accessibilityRole="button" onPress={() => setCancelOpen(false)}><Text style={styles.cancel}>닫기</Text></Pressable></View></View></Modal>
    {!!availabilityError && <Pressable accessibilityRole="button" onPress={() => void refreshAvailability()}><Text style={styles.retry}>{availabilityError} 다시 시도</Text></Pressable>}
    <Text style={styles.notice}>출석은 수업 시작 1시간 전부터 시작 1시간 후까지 가능해요. 시작 10분 후부터는 지각으로 처리돼요.</Text>
    <Modal transparent visible={open} onRequestClose={() => setOpen(false)}><View style={styles.overlay}><View style={styles.dialog}><Text style={styles.title}>출석할 수업을 선택해주세요</Text><Text style={styles.notice}>정규 수업과 보강 시간을 확인한 뒤 선택해주세요.</Text><ScrollView style={styles.options}>{items.map(item => <Pressable accessibilityRole="button" key={item.key} style={styles.option} onPress={() => void scan(item)}><Text>{item.label}</Text></Pressable>)}</ScrollView><Pressable accessibilityRole="button" onPress={() => setOpen(false)}><Text style={styles.cancel}>취소</Text></Pressable></View></View></Modal>
    {Platform.OS === 'android' && <Modal transparent visible={scanning} onRequestClose={() => activeScan.current?.abort()}><View style={styles.overlay}><View style={styles.dialog}><ActivityIndicator size="large" color="#0099ff" /><Text style={styles.scanTitle}>출석 태그를 대주세요</Text><Text style={styles.notice}>휴대폰 뒷면을 태그에 가까이 대고 잠시 유지해주세요.</Text><Pressable accessibilityRole="button" onPress={() => activeScan.current?.abort()}><Text style={styles.cancel}>취소</Text></Pressable></View></View></Modal>}
  </>;
}
const styles = StyleSheet.create({ retry: { color: '#d33', fontSize: 12, marginTop: 10 }, button: { marginTop: 8, height: 42, borderRadius: 8, backgroundColor: '#f1f1f1', justifyContent: 'center', alignItems: 'center' }, availableButton: { backgroundColor: '#0099ff' }, buttonText: { color: '#555', fontWeight: '700' }, availableButtonText: { color: '#fff' }, overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#0006' }, dialog: { padding: 20, borderRadius: 12, backgroundColor: '#fff' }, title: { fontWeight: '700', fontSize: 16 }, scanTitle: { fontWeight: '700', fontSize: 16, marginTop: 16, textAlign: 'center' }, notice: { color: '#777', marginTop: 10, lineHeight: 20 }, options: { maxHeight: 300 }, option: { paddingVertical: 14 }, cancel: { color: '#777', paddingTop: 8 } });
