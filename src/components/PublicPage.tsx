import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../auth/Session';

type Page = 'about' | 'faq' | 'terms' | 'privacy';
const titles: Record<Page, string> = { about: '서비스 소개', faq: 'FAQ', terms: '이용약관', privacy: '개인정보 처리방침' };
const questions = [
  { question: '리핏은 누가 쓸 수 있나요?', answer: '학원 선생님과 학생 모두 사용할 수 있어요. 가입 시 역할(학생/선생님)을 선택하면 그에 맞는 화면이 제공돼요.' },
  { question: '수업 참여는 어떻게 하나요?', answer: '선생님이 만든 수업의 고유 코드를 입력하면 바로 참여할 수 있어요.' },
  { question: '보강 신청은 어떻게 하나요?', answer: '결석 사유를 작성하고 희망 보강 날짜를 선택하면 선생님에게 전달돼요. 승인되면 알림으로 바로 알려드려요.' },
  { question: '신청한 보강을 취소할 수 있나요?', answer: '네, 신청 목록에서 승인 전까지 취소할 수 있어요.' },
  { question: '출석 / 보강 기록은 어디서 확인하나요?', answer: '학생은 수업 현황에서, 선생님은 학생별 통계에서 남은 수업 · 보강 일수를 확인할 수 있어요.' },
];

