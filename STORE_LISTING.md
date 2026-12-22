# Chrome Web Store — 등록 패키지 문안 (v1.0.1)

> 제출 파일: `downloads/tcg-profit-scanner-v1.0.1.zip` (manifest.json이 ZIP 루트)
> 개인정보처리방침: `privacy.html` → 공개 URL 예: `https://yunitop.github.io/tcg-profit-scanner/privacy.html` (또는 `https://raw.githubusercontent.com/yunitop/tcg-profit-scanner/main/privacy.html`)

---

## 1. 스토어 기본 정보

| 항목 | 값 |
|---|---|
| 이름 (Name) | `TCG Profit & PSA 10 Scanner — Full Art Hunter` |
| 짧은 이름 (Short name) | `TCG Profit Scanner` |
| 버전 | `1.0.1` |
| 카테고리 | Shopping (쇼핑) — 보조: Productivity |
| 언어 | 한국어 · English · 日本語 · 中文(繁體) · Tiếng Việt |
| 개발자 | Full Art Hunter / GOODPICK LAB |
| 웹사이트 | https://full-art-hunter.vercel.app |
| 지원 URL | https://github.com/yunitop/tcg-profit-scanner/issues |
| 개인정보처리방침 URL | https://yunitop.github.io/tcg-profit-scanner/privacy.html |
| 가격 | 무료 (Pro 라이선스는 Gumroad에서 별도 판매) |

### 짧은 설명 (Summary, ≤132자) — manifest `description`
```
Net payout, live FX, PSA 10 EV, DEAL badges & cross-platform price search for card listings on eBay, Mercari, SNKRDUNK, Bunjang.
```

---

## 2. 상세 설명

### English (primary)

**See the real profit of a card listing — before you buy or grade.**

TCG Profit & PSA 10 Scanner sits in the corner of eBay, Mercari (US & Japan), SNKRDUNK and Bunjang pages and instantly turns the listed price into numbers you can act on. No account, no sign-up, no server — everything runs in your browser.

**What it does on a product page**
- **Auto-detects the listing title and price** (USD · KRW · JPY · TWD · HKD · VND)
- **Live FX conversion** into all 6 currencies with a 12-hour cache and an offline fallback
- **True net payout**: subtracts the platform seller fee (eBay 13.25% · Mercari 10% · SNKRDUNK 9% · Bunjang 3.5%, editable), shipping and the PSA grading fee (default $25)
- **PSA 10 expected value (EV)**: type an expected PSA 10 price or drag the multiple slider (1×–10×). Pro adds PSA 10 odds, EV, EV ROI, break-even odds and break-even PSA 10 value
- **Cross-platform price check**: one click turns the card title into a clean search keyword (strips “PSA 10”, “Gem Mint”, “Japanese”…, keeps card numbers like 151/165 or OP05-119) and opens eBay (EN), SNKRDUNK (JA), Mercari JP (JA) and Bunjang (KO) search tabs
- **Links**: Open Full Art Hunter · Check Set ROI · Full Calculator

**What it does on search-result pages**
- **Green DEAL badges** on listings that are at or below your target price (default or per-keyword rules) or at least X% cheaper than the same-currency page average
- A compact summary panel shows how many DEALs were found and the top candidates — click to open them

**Save & export**
- One click saves a **buy candidate** (title, platform, price, 6-currency conversions, net payout, PSA 10 value/profit, URL)
- Saved list with delete in the popup
- **CSV (Excel) export** with UTF-8 BOM and localized headers — opens cleanly in Excel on Windows and macOS (Pro)

**Five languages, six currencies**
한국어 · English · 日本語 · 繁體中文 (zh-TW / zh-HK) · Tiếng Việt — USD · KRW · JPY · TWD · HKD · VND.

**Free vs Pro**
- Free: basic fee/FX/PSA 10 calculator, DEAL badges, 20 auto-scans per day, up to 5 saved candidates
- Pro (Gumroad license key): unlimited scans, unlimited saved candidates, PSA 10 EV deep analysis and CSV export

**Privacy first**
No data collection, no analytics, no ads, no developer server. Settings, saved candidates, rate cache and license status stay in your browser. The only network calls are exchange-rate lookups and Gumroad license verification (only when you press Activate).

*Independent tool — not affiliated with PSA, eBay, Mercari, SNKRDUNK, Bunjang or Gumroad. Estimates only, not financial advice.*

