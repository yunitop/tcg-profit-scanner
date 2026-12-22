# 🃏 TCG Profit & PSA 10 Scanner — Full Art Hunter

포켓몬·원피스 등 트레이딩 카드 매물을 보는 순간 **수수료·환율·PSA 10 기대수익(EV)** 을 자동 계산해 주는 Chrome 확장프로그램(Manifest V3)입니다.
서버 비용 **0원** — 모든 계산과 저장은 브라우저 안에서만 실행됩니다.

- 버전: **v1.0.1** (2026-12-22)
- 지원 사이트: **eBay · Mercari (US / JP) · SNKRDUNK · 번개장터**
- UI 언어: **한국어 · English · 日本語 · 繁體中文 (zh-TW / zh-HK) · Tiếng Việt**
- 통화: **USD · KRW · JPY · TWD · HKD · VND**
- 웹앱 연결: [Full Art Hunter](https://full-art-hunter.vercel.app) · [Check Set ROI](https://tcg-set-roi.vercel.app) · [Full Calculator](https://tcg-profit-calc.vercel.app)

---

## ✨ 주요 기능

### 기본 기능
1. **자동 감지 + 플로팅 미니 위젯** (Shadow DOM, 깔끔한 화이트 미니멀 UI — 접기/닫기 가능)
   - 상품 페이지의 제목·가격을 자동 파싱 (사이트별 셀렉터 → JSON-LD → 범용 휴리스틱 순)
   - **표시가 & 실시간 환율**: 무료 환율 API(open.er-api.com, 실패 시 jsDelivr currency-api) → 12시간 캐시 → 내장 오프라인 기본 환율 순으로 폴백. 6개 통화(USD·KRW·JPY·TWD·HKD·VND) 동시 표시
   - **실제 순정산가**: 플랫폼별 수수료 프리셋(eBay 13.25% · Mercari US/JP 10% · SNKRDUNK 9% · 번개장터 3.5% · 직접 입력 0%) · 배송비 · PSA 그레이딩비(기본 $25) 차감. 수수료는 수정 가능(변경 시 프리셋으로 저장)
   - **PSA 10 기대수익 (EV)**: 예상 PSA 10 시세를 직접 입력하거나 배수(1×~10×) 슬라이더로 조절. PSA 10 순수령·순수익은 무료, **확률(EV)·EV ROI·손익분기 확률/시세·PSA 10 ROI** 상세 분석은 Pro
   - **웹앱 연동 버튼**: `Open Full Art Hunter`, `Check Set ROI`, `Full Calculator`

2. **툴바 Popup (`popup/popup.html`)**
   - 어느 페이지에서든 수동 계산기(가격·수수료·배송비·PSA 10 EV) · 현재 탭 상품 불러오기
   - 5개국어(KO/EN/JA/ZH/VI) 전환 · 6개 통화 환산
   - **Pro 라이선스 UI** — Gumroad 라이선스 키 검증(`api.gumroad.com/v2/licenses/verify`) 구조 포함

### 킬러 기능 3종
3. **🚨 검색 목록 저평가 매물 초록색 `DEAL` 배지**
   - eBay / Mercari / SNKRDUNK / 번개장터 **검색 결과 목록**에서 각 매물의 가격을 읽어, 아래 두 조건 중 하나라도 맞으면 매물 카드 좌상단에 초록색 `DEAL` 배지를 붙입니다.
     - **목표가 규칙**: 기본 목표 매입가 이하 (통화 지정 가능) · **키워드별 목표가**(제목에 키워드 포함 + 목표가 이하) — 가장 긴 키워드가 우선
     - **평균가 할인율**: 같은 통화 매물의 페이지 평균가보다 설정 비율(%) 이상 저렴
   - 배지 툴팁에 사유 표시(`목표가 이하`, `평균가 대비 -43%`, `목표가 이하 · 평균가 -28%`)
   - 설정 변경 시 열린 탭에 즉시 반영(스토리지 동기화), 목록 위젯에 `이 페이지 DEAL N건 · 매물 N개 분석` 요약 + 상위 5건 클릭 이동
   - 목표가/키워드 규칙은 팝업의 **목표가** 탭에서 설정

4. **📋 1클릭 매입 후보 저장 + CSV(Excel) 내보내기 (Pro)**
   - 위젯·팝업의 `[+ 매입 후보 저장]` → 카드명·플랫폼·원가·통화·6개 통화 환산가·예상 순정산·PSA 10 시세/순수익·EV·URL을 `chrome.storage.local`에 저장 (같은 URL+가격은 중복 대신 갱신)
   - 팝업 **저장 목록** 탭에서 확인·삭제·원문 링크 이동
   - **CSV 내보내기**: UTF-8 BOM(`EF BB BF`) + CRLF + 15개 컬럼(6개 통화 환산 포함), 언어별 헤더(한국어/영어/일본어/번체 중국어/베트남어) — Excel에서 한글·중국어·베트남어 깨짐 없음
   - 무료: 최대 **5건** 저장, CSV 잠금 / Pro: 무제한 저장 + CSV 내보내기

5. **🌐 원클릭 한↔영↔일 타 플랫폼 시세 비교 검색**
   - 현재 상품 제목에서 카드 세트번호/카드명을 자동 정규화(`[PSA 10]`, `Gem Mint`, `Japanese`, `NM` 등 노이즈 제거, `151/165`·`OP05-119`·`227/S-P` 같은 번호 추출) — 위젯·팝업에서 수정 가능
   - 버튼 1번으로 새 탭에서 검색 결과 열기
     - **eBay (EN)** `https://www.ebay.com/sch/i.html?_nkw=…`
     - **SNKRDUNK (JA)** `https://snkrdunk.com/search?keywords=…`
     - **Mercari JP (JA)** `https://jp.mercari.com/search?keyword=…`
     - **번개장터 (KO)** `https://www.bunjang.co.kr/search/products?q=…`

---

## 🔒 무료 / Pro

| 구분 | 무료 | Pro |
|---|---|---|
| 기본 수수료·환율·PSA 10 계산 | ✅ | ✅ |
| 검색 목록 DEAL 배지 | ✅ | ✅ |
| 자동 스캔 | 하루 20회 | 무제한 |
| 매입 후보 저장 | 최대 5건 | 무제한 |
| PSA 10 EV 상세 분석 (확률·EV·ROI·손익분기) | 🔒 | ✅ |
| CSV(Excel) 내보내기 | 🔒 | ✅ |

### Gumroad 설정 (2026-12-22 실상품 반영 완료)
`config.js`에 Goodpick Lab Gumroad 실상품 정보가 들어 있습니다.

```js
GUMROAD_PRODUCT_ID: 'YVr0_AK0xDO3WOfYaUJr9Q==', // Gumroad product_id (있으면 우선 사용)
GUMROAD_PRODUCT_PERMALINK: 'tcg-profit-scanner-pro', // 상품 permalink
GUMROAD_URL: 'https://goodpicklab.gumroad.com/l/tcg-profit-scanner-pro'
```

- 라이선스 검증: `POST https://api.gumroad.com/v2/licenses/verify` (`license_key`, `product_id` 또는 `product_permalink`, `increment_uses_count=false`)
- 환불/차지백(refunded/chargebacked)은 Pro 해제, 구매자 **이메일은 저장하지 않음**
- 성공한 검증 기록만 `chrome.storage.local.license`에 저장

---

## 📁 구조

```
tcg-profit-scanner/
├── manifest.json          MV3 매니페스트 (권한: storage, activeTab + 사이트/API 호스트)
├── background.js          서비스 워커: 환율 조회·캐시, Gumroad 라이선스 검증, 새 탭 열기
├── config.js              Gumroad / 웹앱 URL 설정
├── content.js             상품 파싱 · 플로팅 위젯(Shadow DOM) · DEAL 배지
├── lib/
│   ├── core.js            순수 로직 (환율·수수료·EV·제목 정규화·DEAL 규칙·CSV·라이선스·한도)
│   ├── i18n.js            5개국어 문자열 (KO·EN·JA·ZH·VI)
│   └── store.js           chrome.storage.local 헬퍼 · 설정 병합
├── popup/                 popup.html / popup.css / popup.js (계산기·저장 목록·목표가·Pro)
├── icons/                 icon16.png · icon48.png · icon128.png
├── privacy.html           개인정보처리방침 (Chrome Web Store 제출용)
├── STORE_LISTING.md       스토어 등록 문안 · 권한 사유 · 데이터 사용 신고
├── tests/
│   ├── core.test.mjs      단위 테스트 32개 (node:test)
│   └── e2e.mjs            실브라우저 검증 28단계 (Playwright + --load-extension)
├── fixtures/              eBay / Mercari / SNKRDUNK / 번개장터 모의 페이지
└── tools/                 make_icons.py · pack.py
```

---

## 🧪 테스트

### 단위 테스트 (32개)
```bash
node --test tests/core.test.mjs
```
파싱(`parseMoney` 6개 통화), 환율 변환/API 정규화/캐시, 수수료·순정산, PSA 10 EV(확률·ROI·손익분기), 카드 제목 정규화, 검색 URL, DEAL 규칙(목표가·평균가 할인·키워드 우선순위), CSV(BOM·이스케이프·언어별 헤더), 라이선스 응답 파싱, 무료 한도(5건 저장·하루 20회), 5개국어 키 완전성(모든 UI 참조 키 포함)을 검증합니다.

### 실브라우저 E2E (28단계)
```bash
# Playwright Chromium(또는 Chrome for Testing) 필요 — CHROME_PATH로 경로 지정 가능
node tests/e2e.mjs
```
- 실제 확장프로그램을 `--load-extension`으로 로드한 Chromium에서 실행
- 로컬 fixture를 eBay/Mercari/SNKRDUNK/번개장터 URL로 라우팅, 환율·Gumroad API는 모킹
- 위젯 수치 검증(수수료·환산 6통화·PSA 10 EV·배수 슬라이더·통화 전환), 타 플랫폼 검색 URL, 웹앱 링크, 매입 후보 저장, 팝업 5개국어 렌더링, Gumroad Pro 활성화(무효 키 거부 → 유효 키 활성화), CSV UTF-8 BOM 다운로드, DEAL 배지(목표가·할인율·실시간 반영), 4개 사이트 상품 페이지, 오프라인 환율 폴백, **콘솔 에러 0건**을 확인합니다.
- 스크린샷은 `../downloads/`에 저장됩니다.

---

## 📦 패키징

```bash
python3 tools/pack.py   # → ../downloads/tcg-profit-scanner-v<manifest version>.zip (manifest.json이 ZIP 루트)
python3 tools/make_icons.py
```

Chrome Web Store 제출 절차와 문안은 [`STORE_LISTING.md`](./STORE_LISTING.md)를 참고하세요.

---

## 🔐 개인정보 · 권한

- **수집하는 개인정보 없음.** 계정·분석·광고·개발자 서버 없음.
- 로컬 저장: 설정, 매입 후보, 환율 캐시, 일일 무료 스캔 횟수, 라이선스 기록 (`chrome.storage.local`)
- 외부 요청: `open.er-api.com` / `cdn.jsdelivr.net`(환율), `api.gumroad.com`(라이선스 검증 시에만)
- `permissions`: `storage`, `activeTab`
- `host_permissions`: eBay·Mercari·SNKRDUNK·번개장터(위젯/배지 주입) + 위 API 3개
- 자세한 내용: [`privacy.html`](./privacy.html)

> 본 확장프로그램은 PSA, eBay, Mercari, SNKRDUNK, 번개장터, Gumroad와 제휴·후원 관계가 없는 독립 도구입니다. 수수료·환율·시세는 참고용 추정치입니다.

---

Made by **Full Art Hunter / GOODPICK LAB** · v1.0.1 · 2026-12-22
