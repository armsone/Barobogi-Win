# FX-IMPLEMENTATION.md — 외화 원화(KRW) 환산 주석 구현 보고서 (0.4.0)

## 1. 변경 및 추가 파일 목록

- `extension/currency.js` (신규): 외화 금액 탐지, ISO 4217 법정화폐 필터링, 천단위/소수점 로케일 파싱, 만/억/万/億/k/m 단위 계산, 모호한 기호(`$`, `¥`, `페소`, `元`) 문맥 해석, 스냅샷별 독립 KRW 교차 환산, OCR 글자 상자(glyph box) 위치 계산.
- `extension/background.js`: `importScripts("currency.js")` 로드, 고정 공개 환율 엔드포인트 익명 조회(1순위 `api.exchangerate.dev` + 2·3순위 일별 폴백 및 1순위 미포함 통화용 보조 스냅샷 `cdn.jsdelivr.net` / `latest.currency-api.pages.dev`), `chrome.storage.local`(`fxRatesCache`) 영속 캐시, 15분 주기·시작·탭 전환·온라인 복구 시 비차단 갱신 및 탭 브로드캐스트(`fxRatesUpdated`), 내용 스크립트 주입 시 `["currency.js", "content.js"]` 순서 보장.
- `extension/content.js`:
  - 페이지 텍스트: 인식된 외화 금액 바로 뒤에 `<barobogi-fx-note>` 요소로 작은 보조 회색 `(약 138,600원)` 인라인 주석 삽입(문단 바닥글 금지, 중복 주석 금지, 날짜/버전/일반 숫자/KRW 제외, `pageText` 꺼짐 상태에서도 외화 금액 인라인 주석 동작, 원문 보기 전환 시 즉시 제거·복원).
  - 이미지/OCR: 외화 금액만 있는 OCR 항목(`currencyOnly`)은 원본 가격 숫자를 가리지 않고 그대로 두며, 글자 상자(`item.g`) 또는 분할 줄 상자 바로 아래에 작은 반투명 흰색 둥근 풍선(`약 138,600원`)을 배치. 다중 가격 개별 배치, 이미지 경계 클램핑 및 가격 덮침 방지, 스크롤/줌/원문 보기 전환 시 정리.
  - 하단 상태 표시줄(`.fx-status`): 화면에 원화 환산이 표시될 때 우측 하단에 1순위 출처 클릭 링크(`Rates by Exchangerate.dev`), 기준일, `저장 환율` 여부(또는 초기 무캐시 오프라인 시 `환율을 한 번 받아야 원화 환산을 사용할 수 있습니다`) 표시.
- `extension/manifest.json`: 버전 `0.4.0`, 환율 조회용 최소 고정 `host_permissions` 3개 선언.
- `extension/help.html`: 버전 `0.4.0` 및 외화 원화 환산 기능·오프라인 안내 반영.
- `README.md`: 첫 줄 및 본문 버전 `0.4.0`, 지원 통화·모호한 기호 처리 규칙·개인정보 경계·빌드 안내 문서화.
- `scripts/build.sh`: `currency.js` 참조 무결성, 주입 순서(`files: ["currency.js", "content.js"]`), 환율 조회용 고정 `host_permissions` 3개 허용 검증 반영.

## 2. 핵심 동작 요약

1. **환율 조회 및 스냅샷 분리 보존**:
   - 1순위: `https://api.exchangerate.dev/v1/latest?base=USD` (15분 지연 참고 환율, `data_updated_at`/`effective_at`/`timestamp`에서 관측 시각 보존).
   - 2·3순위(폴백 및 보조 스냅샷): `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json`, `https://latest.currency-api.pages.dev/v1/currencies/usd.min.json` (일별 `date` 보존).
   - 1순위 성공 시에도 1순위에 없는 법정화폐(`IRR`, `CUP`, `SYP`, `KPW`, `XCG`, `ZWG` 등)를 지원하기 위해 일별 보조 스냅샷(`supplementary`)을 함께 조회·캐시하며, 각 스냅샷은 반드시 **자기 자신의 `KRW`와 외화 환율 쌍(`amount * rates.KRW / rates[currency]`)으로만** 계산합니다(1순위 `KRW`와 일별 외화 환율 혼합 금지).
   - 모든 요청은 `credentials: "omit"`, `referrerPolicy: "no-referrer"`로 고정 URL만 호출하며 페이지 텍스트·이미지·URL·식별자를 절대 전송하지 않습니다.