---

### 한국어

**매물을 사기 전에, 진짜 남는 돈을 확인하세요.**

TCG Profit & PSA 10 Scanner는 eBay, Mercari(미국·일본), SNKRDUNK, 번개장터 페이지 우측 상단에 떠서 표시가를 바로 쓸 수 있는 숫자로 바꿔 줍니다. 계정도, 가입도, 서버도 없습니다 — 모든 계산은 브라우저 안에서만 실행됩니다.

**상품 페이지에서**
- 상품 제목·가격을 **자동 감지** (USD · KRW · JPY · TWD · HKD · VND)
- **실시간 환율 환산** — 6개 통화 동시 표시, 12시간 캐시, 오프라인 기본 환율 폴백
- **실제 순정산가** — 플랫폼 수수료(eBay 13.25% · Mercari 10% · SNKRDUNK 9% · 번개장터 3.5%, 수정 가능), 배송비, PSA 그레이딩비(기본 $25) 차감
- **PSA 10 기대수익(EV)** — 예상 PSA 10 시세 입력 또는 배수 슬라이더(1×~10×). Pro는 PSA 10 확률·EV·EV ROI·손익분기 확률·손익분기 시세까지 상세 분석
- **타 플랫폼 시세 비교** — 제목에서 검색어를 자동 정리(`PSA 10`, `Gem Mint`, `Japanese` 제거, `151/165`·`OP05-119` 같은 카드 번호 유지)해 클릭 한 번으로 eBay(EN) · SNKRDUNK(JA) · Mercari JP(JA) · 번개장터(KO) 검색 탭 열기
- **웹앱 연결** — Open Full Art Hunter · Check Set ROI · Full Calculator

**검색 결과 페이지에서**
- 목표 매입가(기본/키워드별) 이하이거나 같은 통화 평균가보다 설정 비율 이상 싼 매물에 **초록색 DEAL 배지** 자동 표시
- 목록 위젯에서 `이 페이지 DEAL N건 · 매물 N개 분석` 요약과 상위 후보를 보여 주고 클릭 시 이동

**저장 & 내보내기**
- 클릭 한 번으로 **매입 후보 저장** (카드명, 플랫폼, 원가, 6개 통화 환산가, 예상 순정산, PSA 10 시세/순수익, URL)
- 팝업 저장 목록에서 확인·삭제
- **CSV(Excel) 내보내기** — UTF-8 BOM + 언어별 헤더로 한글·중국어·베트남어 깨짐 없음 (Pro)

**5개국어 · 6개 통화**
한국어 · English · 日本語 · 繁體中文 · Tiếng Việt — USD · KRW · JPY · TWD · HKD · VND

**무료 / Pro**
- 무료: 기본 수수료·환율·PSA 10 계산, DEAL 배지, 하루 20회 자동 스캔, 매입 후보 5건 저장
- Pro(Gumroad 라이선스 키): 무제한 스캔·무제한 저장, PSA 10 EV 상세 분석, CSV 내보내기

**개인정보**
개인정보 수집 없음, 분석 도구·광고·개발자 서버 없음. 설정·매입 후보·환율 캐시·라이선스 기록은 브라우저에만 저장됩니다. 외부 요청은 환율 조회와, ‘활성화’를 눌렀을 때의 Gumroad 라이선스 검증뿐입니다.

*PSA, eBay, Mercari, SNKRDUNK, 번개장터, Gumroad와 제휴·후원 관계가 없는 독립 도구입니다. 참고용 추정치이며 투자 권유가 아닙니다.*

---

### 日本語（概要）
TCG Profit & PSA 10 Scanner は、eBay・メルカリ(US/JP)・SNKRDUNK・Bunjang の商品ページに表示される価格を、手数料・送料・PSA 鑑定料・為替(USD/KRW/JPY/TWD/HKD/VND)・PSA 10 期待値(EV)まで自動計算する Chrome 拡張機能です。検索結果では目標価格や平均価格より安い出品に緑の **DEAL** バッジを表示。仕入れ候補の保存と CSV 書き出し(Pro)、カード名から eBay/SNKRDUNK/メルカリ/Bunjang をワンクリック検索。データ収集なし、すべてブラウザ内で処理します。