const terms = [
  ['제1조(목적)', '이 약관은 Option이 제공하는 서비스 Refit(이하 "서비스")의 이용과 관련하여 Option과 이용자 간의 권리·의무 및 책임사항을 정하는 것을 목적으로 합니다.'],
  ['제2조(정의)', '1. "서비스"란 Option이 제공하는 학원 보강 일정 관리 서비스(Refit)를 말합니다.\n2. "이용자"란 이 약관에 따라 서비스를 이용하는 학생 및 선생님을 말합니다.\n3. "회원"이란 서비스에 가입하여 계정을 생성한 이용자를 말합니다.'],
  ['제3조(약관의 효력 및 변경)', '1. 이 약관은 서비스 화면 또는 연결 화면에 게시함으로써 효력이 발생합니다.\n2. Option은 필요한 경우 관련 법령을 위반하지 않는 범위에서 약관을 변경할 수 있으며, 변경 시 사전에 공지합니다.'],
  ['제4조(회원가입)', '1. 이용자는 이메일 로그인으로 회원가입을 할 수 있습니다.\n2. Option은 타인의 정보를 도용하거나 허위 정보를 기재한 경우 가입을 제한하거나 취소할 수 있습니다.'],
  ['제5조(서비스의 제공 및 변경)', '1. Option은 수업·출결 관리, 보강 신청 및 승인, 캘린더, 알림 등의 기능을 제공합니다.\n2. 서비스 내용은 운영상 필요에 따라 변경될 수 있으며, 이용자에게 중요한 변경 사항은 사전에 안내합니다.'],
  ['제6조(이용자의 의무)', '1. 이용자는 본인의 계정 정보를 안전하게 관리하고 타인에게 공유해서는 안 됩니다.\n2. 이용자는 출결·보강 관련 정보를 사실대로 입력해야 하며, 서비스를 본래 목적 외로 사용해서는 안 됩니다.'],
  ['제7조(Option의 의무)', '1. Option은 지속적이고 안정적인 서비스 제공을 위해 노력합니다.\n2. Option은 관련 법령에 따라 이용자의 개인정보를 안전하게 보호합니다.'],
  ['제8조(계약 해지 및 이용제한)', '1. 이용자는 언제든지 서비스 내 기능을 통해 탈퇴(회원 탈퇴)를 요청할 수 있습니다.\n2. Option은 이용자가 이 약관을 위반한 경우 사전 통지 후 서비스 이용을 제한하거나 이용계약을 해지할 수 있습니다.'],
  ['제9조(책임 제한)', 'Option은 천재지변, 통신장애 등 Option이 통제할 수 없는 사유로 발생한 서비스 장애나 손해에 대해서는 책임을 지지 않습니다.'],
  ['제10조(분쟁해결)', '이 약관과 관련하여 Option과 이용자 사이에 분쟁이 발생한 경우 상호 협의를 통해 해결합니다.'],
];
const privacy = [
  ['', 'Option은 이용자의 개인정보를 중요시하며, 「개인정보 보호법」 등 관련 법령을 준수합니다. 회사는 개인정보처리방침을 통해 이용자가 제공하는 개인정보가 어떤 목적과 방식으로 이용되며, 개인정보 보호를 위해 어떤 조치가 취해지고 있는지 알려드립니다.'],
  ['제1조(수집하는 개인정보 항목 및 수집 방법)', '회사는 회원가입 및 서비스 제공을 위해 아래와 같은 개인정보를 수집합니다.\n\n필수 항목\n• 이메일, 비밀번호, 이름, 생년월일, 역할(학생/선생님)\n• 구글 소셜로그인 이용 시: 구글 계정 정보(이메일, 이름)\n\n서비스 이용 과정에서 수집되는 항목\n• 프로필 사진\n• 수업·출결·보강 관련 정보(참여 수업, 출석/결석 여부, 보강 신청·승인 내역)\n• 공지사항 및 메모 내용\n• 알림 수신 내역\n수집 방법: 회원가입 시, 서비스 이용 과정에서 자동 수집(접속 로그, 이용 기록)'],
  ['제2조(개인정보의 수집 및 이용 목적)', '1. 회원 식별 및 가입 의사 확인, 회원 관리(이메일 인증, 계정 찾기 등)\n2. 수업·출결·보강 일정 조율 및 관리\n3. 공지사항 전달 및 알림 발송\n4. 서비스 부정 이용 방지 및 문의 대응'],
  ['제3조(개인정보의 보유 및 이용 기간)', '회원 탈퇴 시 개인정보는 지체 없이 파기하는 것을 원칙으로 합니다.'],
  ['제4조(개인정보의 제3자 제공)', '이용자의 개인정보를 원칙적으로 외부에 제공하지 않습니다.'],
  ['제5조(개인정보 처리의 위탁)', '회사는 서비스 운영을 위해 필요한 범위에서 개인정보 처리 업무의 일부를 외부 업체(예: 서버·호스팅 업체)에 위탁할 수 있으며, 위탁 시 관련 법에 따라 필요한 사항을 규정합니다.'],
  ['제6조(이용자 및 법정대리인의 권리와 행사 방법)', '1. 이용자는 언제든지 자신의 개인정보를 조회하거나 수정할 수 있으며, 회원 탈퇴를 통해 개인정보의 삭제를 요청할 수 있습니다.\n2. 이용자가 미성년자인 경우, 법정대리인은 아동의 개인정보에 대한 열람, 정정, 삭제를 요청할 수 있습니다.\n3. 개인정보 관련 문의는 제8조의 개인정보 보호책임자에게 요청할 수 있습니다.'],
  ['제7조(개인정보의 파기 절차 및 방법)', '1. Option은 개인정보 보유기간이 경과하거나 처리 목적이 달성된 경우 해당 개인정보를 파기합니다.\n2. 전자적 파일 형태의 정보는 복구할 수 없는 방법으로 영구 삭제하며, 종이 문서는 분쇄하거나 소각합니다.'],
  ['제8조(개인정보 보호책임자)', 'Option은 개인정보 처리에 관한 업무를 총괄하고 이용자의 불만 처리 및 피해 구제를 위해 개인정보 보호책임자를 지정하고 있습니다.\n• 담당자: 권아인\n• 문의처: teamoption8@gmail.com'],
  ['제9조(개인정보의 안전성 확보 조치)', 'Option은 개인정보의 안전성 확보를 위해 아래와 같은 조치를 취하고 있습니다.\n1. 인증코드(이메일 인증 등)를 통한 본인 확인\n2. 접근 권한의 제한(선생님/학생 역할별 접근 범위 구분)\n3. 개인정보 취급자의 최소화 및 교육'],
  ['제10조(정책 변경에 관한 사항)', '이 개인정보처리방침은 법령·정책 또는 보안기술의 변경에 따라 내용이 추가·삭제 및 수정될 수 있으며, 변경 시 서비스 내 공지사항을 통해 사전 고지합니다.'],
];