2. **캐시 경계·관측일(Observation Date) 비교 및 페이로드 검증 보강**:
   - `extension/currency.js`:
     - `isStrictPositiveRate`, `sanitizeRatesMap`, `isValidFiatCode`, `convertToKrwWithSource`: `Number(v)` 강제 변환을 제거하고 `typeof v === "number" && Number.isFinite(v) && v > 0` 조건만 허용하여 불리언(`true -> 1`), 배열, 문자열, `null`이 환율 값으로 통과하지 않도록 차단했습니다.
   - `extension/background.js`:
     - `parsePrimaryFx`: `json.result === "success"`와 `String(json.base).toUpperCase() === "USD"`, 유효한 관측 시각(`data_updated_at`/`effective_at`/`timestamp`), 유효한 양수 `KRW` 및 지원 통화 환율 맵을 모두 필수로 검증하며 누락·타 기준통화 응답에 기본값을 추정하지 않습니다.
     - `parseFallbackFx`, `validSingleSnapshot`: 일별 스냅샷에서 유효한 `YYYY-MM-DD` 형식의 `date`, `usd` 객체, 양수 유한 숫자 `KRW` 및 지원 통화 환율을 필수로 검증합니다.
     - `parseObservationTimeMs`, `chooseNewerSnapshot`, `fetchFreshFx`, `resolveUpdatedFxSnapshot`, `refreshFxIfNeeded`, `fxSnapshotForClient`: 조회 시각(`fetchedAt`)이 아닌 **관측 시각(`observedAt`/`date`)** 기준으로 1순위(`primary`)와 일별 보조(`supplementary`) 스냅샷의 최신성을 각각 독립 비교합니다. 1순위 조회 실패 후 더 오래된 일별 폴백이 반환되더라도 기존 최신 1순위 스냅샷을 덮어쓰거나 신선한 1순위 성공으로 둔갑시키지 않고 유지하며, 1순위에 없는 통화는 보조 스냅샷 자체 날짜/환율로 계속 보충합니다. 네트워크 오류나 잘못된 응답 시 기존 정상 캐시(주 스냅샷 및 보조 스냅샷)를 모두 보존하고 실제로 채택된 스냅샷만 영속 저장합니다.
3. **통화·숫자 파싱 및 오탐 방지**:
   - 모든 유효한 대문자 ISO 4217 3자리 법정화폐 코드(숫자 앞/뒤 모두 허용, `ALL`, `TOP`, `PEN`, `MAD`, `COP`, `CUP`, `SOS`, `BAM`, `AMD` 등 일반 영단어와 철자가 겹치는 코드도 명확한 숫자 토큰 경계가 있으면 모두 동작)를 지원하며 암호화폐·귀금속·폐지 코드는 제외합니다.
   - `PHP 8.2`, `PHP 7.4` 등 프로그래밍 언어 버전 표기, 일반 버전(`v1.2`), 날짜(`2024-10-17`), 단위(`%`, `px`, `kg`, `GB` 등), 이미 주석이 붙은 금액은 제외합니다.
   - `1.234,56 EUR`, `1,234.56 USD`, `1,000 JPY`, `50.000 VND`, `1万2,000円`, `2.5만 달러` 등 로케일별 천단위/소수점 및 배수 단위를 정확히 파싱합니다.
4. **모호한 기호 처리**:
   - 명시적 ISO 코드가 근처에 있으면 최우선 적용합니다.
   - `$`: 주변 국가 문맥/도메인/언어(`CA$`, `.ca`, `.au`, `.hk`, `.tw`, `.sg`, `.mx` 등)을 우선 판별하고, 별도 타국 문맥이 없는 일반 달러 표기는 `USD`로 기본 처리합니다.
   - `¥`/`￥`: 일본어 문자(가나·`税込`/`税抜`/`円`)·`.jp`·일본어 문맥이면 `JPY`, 중국어(`人民币`/`元`/`위안`)·`.cn`·중국어 문맥이면 `CNY`로 해석하며 문맥이 없으면 변환하지 않습니다.
   - 단독 `peso`/`pesos`/`페소`: 주변 국가 문맥이나 국가 도메인이 없으면 특정 국가 페소로 임의 단정하지 않고 건너뜁니다(`₱` 또는 `필리핀 페소`/`piso`는 `PHP`).

## 3. 가정 및 한계

- 문맥 없는 단독 `¥`나 단독 `peso`는 오환산을 막기 위해 변환하지 않습니다.
- 번역 모델·OCR과 마찬가지로 실제 Windows Chrome/Whale 실기기 화면에서의 시각적 배치는 대표님 환경에서 최종 확인이 필요합니다.
- 전체 패키징 빌드(`bash scripts/build.sh`)는 지시에 따라 TM이 Mac 빌드 완료 후 순차 실행하도록 본 단계에서는 실행하지 않고 수정 파일 문법·무결성 점검만 수행했습니다.

## 4. 자체 문법·무결성 검증 결과 및 빌드 명령

- 문법 및 수정 영역 무결성 검사 결과:
  - `node --check extension/currency.js` → 통과 (종료 코드 0)
  - `node --check extension/background.js` → 통과 (종료 코드 0)
  - 수정 함수 시그니처 및 참조 무결성 대조(`isStrictPositiveRate`, `isValidFiatCode`, `sanitizeRatesMap`, `convertToKrwWithSource`, `parseObservationTimeMs`, `chooseNewerSnapshot`, `validSingleSnapshot`, `parsePrimaryFx`, `parseFallbackFx`, `fetchFreshFx`, `resolveUpdatedFxSnapshot`, `refreshFxIfNeeded`, `fxSnapshotForClient`) → 이상 없음
- TM 실행용 전체 빌드·패키징 명령:
  ```sh
  bash scripts/build.sh
  ```
