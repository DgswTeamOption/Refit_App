<p align="center">
  <img src="https://raw.githubusercontent.com/DgswTeamOption/Refit_Web/main/public/refit-share.jpg" alt="Refit" width="100%">
</p>

# Refit App

학원의 수업 일정, 출결, 결석, 보강을 학생과 선생님이 함께 관리하는 모바일 앱입니다. Option 팀이 만들었고, React Native, TypeScript, Expo(SDK 58), Expo Router를 사용합니다.

## 주요 기능

가입할 때 고른 역할(학생/선생님)에 따라 화면이 달라집니다.

| 기능 | 학생 | 선생님 |
| --- | --- | --- |
| 수업 | 수업 코드로 참여, 나가기 | 만들기(배너 사진 선택), 삭제 |
| 달력 | 수업별 일정 확인 | 수업별 일정 확인 |
| 시간표 | | 학생별 시간표 등록, 수정, 삭제 |
| 출석 | NFC 출석과 취소, 월별 출석 내역 | 날짜별 출석 관리, 월별 통계, NFC 태그 관리 |
| 결석 | 신청, 취소 | 승인, 거절 |
| 보강 | 가능 시간에 신청, 취소 | 가능 시간과 정원 설정, 승인, 거절 |
| 공지 | 확인 | 작성, 수정, 삭제 |
| AI 챗봇 | | 학생 정보, 보강 미제안 학생, 이번 달 현황, 보강 시간 추천 |

공통 기능은 알림(읽음 처리, 삭제), 프로필(이름과 사진 변경), 로그아웃, 계정 탈퇴입니다. 서비스 소개, 자주 묻는 질문, 이용약관, 개인정보 처리방침 화면도 있습니다.

### 로그인

- 이메일 로그인: 비밀번호 없이 이메일로 받은 6자리 인증코드(5분 유효)를 사용합니다.
- Google 로그인: 네이티브 모듈이 필요하므로 개발 빌드나 배포 빌드에서만 동작합니다.
- 세션은 iOS와 Android에서 `expo-secure-store`에 저장합니다. 웹에서는 저장하지 않습니다.

## 시작하기

### 준비물

- Node.js와 npm
- iOS 로컬 빌드: macOS와 Xcode
- Android 로컬 빌드: Android Studio와 에뮬레이터 또는 실기기

### 설치와 실행

Google 로그인과 NFC 때문에 Expo Go 대신 개발 빌드를 사용합니다.

```sh
npm install
npm run ios       # iOS 개발 빌드 생성 후 실행
npm run android   # Android 개발 빌드 생성 후 실행
```

개발 빌드를 한 번 설치한 뒤에는 개발 서버만 켜면 됩니다.

```sh
npm start
```

`npm run web`으로 웹에서도 화면을 볼 수 있지만 NFC 출석과 Google 로그인은 사용할 수 없습니다.

### 검사와 테스트

```sh
npm run lint        # ESLint
npx tsc --noEmit    # 타입 검사
npm test            # tests/*.test.cjs
npx expo-doctor     # 의존성과 설정 진단
```

패키지를 추가할 때는 SDK에 맞는 버전이 설치되도록 `npx expo install <패키지>`를 사용합니다.

## 서버 연결

API 서버 주소는 `EXPO_PUBLIC_API_URL`로 지정합니다. 지정하지 않으면 개발 환경에서는 다음 주소를 사용합니다.

| 환경 | 기본 주소 |
| --- | --- |
| iOS 시뮬레이터 | `http://localhost:8080` |
| Android 에뮬레이터 | `http://10.0.2.2:8080` |

실기기에서는 서버 PC와 같은 네트워크에 연결하고 `EXPO_PUBLIC_API_URL=http://서버-PC-IP:8080`을 지정합니다. 배포 빌드에는 HTTPS 주소를 지정해야 합니다.

### 로컬 HTTP 허용

로컬 HTTP를 사용하는 **개발 빌드**는 네이티브 설정을 생성할 때만 `REFIT_ALLOW_HTTP=1`을 명시합니다.

```sh
REFIT_ALLOW_HTTP=1 npx expo run:ios
REFIT_ALLOW_HTTP=1 npx expo run:android
```

이 설정은 iOS의 ATS와 Android의 평문 통신 제한을 개발 빌드 전체에 완화하므로 배포 빌드에서 사용하지 않습니다. 값이 바뀌면 네이티브 빌드를 다시 만들어야 하며, Expo Go 자체의 네트워크 정책은 이 설정으로 바뀌지 않습니다.

### 토큰 관리

accessToken이 만료되어 401이 오면 `POST /api/auth/refresh`로 토큰을 재발급받아 요청을 한 번 다시 보냅니다. 서버가 refreshToken을 갱신할 때마다 새 값으로 교체해 저장하며, 재발급이 거절되면 다시 로그인해야 합니다. 로그아웃은 `POST /api/auth/logout`으로 refreshToken을 폐기합니다.

## NFC 출석

`react-native-nfc-manager` 네이티브 모듈이 필요하므로 iOS 또는 Android 개발 빌드와 NFC 지원 실기기를 사용해야 합니다. 실제 태그 형식과 서버 통신은 배포된 서버와 실기기에서 확인해야 합니다.

### 선생님: 태그 등록

1. 수업의 **NFC 관리** 탭에서 태그 이름을 입력하고 등록합니다.
2. 휴대폰을 태그에 댑니다.
3. 앱이 서버가 발급한 출석 URL을 태그에 기록하고 수업에 연결합니다.

태그의 기존 내용은 덮어써집니다. 서버는 태그의 토큰과 URL을 생성할 때만 내려주므로, 기록 전에 앱을 종료했다면 목록의 "태그 기록 후 연결"로 이어서 진행합니다.

### 학생: 출석

- 수업 홈의 **NFC 태그하기**를 누르고 휴대폰 뒷면을 태그에 댑니다.
- 정규 수업과 승인된 보강 일정에 출석할 수 있습니다.
- 출석 가능 시간은 수업 시작 1시간 전부터 1시간 후까지이며, 시작 10분 후부터는 지각으로 처리됩니다.
- 출석을 취소한 뒤에도 출석 가능 시간 안이면 다시 태그할 수 있습니다.

## 빌드와 배포 (EAS)

`eas.json`의 세 프로필은 모두 `EXPO_PUBLIC_API_URL=https://refit.team`을 사용합니다.

| 프로필 | 용도 |
| --- | --- |
| `development` | 내부 배포용 개발 빌드 |
| `preview` | 내부 테스트 배포 |
| `production` | 스토어 배포, 빌드 번호 자동 증가 |

```sh
npx eas-cli@latest build --profile development --platform android
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --profile production --platform ios
```

앱 식별자는 iOS와 Android 모두 `com.option.refit`입니다.

## 프로젝트 구조

```
src/
  app/          Expo Router 화면 (파일 하나가 화면 하나)
  components/   화면을 구성하는 UI
  services/     서버 API 호출과 NFC 처리
  auth/         세션, 토큰 재발급, Google 로그인
  store/        수업 상태
tests/          Node 테스트
assets/         아이콘과 이미지
app.json        Expo 설정
app.config.js   REFIT_ALLOW_HTTP에 따른 네이티브 설정
eas.json        EAS 빌드 프로필
```

`ios/`, `android/` 폴더는 Expo가 생성하므로 직접 수정하지 않습니다. 네이티브 설정은 `app.json`과 config plugin에서 바꿉니다.

## 라이선스

[MIT](LICENSE) © 2026 Option 팀 (DgswTeamOption)