export function PublicPage({ page }: { page: Page }) {
  const { session, localUser } = useSession();
  const [expandedQuestion, setExpandedQuestion] = useState<string | null>(null);
  return <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
    <View style={styles.header}>
      <Pressable accessibilityRole="link" accessibilityLabel={session || localUser ? "내 정보로 돌아가기" : "로그인으로 이동"} onPress={() => session || localUser ? router.replace('/profile') : router.replace('/')}><Image source={require('../../assets/figma/logo.svg')} style={styles.logo} contentFit="contain" /></Pressable>
      <View style={styles.headerActions}>{session || localUser ? <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/profile')} accessibilityRole="button"><Text style={styles.login}>뒤로</Text></Pressable> : <><Pressable onPress={() => router.replace('/')} accessibilityRole="link"><Text style={styles.login}>로그인</Text></Pressable><Pressable onPress={() => router.replace('/signup')} style={styles.signup} accessibilityRole="link"><Text style={styles.signupText}>회원가입</Text></Pressable></>}</View>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Text style={styles.title}>{titles[page]}</Text>
      {page === 'about' ? <>
        <Text style={styles.tagline}>보강 관리, 더 간편하게</Text>
        <Text style={styles.description}>수업 일정과 결석, 보강을 한 곳에서 관리해요.</Text>
        <View style={styles.card}><Image source={require('../../assets/figma/service-card.svg')} style={StyleSheet.absoluteFill} contentFit="fill" /><Text style={styles.cardTitle}>수업별 일정 관리</Text><Text style={styles.cardSubtitle}>출석과 보강 현황을 한눈에 확인</Text><Text style={styles.cardBody}>학생과 선생님이 함께 쓰는 보강 관리</Text></View>
      </> : page === 'faq' ? <>
        <Text style={styles.faqHeading}>자주 묻는 질문</Text>
        {questions.map(item => <View key={item.question} style={styles.faqItem}><Pressable accessibilityRole="button" accessibilityState={{ expanded: expandedQuestion === item.question }} onPress={() => setExpandedQuestion(current => current === item.question ? null : item.question)} style={styles.question}><Image source={require('../../assets/figma/faq-item.svg')} style={StyleSheet.absoluteFill} contentFit="fill" /><Text style={styles.questionText}>{item.question}</Text><Text style={styles.chevron}>{expandedQuestion === item.question ? '⌃' : '⌄'}</Text></Pressable>{expandedQuestion === item.question && <View style={styles.answer}><Text style={styles.answerText}>{item.answer}</Text></View>}</View>)}
      </> : <>
        {(page === 'terms' ? terms : privacy).map(([heading, body], index) => <View key={index} style={styles.legalSection}>{!!heading && <Text style={styles.legalHeading}>{heading}</Text>}<Text style={styles.legalBody}>{body}</Text></View>)}
      </>}
    </ScrollView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  legalSection: { marginTop: 24 }, legalHeading: { fontSize: 15, fontWeight: '700', color: '#333', marginBottom: 8 }, legalBody: { fontSize: 13, lineHeight: 22, color: '#666' },
  safe: { flex: 1, backgroundColor: '#fff' }, header: { height: 70, borderBottomWidth: 1, borderColor: '#eee', paddingLeft: 24, paddingRight: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, logo: { width: 81.4689, height: 38.0832 }, headerActions: { flexDirection: 'row', alignItems: 'center', gap: 16 }, login: { color: '#555', fontSize: 12, fontWeight: '600' }, signup: { height: 32, paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#0099ff', justifyContent: 'center' }, signupText: { color: '#fff', fontSize: 12, fontWeight: '700' }, content: { paddingHorizontal: 22, paddingTop: 72, paddingBottom: 40 }, title: { fontSize: 23, fontWeight: '700', color: '#151515' }, tagline: { marginTop: 28, fontSize: 17, fontWeight: '700', color: '#0099ff' }, description: { marginTop: 16, color: '#666', fontSize: 13 }, card: { marginTop: 48, height: 170, paddingHorizontal: 20, paddingTop: 32, overflow: 'hidden', borderRadius: 12 }, cardTitle: { fontSize: 15, fontWeight: '700', color: '#151515' }, cardSubtitle: { marginTop: 15, fontSize: 12, color: '#777' }, cardBody: { marginTop: 24, fontSize: 13, color: '#555' }, faqHeading: { marginTop: 22, marginBottom: 22, color: '#151515', fontWeight: '700', fontSize: 15 }, faqItem: { marginBottom: 10 }, question: { height: 61, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 }, questionText: { color: '#444', fontSize: 13 }, chevron: { color: '#888', fontSize: 16 }, answer: { marginTop: 6, borderWidth: 1, borderColor: '#e8e8e8', borderRadius: 10, backgroundColor: '#fafafa', paddingHorizontal: 16, paddingVertical: 14 }, answerText: { color: '#666', fontSize: 13, lineHeight: 20 }, date: { marginTop: 30, marginBottom: 18, fontSize: 12, color: '#999' }, divider: { width: '100%', height: 1 }, clause: { height: 88, paddingTop: 25 }, clauseTitle: { color: '#151515', fontSize: 14, fontWeight: '700' }, clauseDescription: { color: '#777', fontSize: 12, marginTop: 12 }, clauseDivider: { position: 'absolute', bottom: 0, width: '100%', height: 1 },
});