### 繁體中文（摘要，台灣／香港）
TCG Profit & PSA 10 Scanner 會在 eBay、Mercari、SNKRDUNK、Bunjang 商品頁自動讀取標價，計算平台手續費、運費、PSA 鑑定費（預設 $25）與即時匯率換算（USD・KRW・JPY・TWD・HKD・VND），並提供 PSA 10 期望值（EV）計算。搜尋結果中低於目標價或較同幣別均價便宜的商品的卡片會加上綠色 **DEAL** 標籤；可一鍵儲存收購候選、匯出 Excel 可讀的 CSV（Pro），以及一鍵跳到其他平台比價。五語介面、六種貨幣，不收集任何個人資料。

### Tiếng Việt (tóm tắt)
TCG Profit & PSA 10 Scanner tự động đọc giá niêm yết trên eBay, Mercari, SNKRDUNK, Bunjang và tính phí nền tảng, vận chuyển, phí chấm PSA (mặc định $25), quy đổi tỷ giá trực tiếp (USD·KRW·JPY·TWD·HKD·VND) cùng giá trị kỳ vọng PSA 10 (EV). Trên trang kết quả tìm kiếm, tin có giá dưới mức mục tiêu hoặc rẻ hơn giá trung bình cùng tiền tệ sẽ được gắn nhãn **DEAL** màu xanh. Lưu ứng viên mua và xuất CSV cho Excel (Pro), so sánh giá chéo nền tảng bằng một cú nhấp. Không thu thập dữ liệu; mọi tính toán chạy trong trình duyệt.

---

## 3. Single purpose (단일 목적)

> **English:** Help trading card buyers quickly evaluate listings on eBay, Mercari, SNKRDUNK and Bunjang by calculating net payout, currency conversions and PSA 10 expected value, flagging bargain listings against the user's target prices, saving buy candidates and opening cross-platform price searches.

> **한국어:** eBay·Mercari·SNKRDUNK·번개장터 매물의 순정산가·환율·PSA 10 기대수익을 계산하고, 사용자가 정한 목표가 기준으로 저평가 매물을 표시하며, 매입 후보 저장·CSV 내보내기·타 플랫폼 검색을 돕는 단일 목적의 도구입니다.

---

## 4. 권한 사유 (Chrome Web Store 심사 답변)

| 권한 | 사용 이유 |
|---|---|
| `storage` | 사용자 설정(언어·통화·수수료·목표가), 매입 후보 목록, 환율 캐시, 일일 무료 스캔 횟수, Pro 라이선스 상태를 `chrome.storage.local`에 저장합니다. 외부 전송 없음. |
| `activeTab` | 팝업을 열 때 현재 탭의 상품 정보를 한 번 읽어 계산기를 채우기 위해 사용합니다. |
| 호스트: `https://*.ebay.com/*`, `https://*.mercari.com/*`, `https://jp.mercari.com/*`, `https://*.snkrdunk.com/*`, `https://*.bunjang.co.kr/*` | 해당 마켓 상품/검색 페이지에서만 플로팅 위젯과 DEAL 배지를 표시하고, 화면에 보이는 상품명·가격을 읽습니다. |
| 호스트: `https://open.er-api.com/*`, `https://cdn.jsdelivr.net/*` | 무료 환율 JSON 조회(12시간 캐시, 기본/예비 소스). 개인정보 없음. |
| 호스트: `https://api.gumroad.com/*` | 사용자가 Pro 탭에서 ‘활성화’를 눌렀을 때만 Gumroad 라이선스 키를 검증합니다. |

- **원격 코드 사용 여부:** 아니오. 확장프로그램 패키지 외의 JavaScript를 실행하지 않으며, 외부 요청은 JSON 데이터 조회뿐입니다.
- **수집/판매하는 사용자 데이터:** 없음.
- **인증 정보/결제 정보:** 확장프로그램은 결제를 처리하지 않습니다. Pro 라이선스 키는 Gumroad 검증 외에는 사용되지 않고 로컬에만 저장됩니다.

---

## 5. 데이터 사용 신고 (Chrome Web Store Privacy practices 탭)

- Does this extension collect user data? **No**
  - Personally identifiable information — No
  - Health information — No
  - Financial and payment information — No
  - Authentication information — No
  - Personal communications — No
  - Location — No
  - Web history — No
  - User activity — No
  - Website content — No (상품명·가격은 화면 표시·계산을 위해 브라우저 메모리에서만 사용하며 저장/전송하지 않음. 사용자가 ‘매입 후보 저장’을 누른 항목만 로컬 `chrome.storage.local`에 저장)
- Is this extension sold to/transferred to third parties? **No**
- Is this extension used for purposes unrelated to its single purpose? **No**
- Is this extension used to determine creditworthiness or for lending? **No**
- Remote code: **No**
- Privacy policy URL: `https://yunitop.github.io/tcg-profit-scanner/privacy.html`

---

## 6. 스크린샷 · 이미지 자산

`downloads/`에 저장된 검증 스크린샷 (1280×800 권장):

| 파일 | 내용 |
|---|---|
| `tcg-profit-scanner-widget-ebay.png` | eBay 상품 페이지 — 자동 감지 위젯, 6개 통화 환산, 순정산가, PSA 10 EV(무료 잠금 표시) |
| `tcg-profit-scanner-deal-badges.png` | eBay 검색 목록 — 초록색 DEAL 배지 3개 + 목록 요약 위젯 |
| `tcg-profit-scanner-widget-bunjang.png` | 번개장터 상품 페이지 — KRW 위젯, Pro EV 상세 분석(확률·EV·ROI·손익분기) |
| `tcg-profit-scanner-popup.png` | 팝업 계산기 (한국어) |
| `tcg-profit-scanner-popup-en.png` / `-zh.png` / `-vi.png` | 팝업 영어·번체 중국어·베트남어 UI |
| `tcg-profit-scanner-candidates-sample.csv` | CSV 내보내기 샘플(UTF-8 BOM) |

아이콘: `icons/icon16.png` · `icon48.png` · `icon128.png` (128px는 스토어 아이콘으로 사용)

---

## 7. 제출 체크리스트

1. **Gumroad 상품**은 2026-12-22 공개 완료(`goodpicklab.gumroad.com/l/tcg-profit-scanner-pro`, `product_id` `config.js` 반영) → `python3 tools/pack.py`로 ZIP 재생성
2. 스토어 개인정보처리방침 URL에 `privacy.html` 공개 주소 입력 (`https://yunitop.github.io/tcg-profit-scanner/privacy.html`)
3. `downloads/tcg-profit-scanner-v1.0.1.zip` 업로드 (manifest.json이 ZIP 루트)
4. 스토어 등록정보: 위 이름·요약·상세 설명·카테고리(Shopping) 입력, 스크린샷 3~5장 업로드
5. Privacy practices: “No user data collected”, remote code “No”, single purpose 입력
6. 권한 사유: 위 4번 표를 그대로 사용
7. 심사 참고 노트: 무료 기능은 로그인 없이 즉시 사용 가능. Pro 기능은 Gumroad 라이선스 키로 활성화되며, 테스트가 필요하면 자체 테스트 키를 발급해 전달.
8. 심사 후 업데이트 시 `manifest.json`의 `version`을 올려 재패키징 (`tools/pack.py`가 manifest 버전으로 파일명을 만듦).

---

## 8. 변경 이력

- **v1.0.1 (2026-12-22)** — Goodpick Lab Gumroad 실상품 `product_id`(`YVr0_AK0xDO3WOfYaUJr9Q==`) 반영, 버전 표기 갱신 (`tools/pack.py`가 manifest 버전을 읽어 ZIP 파일명 생성). CWS 제출본은 아직 v1.0.0(심사 중).
- **v1.0.0 (2026-12-21)** — 최초 릴리스
  - eBay · Mercari (US/JP) · SNKRDUNK · 번개장터 상품/검색 페이지 지원
  - 플로팅 위젯: 6개 통화(USD·KRW·JPY·TWD·HKD·VND) 실시간 환율 + 오프라인 폴백, 플랫폼 수수료·배송비·PSA 그레이딩비 차감 순정산가, PSA 10 EV·배수 슬라이더
  - 검색 목록 초록색 DEAL 배지 (목표가·키워드별 목표가·평균가 할인율)
  - 1클릭 매입 후보 저장 + CSV(UTF-8 BOM) 내보내기 (Pro)
  - 원클릭 타 플랫폼 시세 비교 검색 (eBay·SNKRDUNK·Mercari JP·번개장터)
  - 5개국어 KO·EN·JA·ZH(번체)·VI, Gumroad Pro 라이선스 UI
  - 단위 테스트 32개 · 실브라우저 E2E 28단계 통과 (콘솔 에러 0)
