(function () {
  "use strict";
  if (globalThis.__barobogiCurrencyLoaded) return;
  globalThis.__barobogiCurrencyLoaded = true;

  // 비법정화폐(암호화폐·귀금속·특수계산단위·폐지/구권 코드 등)는 환율 API 응답에서 걸러낸다.
  const NON_FIAT = new Set([
    "BTC", "ETH", "USDT", "USDC", "BNB", "XRP", "SOL", "ADA", "DOGE", "DOT",
    "TRX", "DAI", "MATIC", "POL", "LTC", "BCH", "SHIB", "AVAX", "LINK", "XLM",
    "UNI", "ATOM", "XMR", "ETC", "TON", "ICP", "APT", "FIL", "NEAR", "ARB",
    "OP", "SUI", "PEPE", "AAVE", "ALGO", "VET", "FTM", "SAND", "MANA", "AXS",
    "THETA", "EOS", "XTZ", "FLOW", "CHZ", "EGLD", "KAS", "RUNE", "INJ", "RNDR",
    "FET", "CRO", "MKR", "GRT", "SNX", "COMP", "ZEC", "DASH", "NEO", "IOTA",
    "KAVA", "MINA", "CRV", "LDO", "1INCH", "ENJ", "BAT", "ZRX", "YFI", "SUSHI",
    "CAKE", "GMT", "APE", "BLUR", "WLD", "SEI", "TIA", "ORDI", "BONK", "WIF",
    "FLOKI", "GALA", "IMX", "ROSE", "ZIL", "QTUM", "ICX", "ONT", "WAVES", "SC",
    "XAU", "XAG", "XPT", "XPD", "XDR", "XTS", "XXX", "XBA", "XBB", "XBC", "XBD",
    "XUA", "XSU", "CLF", "COU", "MXV", "USN", "USS", "CHE", "CHW", "BOV", "UYI",
    "UYW", "VED", "ZWL", "ZWR", "ZMK", "STD", "MRO", "VEF", "BYR", "LTL", "LVL",
    "EEK", "SKK", "SIT", "MTL", "CYP", "HRK", "SLL", "CUC"
  ]);

  // 알려진 ISO 4217 법정화폐 기본 집합 + API의 3자리 대문자 법정화폐 코드 허용
  const KNOWN_FIAT = new Set([
    "USD", "JPY", "EUR", "GBP", "CNY", "CNH", "HKD", "TWD", "SGD", "AUD", "CAD",
    "CHF", "NZD", "PHP", "THB", "VND", "IDR", "MYR", "INR", "PKR", "BDT", "LKR",
    "NPR", "MMK", "KHR", "LAK", "BND", "MOP", "MNT", "KZT", "UZS", "KGS", "TJS",
    "TMT", "AFN", "AED", "SAR", "QAR", "KWD", "BHD", "OMR", "JOD", "ILS", "TRY",
    "EGP", "ZAR", "NGN", "KES", "GHS", "TZS", "UGX", "MAD", "DZD", "TND", "LYD",
    "ETB", "MUR", "SCR", "SEK", "NOK", "DKK", "ISK", "PLN", "CZK", "HUF", "RON",
    "BGN", "RSD", "MKD", "ALL", "BAM", "MDL", "UAH", "BYN", "RUB", "GEL", "AMD",
    "AZN", "MXN", "BRL", "ARS", "CLP", "COP", "PEN", "UYU", "PYG", "BOB", "VES",
    "CRC", "PAB", "DOP", "GTQ", "HNL", "NIO", "SVC", "JMD", "TTD", "BBD", "BSD",
    "BZD", "GYD", "SRD", "HTG", "AWG", "ANG", "KYD", "BMD", "FJD", "PGK", "WST",
    "TOP", "VUV", "SBD", "XPF", "XOF", "XAF", "XCD", "KRW",
    "IRR", "CUP", "SYP", "KPW", "XCG", "ZWG", "SOS", "SDG", "YER", "IQD", "LBP",
    "MRU", "STN", "SLE", "ZMW", "AOA", "MZN", "BWP", "NAD", "SZL", "LSL", "MWK",
    "BIF", "DJF", "ERN", "GMD", "GNF", "KMF", "LRD", "MGA", "RWF", "CDF", "CVE",
    "FKP", "GIP", "SHP", "IMP", "JEP", "GGP", "SSP", "BTN", "MVR", "WST", "KPW"
  ]);

  // 소수점 자리수가 0인 대표 통화(3자리 콤마/점을 천단위로 우선 해석)
  const ZERO_DECIMAL_CURRENCIES = new Set([
    "JPY", "KRW", "VND", "IDR", "CLP", "PYG", "ISK", "HUF", "TWD", "UGX", "RWF",
    "BIF", "DJF", "GNF", "KMF", "MGA", "VUV", "XAF", "XOF", "XPF"
  ]);

  // 천단위로 점(.)을, 소수점으로 쉼표(,)를 주로 쓰는 통화/지역
  const COMMA_DECIMAL_CURRENCIES = new Set([
    "EUR", "VND", "IDR", "BRL", "ARS", "CLP", "COP", "UYU", "PEN", "BOB", "PYG",
    "VES", "PLN", "CZK", "HUF", "RON", "BGN", "RSD", "DKK", "NOK", "SEK", "ISK",
    "TRY", "RUB", "UAH", "BYN"
  ]);

  const TLD_CURRENCY = {
    jp: "JPY", uk: "GBP", gb: "GBP", eu: "EUR", de: "EUR", fr: "EUR", it: "EUR",
    es: "EUR", nl: "EUR", be: "EUR", at: "EUR", ie: "EUR", pt: "EUR", fi: "EUR",
    gr: "EUR", lu: "EUR", si: "EUR", sk: "EUR", ee: "EUR", lv: "EUR", lt: "EUR",
    cy: "EUR", mt: "EUR", hr: "EUR", cn: "CNY", hk: "HKD", tw: "TWD", mo: "MOP",
    sg: "SGD", au: "AUD", ca: "CAD", nz: "NZD", ph: "PHP", th: "THB", vn: "VND",
    id: "IDR", my: "MYR", in: "INR", ch: "CHF", se: "SEK", no: "NOK", dk: "DKK",
    pl: "PLN", cz: "CZK", hu: "HUF", ro: "RON", tr: "TRY", ru: "RUB", br: "BRL",
    mx: "MXN", ar: "ARS", cl: "CLP", co: "COP", pe: "PEN", za: "ZAR", ae: "AED",
    sa: "SAR", il: "ILS", eg: "EGP", kr: "KRW", us: "USD", gov: "USD", edu: "USD", mil: "USD"
  };

  // 다국가 접두 기호(명확한 통화 기호)
  const UNAMBIGUOUS_PREFIX_SYMBOLS = [
    ["US$", "USD"], ["U$S", "USD"], ["USD$", "USD"],
    ["CA$", "CAD"], ["C$", "CAD"], ["CAN$", "CAD"],
    ["AU$", "AUD"], ["A$", "AUD"],
    ["NZ$", "NZD"], ["HK$", "HKD"],
    ["NT$", "TWD"], ["NTD$", "TWD"], ["TW$", "TWD"],
    ["SG$", "SGD"], ["S$", "SGD"],
    ["MX$", "MXN"], ["Mex$", "MXN"],
    ["R$", "BRL"], ["RD$", "DOP"], ["CL$", "CLP"], ["AR$", "ARS"], ["COL$", "COP"], ["U$", "UYU"],
    ["CN¥", "CNY"], ["CN￥", "CNY"], ["JP¥", "JPY"], ["JP￥", "JPY"],
    ["RMB¥", "CNY"], ["RMB￥", "CNY"], ["RMB", "CNY"],
    ["₱", "PHP"], ["฿", "THB"], ["₫", "VND"], ["€", "EUR"], ["£", "GBP"], ["₹", "INR"],
    ["₽", "RUB"], ["₺", "TRY"], ["₪", "ILS"], ["₴", "UAH"], ["₦", "NGN"], ["₸", "KZT"],
    ["₡", "CRC"], ["₲", "PYG"], ["₵", "GHS"], ["₭", "LAK"], ["₮", "MNT"], ["৳", "BDT"],
    ["RM", "MYR"], ["Rp", "IDR"], ["CHF", "CHF"], ["Fr.", "CHF"], ["SFr.", "CHF"],
    ["zł", "PLN"], ["Kč", "CZK"], ["Ft", "HUF"], ["S/", "PEN"], ["Bs.", "BOB"]
  ];

  // 통화 이름/표기 사전(긴 표현 우선)
  const CURRENCY_NAMES = [
    ["philippine pesos", "PHP"], ["philippine peso", "PHP"], ["필리핀 페소", "PHP"], ["필리핀페소", "PHP"], ["piso", "PHP"],
    ["mexican pesos", "MXN"], ["mexican peso", "MXN"], ["멕시코 페소", "MXN"], ["멕시코페소", "MXN"],
    ["chilean pesos", "CLP"], ["chilean peso", "CLP"], ["칠레 페소", "CLP"],
    ["colombian pesos", "COP"], ["colombian peso", "COP"], ["콜롬비아 페소", "COP"],
    ["argentine pesos", "ARS"], ["argentine peso", "ARS"], ["아르헨티나 페소", "ARS"],
    ["dominican pesos", "DOP"], ["dominican peso", "DOP"], ["도미니카 페소", "DOP"],
    ["uruguayan pesos", "UYU"], ["uruguayan peso", "UYU"], ["우루과이 페소", "UYU"],
    ["cuban pesos", "CUP"], ["cuban peso", "CUP"], ["쿠바 페소", "CUP"],
    ["us dollars", "USD"], ["us dollar", "USD"], ["u.s. dollars", "USD"], ["u.s. dollar", "USD"],
    ["american dollars", "USD"], ["american dollar", "USD"], ["미국 달러", "USD"], ["미국달러", "USD"], ["미화", "USD"], ["불", "USD"], ["달러", "USD"], ["달라", "USD"],
    ["canadian dollars", "CAD"], ["canadian dollar", "CAD"], ["캐나다 달러", "CAD"], ["캐나다달러", "CAD"],
    ["australian dollars", "AUD"], ["australian dollar", "AUD"], ["호주 달러", "AUD"], ["호주달러", "AUD"],
    ["new zealand dollars", "NZD"], ["new zealand dollar", "NZD"], ["뉴질랜드 달러", "NZD"], ["뉴질랜드달러", "NZD"],
    ["hong kong dollars", "HKD"], ["hong kong dollar", "HKD"], ["홍콩 달러", "HKD"], ["홍콩달러", "HKD"],
    ["new taiwan dollars", "TWD"], ["new taiwan dollar", "TWD"], ["taiwan dollars", "TWD"], ["taiwan dollar", "TWD"], ["대만 달러", "TWD"], ["대만달러", "TWD"],
    ["singapore dollars", "SGD"], ["singapore dollar", "SGD"], ["싱가포르 달러", "SGD"], ["싱가포르달러", "SGD"],
    ["japanese yen", "JPY"], ["일본 엔", "JPY"], ["일본엔", "JPY"], ["엔화", "JPY"], ["엔", "JPY"], ["円", "JPY"], ["圓", "JPY"],
    ["chinese yuan", "CNY"], ["renminbi", "CNY"], ["중국 위안", "CNY"], ["중국위안", "CNY"], ["위안화", "CNY"], ["위안", "CNY"], ["인민폐", "CNY"], ["人民币", "CNY"],
    ["태국 바트", "THB"], ["태국바트", "THB"], ["바트", "THB"], ["baht", "THB"], ["บาท", "THB"],
    ["베트남 동", "VND"], ["베트남동", "VND"], ["동화", "VND"], ["đồng", "VND"], ["dong", "VND"],
    ["인도네시아 루피아", "IDR"], ["루피아", "IDR"], ["rupiah", "IDR"],
    ["말레이시아 링깃", "MYR"], ["링깃", "MYR"], ["ringgit", "MYR"],
    ["영국 파운드", "GBP"], ["파운드 스털링", "GBP"], ["파운드", "GBP"], ["pounds sterling", "GBP"], ["pound sterling", "GBP"], ["british pounds", "GBP"], ["british pound", "GBP"], ["gbp", "GBP"], ["pounds", "GBP"], ["pound", "GBP"], ["퀴드", "GBP"],
    ["유로화", "EUR"], ["유로", "EUR"], ["euros", "EUR"], ["euro", "EUR"],
    ["스위스 프랑", "CHF"], ["스위스프랑", "CHF"], ["swiss francs", "CHF"], ["swiss franc", "CHF"],
    ["인도 루피", "INR"], ["인도루피", "INR"], ["indian rupees", "INR"], ["indian rupee", "INR"], ["rupees", "INR"], ["rupee", "INR"],
    ["브라질 헤알", "BRL"], ["헤알", "BRL"], ["brazilian reais", "BRL"], ["brazilian real", "BRL"],
    ["러시아 루블", "RUB"], ["루블", "RUB"], ["russian rubles", "RUB"], ["russian ruble", "RUB"], ["rubles", "RUB"], ["ruble", "RUB"],
    ["튀르키예 리라", "TRY"], ["터키 리라", "TRY"], ["리라", "TRY"], ["turkish lira", "TRY"],
    ["폴란드 즈워티", "PLN"], ["즈워티", "PLN"], ["zloty", "PLN"], ["złoty", "PLN"],
    ["체코 코루나", "CZK"], ["코루나", "CZK"], ["koruna", "CZK"],
    ["헝가리 포린트", "HUF"], ["포린트", "HUF"], ["forint", "HUF"],
    ["스웨덴 크로나", "SEK"], ["swedish krona", "SEK"], ["swedish kronor", "SEK"],
    ["노르웨이 크로네", "NOK"], ["norwegian krone", "NOK"], ["norwegian kroner", "NOK"],
    ["덴마크 크로네", "DKK"], ["danish krone", "DKK"], ["danish kroner", "DKK"],
    ["사우디 리얄", "SAR"], ["saudi riyal", "SAR"], ["사우디리얄", "SAR"],
    ["디르함", "AED"], ["uae dirham", "AED"], ["dirhams", "AED"], ["dirham", "AED"]
  ];

  function isStrictPositiveRate(v) {
    return typeof v === "number" && Number.isFinite(v) && v > 0;
  }

  // 환율 스냅샷(ratesData)이나 환율 맵(rates)에서 해당 코드가 유효한 법정화폐인지 확인
  function isValidFiatCode(code, ratesOrData) {
    if (typeof code !== "string") return false;
    const upper = code.toUpperCase();
    if (!/^[A-Z]{3}$/.test(upper) || NON_FIAT.has(upper)) return false;
    if (ratesOrData && typeof ratesOrData === "object") {
      const primaryRates = ratesOrData.rates && typeof ratesOrData.rates === "object" ? ratesOrData.rates : ratesOrData;
      if (isStrictPositiveRate(primaryRates.KRW) && (upper === "USD" || isStrictPositiveRate(primaryRates[upper]))) return true;
      const suppRates = ratesOrData.supplementary && ratesOrData.supplementary.rates && typeof ratesOrData.supplementary.rates === "object"
        ? ratesOrData.supplementary.rates
        : null;
      if (suppRates && isStrictPositiveRate(suppRates.KRW) && (upper === "USD" || isStrictPositiveRate(suppRates[upper]))) {
        return true;
      }
      return false;
    }
    return KNOWN_FIAT.has(upper);
  }

  function sanitizeRatesMap(rawRates) {
    if (!rawRates || typeof rawRates !== "object" || Array.isArray(rawRates)) return null;
    const clean = {};
    for (const [k, v] of Object.entries(rawRates)) {
      const code = String(k || "").trim().toUpperCase();
      if (/^[A-Z]{3}$/.test(code) && !NON_FIAT.has(code) && isStrictPositiveRate(v)) {
        clean[code] = v;
      }
    }
    clean.USD = 1;
    if (!isStrictPositiveRate(clean.KRW)) return null;
    return clean;
  }

  // 페이지 도메인·언어·근처 텍스트로 모호한 기호($, ¥, 페소, 원/元)의 문맥을 파악
  function inferContext(context) {
    const ctx = context || {};
    const host = String(ctx.hostname || (typeof location !== "undefined" ? location.hostname : "") || "").toLowerCase();
    const lang = String(ctx.lang || (typeof document !== "undefined" && document.documentElement ? document.documentElement.lang : "") || "").toLowerCase();
    const text = String(ctx.nearbyText || "");
    const ocrLang = String(ctx.ocrLang || "").toLowerCase();
    const sourceLang = String(ctx.sourceLang || "").toLowerCase();

    const parts = host.split(".").filter(Boolean);
    const tld = parts.length >= 2 ? parts[parts.length - 1] : "";
    const sld = parts.length >= 3 ? parts[parts.length - 2] : "";
    const domainCurrency = TLD_CURRENCY[tld] || (sld && TLD_CURRENCY[sld]) || null;

    const langParts = lang.split(/[-_]/);
    const primaryLang = langParts[0] || "";
    const region = (langParts[1] || "").toLowerCase();
    const regionCurrency = region && TLD_CURRENCY[region] ? TLD_CURRENCY[region] : null;

    return { host, tld, domainCurrency, primaryLang, region, regionCurrency, text, ocrLang, sourceLang };
  }

  function resolveAmbiguousSymbol(symbol, matchText, fullText, matchStart, matchEnd, ctxInfo) {
    const windowBefore = fullText.slice(Math.max(0, matchStart - 48), matchStart);
    const windowAfter = fullText.slice(matchEnd, Math.min(fullText.length, matchEnd + 48));
    const localWindow = `${windowBefore} ${windowAfter} ${ctxInfo.text || ""}`;

    // 근처에 명시적 ISO 4217 코드가 있으면 우선
    const isoMatch = localWindow.match(/\b(USD|JPY|CNY|CNH|EUR|GBP|CAD|AUD|NZD|HKD|TWD|SGD|PHP|MXN|CLP|COP|ARS|UYU|DOP|CUP|BRL|THB|VND|IDR|MYR|INR|CHF)\b/i);
    if (isoMatch) {
      const code = isoMatch[1].toUpperCase();
      if (symbol === "$") {
        if (["USD", "CAD", "AUD", "NZD", "HKD", "TWD", "SGD", "MXN", "CLP", "COP", "ARS", "UYU", "DOP", "CUP"].includes(code)) return code;
      } else if (symbol === "¥" || symbol === "￥") {
        if (code === "JPY" || code === "CNY" || code === "CNH") return code === "CNH" ? "CNY" : code;
      } else if (symbol === "peso") {
        if (["PHP", "MXN", "CLP", "COP", "ARS", "UYU", "DOP", "CUP"].includes(code)) return code;
      }
    }

    if (symbol === "¥" || symbol === "￥") {
      // 가나나 일본어 표시(税込, 税抜, 円, 엔)가 근처에 있으면 JPY
      if (/[ぁ-ゖァ-ヺ税込税抜円]/.test(localWindow)) return "JPY";
      if (/人民币|元|위안/.test(localWindow)) return "CNY";
      if (ctxInfo.domainCurrency === "JPY" || ctxInfo.regionCurrency === "JPY" || ctxInfo.primaryLang === "ja" || ctxInfo.sourceLang === "ja" || ctxInfo.ocrLang === "jpn" || ctxInfo.ocrLang === "jpn_vert") return "JPY";
      if (ctxInfo.domainCurrency === "CNY" || ctxInfo.regionCurrency === "CNY" || ctxInfo.primaryLang === "zh" || ctxInfo.sourceLang === "zh" || ctxInfo.ocrLang === "chi_sim") return "CNY";
      return null; // 문맥 없는 단독 ¥는 억지로 단정하지 않는다
    }

    if (symbol === "元") {
      if (ctxInfo.domainCurrency === "TWD" || ctxInfo.regionCurrency === "TWD" || /NT\$|台幣|新台幣|대만/.test(localWindow)) return "TWD";
      if (ctxInfo.domainCurrency === "HKD" || ctxInfo.regionCurrency === "HKD" || /HK\$|港幣|홍콩/.test(localWindow)) return "HKD";
      if (ctxInfo.domainCurrency === "CNY" || ctxInfo.regionCurrency === "CNY" || ctxInfo.primaryLang === "zh" || ctxInfo.sourceLang === "zh" || ctxInfo.ocrLang === "chi_sim" || /人民币|위안/.test(localWindow)) return "CNY";
      return null;
    }

    if (symbol === "peso") {
      if (/philippin|필리핀|manila|마닐라|cebu|세부|보홀|보라카이|\bph\b/i.test(localWindow)) return "PHP";
      if (/mexic|멕시코|칸쿤|\bmx\b/i.test(localWindow)) return "MXN";
      if (/chile|칠레/i.test(localWindow)) return "CLP";
      if (/colombi|콜롬비아/i.test(localWindow)) return "COP";
      if (/argentin|아르헨티나/i.test(localWindow)) return "ARS";
      if (/uruguay|우루과이/i.test(localWindow)) return "UYU";
      if (/dominican|도미니카/i.test(localWindow)) return "DOP";
      if (/cuba|쿠바/i.test(localWindow)) return "CUP";
      if (["PHP", "MXN", "CLP", "COP", "ARS", "UYU", "DOP", "CUP"].includes(ctxInfo.domainCurrency)) return ctxInfo.domainCurrency;
      if (["PHP", "MXN", "CLP", "COP", "ARS", "UYU", "DOP", "CUP"].includes(ctxInfo.regionCurrency)) return ctxInfo.regionCurrency;
      return null; // 단독 peso/페소는 국가 문맥 없이는 절대 변환하지 않는다
    }

    if (symbol === "kr") {
      if (ctxInfo.domainCurrency === "SEK" || ctxInfo.regionCurrency === "SEK" || ctxInfo.primaryLang === "sv") return "SEK";
      if (ctxInfo.domainCurrency === "NOK" || ctxInfo.regionCurrency === "NOK" || ctxInfo.primaryLang === "no" || ctxInfo.primaryLang === "nb" || ctxInfo.primaryLang === "nn") return "NOK";
      if (ctxInfo.domainCurrency === "DKK" || ctxInfo.regionCurrency === "DKK" || ctxInfo.primaryLang === "da") return "DKK";
      if (ctxInfo.domainCurrency === "ISK" || ctxInfo.regionCurrency === "ISK" || ctxInfo.primaryLang === "is") return "ISK";
      return null;
    }

    if (symbol === "$") {
      if (/캐나다|canad/i.test(localWindow)) return "CAD";
      if (/호주|오스트레일리아|australia/i.test(localWindow)) return "AUD";
      if (/뉴질랜드|new\s*zealand/i.test(localWindow)) return "NZD";
      if (/홍콩|hong\s*kong/i.test(localWindow)) return "HKD";
      if (/대만|타이완|taiwan/i.test(localWindow)) return "TWD";
      if (/싱가포르|singapore/i.test(localWindow)) return "SGD";
      if (/멕시코|mexic/i.test(localWindow)) return "MXN";
      if (["CAD", "AUD", "NZD", "HKD", "TWD", "SGD", "MXN", "CLP", "COP", "ARS", "UYU"].includes(ctxInfo.domainCurrency)) return ctxInfo.domainCurrency;
      if (["CAD", "AUD", "NZD", "HKD", "TWD", "SGD", "MXN", "CLP", "COP", "ARS", "UYU"].includes(ctxInfo.regionCurrency)) return ctxInfo.regionCurrency;
      // 일반 영어/미국/국제 사이트 및 기본 달러 표기는 USD로 처리(문서화)
      return "USD";
    }

    return null;
  }

  // 숫자 문자열(천단위 구분자·소수점·만/억/만/k/m 단위 포함)을 실제 수치로 변환
  function parseAmountNumber(numStr, multiplierStr, currency, ctxInfo) {
    if (!numStr) return null;
    let s = String(numStr).replace(/[\u00A0\u202F\u2009\s']/g, "");
    if (!s || !/\d/.test(s)) return null;

    // 일본어·중국어·한국어 큰 수 단위 조합 (예: 1万2,000 / 3萬5000 / 2.5만)
    const cjkComplex = s.match(/^(?:(\d+(?:\.\d+)?)億)?(?:(\d+(?:\.\d+)?)[万萬만])?(\d[\d,.]*)?$/);
    if (cjkComplex && (s.includes("億") || /[万萬만]/.test(s))) {
      const oku = cjkComplex[1] ? parseFloat(cjkComplex[1]) * 1e8 : 0;
      const man = cjkComplex[2] ? parseFloat(cjkComplex[2]) * 1e4 : 0;
      const rest = cjkComplex[3] ? parsePlainNumber(cjkComplex[3], currency, ctxInfo) : 0;
      if (rest === null) return null;
      const total = oku + man + rest;
      return applyMultiplier(total, multiplierStr);
    }

    const base = parsePlainNumber(s, currency, ctxInfo);
    if (base === null || !Number.isFinite(base) || base <= 0) return null;
    return applyMultiplier(base, multiplierStr);
  }

  function applyMultiplier(val, multStr) {
    if (!multStr) return val;
    const m = String(multStr).trim().toLowerCase();
    if (m === "만" || m === "万" || m === "萬") return val * 1e4;
    if (m === "억" || m === "億") return val * 1e8;
    if (m === "천" || m === "千") return val * 1e3;
    if (m === "백만") return val * 1e6;
    if (m === "k" || m === "thousand") return val * 1e3;
    if (m === "m" || m === "million" || m === "mio") return val * 1e6;
    if (m === "b" || m === "bn" || m === "billion") return val * 1e9;
    return val;
  }

  function parsePlainNumber(s, currency, ctxInfo) {
    const hasComma = s.includes(",");
    const hasDot = s.includes(".");

    if (hasComma && hasDot) {
      const lastComma = s.lastIndexOf(",");
      const lastDot = s.lastIndexOf(".");
      if (lastComma > lastDot) {
        // 1.234,56 형식 (점=천단위, 쉼표=소수점)
        if (!/^\d{1,3}(\.\d{3})+(,\d{1,4})?$/.test(s)) return null;
        const normalized = s.replace(/\./g, "").replace(",", ".");
        return parseFloat(normalized);
      } else {
        // 1,234.56 형식 (쉼표=천단위, 점=소수점)
        if (!/^\d{1,3}(,\d{3})+(\.\d{1,4})?$/.test(s)) return null;
        const normalized = s.replace(/,/g, "");
        return parseFloat(normalized);
      }
    }

    if (hasComma && !hasDot) {
      const parts = s.split(",");
      // 여러 개의 쉼표: 반드시 천단위 (예: 1,234,567)
      if (parts.length > 2) {
        if (!/^\d{1,3}(,\d{3})+$/.test(s)) return null;
        return parseFloat(s.replace(/,/g, ""));
      }
      // 쉼표가 하나인 경우: 뒤에 3자리 숫자가 오면 통화/로케일 문맥 확인
      const [intPart, fracPart] = parts;
      if (fracPart.length === 3 && intPart.length >= 1 && intPart.length <= 3 && intPart !== "0") {
        // JPY, USD, GBP, CNY, PHP, THB, KRW 등 영미/아시아권 통화는 1,000이 1000이다.
        // EUR 등 유럽 통화도 1,000처럼 소수점 3자리는 드물고 대개 천단위(1,000 EUR = 1000 EUR).
        // 따라서 1,000 형태는 천단위로 해석한다.
        return parseFloat(intPart + fracPart);
      }
      if (fracPart.length === 1 || fracPart.length === 2) {
        // 12,50 EUR 또는 0,99 € -> 소수점 쉼표
        if (COMMA_DECIMAL_CURRENCIES.has(currency) || intPart === "0" || intPart.length > 3) {
          return parseFloat(`${intPart}.${fracPart}`);
        }
        // 영미권에서도 12,50은 소수점 오타나 유럽식 표기일 수 있으므로 소수점으로 허용
        return parseFloat(`${intPart}.${fracPart}`);
      }
      return null;
    }

    if (!hasComma && hasDot) {
      const parts = s.split(".");
      if (parts.length > 2) {
        // 여러 개의 점: 유럽/베트남/인도네시아 천단위 (예: 1.234.567)
        if (!/^\d{1,3}(\.\d{3})+$/.test(s)) return null;
        return parseFloat(s.replace(/\./g, ""));
      }
      const [intPart, fracPart] = parts;
      if (fracPart.length === 3 && intPart.length >= 1 && intPart.length <= 3 && intPart !== "0") {
        // 1.000 VND / 50.000 IDR / 1.200 EUR(유럽 로케일에서 천단위 점)
        if (ZERO_DECIMAL_CURRENCIES.has(currency) || COMMA_DECIMAL_CURRENCIES.has(currency)) {
          return parseFloat(intPart + fracPart);
        }
      }
      if (fracPart.length > 4) return null;
      return parseFloat(s);
    }

    if (!/^\d+$/.test(s)) return null;
    return parseFloat(s);
  }

  // 날짜·시간·버전·모델번호·전화번호·단순 크기/비율·PHP 프로그래밍 버전 등 통화가 아닌 숫자 오탐 방지
  function isFalsePositiveMatch(fullText, start, end, rawMatch, currency) {
    const before = fullText.slice(Math.max(0, start - 24), start);
    const after = fullText.slice(end, Math.min(fullText.length, end + 24));
    // 이미 원화 환산 주석이 붙어 있는 경우 중복 주석 금지
    if (/^\s*\(\s*약\s*[\d,]+원\s*\)/.test(after)) return true;
    if (/약\s*[\d,]+원/.test(rawMatch)) return true;
    // 버전 번호 (v1.2, ver 2.0)
    if (/(?:^|[\s(])(?:v|ver|version)\s*$/i.test(before)) return true;
    // 날짜/시간 문맥 (2024-10-17, 10/17/2024)
    if (/[-/]\d{1,4}$/.test(before) || /^\d{1,4}[-/]/.test(after)) return true;
    // 퍼센트, 온도, 크기 단위 등이 바로 뒤에 붙은 경우
    if (/^\s*(?:%|℃|°C|°F|px|em|rem|cm|mm|km|kg|mg|gb|mb|tb|kb|hz|mhz|ghz)\b/i.test(after)) return true;
    // PHP 프로그래밍 언어 버전 표기 방지 (예: PHP 8.2, PHP 8.3.1, PHP 7.4, PHP 5.6, PHP 8.x)
    if (currency === "PHP") {
      if (/^PHP\s+[4578]\.\d(?:\.\d+)?$/i.test(rawMatch.trim())) return true;
      if (/^\.\d/.test(after)) return true;
      if (/(?:laravel|symfony|wordpress|composer|apache|nginx|mysql|zend|ext-|php\.ini|runtime|version|버전)\s*$/i.test(before)) return true;
      if (/^\s*(?:fpm|cli|cgi|xdebug|extension|버전|이상|이하|지원)\b/i.test(after)) return true;
    }
    return false;
  }

  // 텍스트에서 외화 금액 스팬들을 찾아낸다.
  // 반환 배열의 각 항목: { start, end, raw, amount, currency, krw, formatted, sourceProvider }
  function findForeignAmounts(text, ratesData, context) {
    if (typeof text !== "string" || !text || text.length > 20000) return [];
    const ctxInfo = inferContext(context);
    const candidates = [];

    const NUM_CORE = "(?:\\d+億)?(?:\\d+(?:\\.\\d+)?[万萬])?(?:\\d{1,3}(?:[.,\\u00A0\\u202F'\\s]\\d{3})+(?:[.,]\\d{1,4})?|\\d+(?:[.,]\\d{1,4})?)";
    const MULT = "(?:\\s*(?:백만|만|억|천|万|萬|億|千|million|billion|thousand|mio|bn|k|m|b))?";

    // 1) 명시적 ISO 4217 대문자 코드가 앞이나 뒤에 오는 경우 (예: USD 19.99, 1,234.56 EUR, 100 JPY, ALL 500, 50 PEN, 100 MAD)
    // 유효한 법정화폐 ISO 코드는 일반 영단어(ALL, TOP, PEN, MAD, COP, CUP, SOS, BAM, AMD 등)와 철자가 겹쳐도 배제하지 않는다.
    const isoBeforeRe = new RegExp(`(?<![A-Za-z])([A-Z]{3})\\s*(?:[USCAZHKNTW$¥￥€£₱฿₫₹₽₺₪₴₦]+\\s*)?(${NUM_CORE})${MULT}(?![\\dA-Za-z])`, "g");
    let m;
    while ((m = isoBeforeRe.exec(text)) !== null) {
      const code = m[1].toUpperCase();
      if (code === "KRW" || !isValidFiatCode(code, ratesData)) continue;
      const multMatch = m[0].slice(m[0].indexOf(m[2]) + m[2].length);
      const amount = parseAmountNumber(m[2], multMatch, code, ctxInfo);
      if (!isPlausibleAmount(amount)) continue;
      candidates.push({ start: m.index, end: m.index + m[0].length, raw: m[0], amount, currency: code, priority: 3 });
    }

    const isoAfterRe = new RegExp(`(?<![A-Za-z\\d])(?:(?:US\\$|CA\\$|AU\\$|NZ\\$|HK\\$|NT\\$|SG\\$|C\\$|A\\$|S\\$|R\\$|[$¥￥€£₱฿₫₹₽₺₪₴₦])\\s*)?(${NUM_CORE})(${MULT})\\s*([A-Z]{3})(?![A-Za-z])`, "g");
    while ((m = isoAfterRe.exec(text)) !== null) {
      const code = m[3].toUpperCase();
      if (code === "KRW" || !isValidFiatCode(code, ratesData)) continue;
      const amount = parseAmountNumber(m[1], m[2], code, ctxInfo);
      if (!isPlausibleAmount(amount)) continue;
      candidates.push({ start: m.index, end: m.index + m[0].length, raw: m[0], amount, currency: code, priority: 3 });
    }

    // 2) 명확한 다글자/단독 통화 기호가 앞에 오는 경우 (US$, NT$, HK$, €, £, ₱, ฿, ₫, ₹, RM, Rp, CHF 등)
    const prefixEscaped = UNAMBIGUOUS_PREFIX_SYMBOLS
      .slice()
      .sort((a, b) => b[0].length - a[0].length)
      .map(([sym]) => sym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|");
    const prefixSymRe = new RegExp(`(?<![A-Za-z])(${prefixEscaped})\\s*(${NUM_CORE})(${MULT})(?:\\s*([A-Z]{3}))?(?![\\d])`, "g");
    while ((m = prefixSymRe.exec(text)) !== null) {
      const sym = m[1];
      const entry = UNAMBIGUOUS_PREFIX_SYMBOLS.find(([s]) => s === sym);
      if (!entry) continue;
      let code = entry[1];
      if (m[4] && isValidFiatCode(m[4], ratesData)) {
        code = m[4].toUpperCase();
      }
      if (code === "KRW" || !isValidFiatCode(code, ratesData)) continue;
      const amount = parseAmountNumber(m[2], m[3], code, ctxInfo);
      if (!isPlausibleAmount(amount)) continue;
      candidates.push({ start: m.index, end: m.index + m[0].length, raw: m[0], amount, currency: code, priority: 2 });
    }

    // 3) 명확한 통화 기호가 뒤에 오는 경우 (예: 19,99 €, 1.234,56 €, 50.000 ₫, 100฿, 25£)
    const suffixSymRe = new RegExp(`(?<![\\dA-Za-z])(${NUM_CORE})(${MULT})\\s*([€£₱฿₫₹₽₺₪₴₦])`, "g");
    const SUFFIX_MAP = { "€": "EUR", "£": "GBP", "₱": "PHP", "฿": "THB", "₫": "VND", "₹": "INR", "₽": "RUB", "₺": "TRY", "₪": "ILS", "₴": "UAH", "₦": "NGN" };
    while ((m = suffixSymRe.exec(text)) !== null) {
      const code = SUFFIX_MAP[m[3]];
      if (!code || !isValidFiatCode(code, ratesData)) continue;
      const amount = parseAmountNumber(m[1], m[2], code, ctxInfo);
      if (!isPlausibleAmount(amount)) continue;
      candidates.push({ start: m.index, end: m.index + m[0].length, raw: m[0], amount, currency: code, priority: 2 });
    }

    // 4) 모호한 기호 ($, ¥, ￥) 앞/뒤
    const ambigPrefixRe = new RegExp(`(?<![A-Za-z])([$¥￥])\\s*(${NUM_CORE})(${MULT})(?![\\d])`, "g");
    while ((m = ambigPrefixRe.exec(text)) !== null) {
      const sym = m[1];
      const code = resolveAmbiguousSymbol(sym, m[0], text, m.index, m.index + m[0].length, ctxInfo);
      if (!code || code === "KRW" || !isValidFiatCode(code, ratesData)) continue;
      const amount = parseAmountNumber(m[2], m[3], code, ctxInfo);
      if (!isPlausibleAmount(amount)) continue;
      candidates.push({ start: m.index, end: m.index + m[0].length, raw: m[0], amount, currency: code, priority: 1 });
    }

    // 5) 일본어/중국어/한국어/영어 통화 이름·단위 표기 (예: 1,980円, 1,980엔, 100달러, 50유로, 250필리핀 페소, 300 pesos)
    const namesSorted = CURRENCY_NAMES.slice().sort((a, b) => b[0].length - a[0].length);
    const namesPattern = namesSorted.map(([n]) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    const nameAfterRe = new RegExp(`(?<![\\d])(${NUM_CORE})(${MULT})\\s*(${namesPattern}|pesos?|페소|元)(?![\\p{L}])`, "giu");
    while ((m = nameAfterRe.exec(text)) !== null) {
      const rawUnit = m[3].toLowerCase();
      let code = null;
      if (rawUnit === "peso" || rawUnit === "pesos" || rawUnit === "페소") {
        code = resolveAmbiguousSymbol("peso", m[0], text, m.index, m.index + m[0].length, ctxInfo);
      } else if (rawUnit === "元") {
        code = resolveAmbiguousSymbol("元", m[0], text, m.index, m.index + m[0].length, ctxInfo);
      } else {
        const entry = namesSorted.find(([n]) => n.toLowerCase() === rawUnit);
        code = entry ? entry[1] : null;
      }
      if (!code || code === "KRW" || !isValidFiatCode(code, ratesData)) continue;
      const amount = parseAmountNumber(m[1], m[2], code, ctxInfo);
      if (!isPlausibleAmount(amount)) continue;
      candidates.push({ start: m.index, end: m.index + m[0].length, raw: m[0], amount, currency: code, priority: 2 });
    }

    // 한국어 조사가 바로 붙은 통화명 (예: 1,500엔에, 20달러로, 100유로부터, 50위안만)
    const koParticleAfterRe = new RegExp(`(?<![\\d])(${NUM_CORE})(${MULT})\\s*(미국\\s*달러|캐나다\\s*달러|호주\\s*달러|홍콩\\s*달러|대만\\s*달러|싱가포르\\s*달러|필리핀\\s*페소|멕시코\\s*페소|쿠바\\s*페소|달러|달라|엔화|엔|위안화|위안|유로화|유로|파운드|바트|루피아|링깃|루피|루블|리라|헤알|페소)(?=(?:에|은|는|이|가|을|를|도|만|부터|까지|씩|정도|가량|쯤|짜리|어치|로|으로|와|과|이나|나|이며|고|라도)(?:$|[^\\p{L}]))`, "gu");
    while ((m = koParticleAfterRe.exec(text)) !== null) {
      const unitText = m[3].replace(/\s+/g, " ").trim();
      let code = null;
      if (unitText === "페소") {
        code = resolveAmbiguousSymbol("peso", m[0], text, m.index, m.index + m[0].length, ctxInfo);
      } else {
        const entry = namesSorted.find(([n]) => n === unitText);
        code = entry ? entry[1] : null;
      }
      if (!code || code === "KRW" || !isValidFiatCode(code, ratesData)) continue;
      const amount = parseAmountNumber(m[1], m[2], code, ctxInfo);
      if (!isPlausibleAmount(amount)) continue;
      candidates.push({ start: m.index, end: m.index + m[0].length, raw: m[0], amount, currency: code, priority: 2 });
    }

    // 겹치는 후보 정리: 우선순위가 높거나 스팬이 더 긴 쪽을 선택
    candidates.sort((a, b) => a.start - b.start || b.priority - a.priority || (b.end - b.start) - (a.end - a.start));
    const accepted = [];
    for (const c of candidates) {
      if (isFalsePositiveMatch(text, c.start, c.end, c.raw, c.currency)) continue;
      const overlaps = accepted.some((a) => c.start < a.end && c.end > a.start);
      if (overlaps) {
        const idx = accepted.findIndex((a) => c.start < a.end && c.end > a.start);
        if (idx >= 0) {
          const prev = accepted[idx];
          if (c.priority > prev.priority || (c.priority === prev.priority && (c.end - c.start) > (prev.end - prev.start))) {
            accepted[idx] = c;
          }
        }
        continue;
      }
      accepted.push(c);
    }

    accepted.sort((a, b) => a.start - b.start);
    return accepted.map((c) => {
      const conv = convertToKrwWithSource(c.amount, c.currency, ratesData);
      const krw = conv ? conv.krw : null;
      const formatted = krw !== null ? formatKrw(krw) : null;
      return { ...c, krw, formatted, sourceProvider: conv ? conv.provider : null };
    });
  }

  function isPlausibleAmount(amount) {
    return Number.isFinite(amount) && amount > 0 && amount < 1e14;
  }

  // 교차 환율 계산: 각 스냅샷은 반드시 자기 자신의 KRW와 외화 환율 쌍으로만 계산한다(1순위 KRW와 보조 스냅샷 외화를 절대 섞지 않음).
  // 1순위 스냅샷에 있는 통화는 1순위로 계산하고, 1순위에 없는 법정화폐(IRR/CUP/SYP/KPW/XCG/ZWG 등)만 보조 일별 스냅샷으로 계산한다.
  function convertToKrwWithSource(amount, currency, ratesOrData) {
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || !ratesOrData || typeof ratesOrData !== "object") return null;
    const code = String(currency || "").toUpperCase();
    if (code === "KRW" || !/^[A-Z]{3}$/.test(code) || NON_FIAT.has(code)) return null;

    const primaryRates = ratesOrData.rates && typeof ratesOrData.rates === "object" ? ratesOrData.rates : ratesOrData;
    const primaryProvider = ratesOrData.provider || "exchangerate.dev";
    const krw1 = primaryRates.KRW;
    const cur1 = code === "USD" ? 1 : primaryRates[code];
    if (isStrictPositiveRate(krw1) && isStrictPositiveRate(cur1)) {
      const krw = (amount * krw1) / cur1;
      if (isStrictPositiveRate(krw)) return { krw, provider: primaryProvider };
    }

    // 1순위에 해당 통화가 없을 때만 보조 스냅샷(supplementary)의 자체 KRW·외화 환율로 계산
    const supp = ratesOrData.supplementary;
    if (supp && supp.rates && typeof supp.rates === "object") {
      const krw2 = supp.rates.KRW;
      const cur2 = code === "USD" ? 1 : supp.rates[code];
      if (isStrictPositiveRate(krw2) && isStrictPositiveRate(cur2)) {
        const krw = (amount * krw2) / cur2;
        if (isStrictPositiveRate(krw)) return { krw, provider: supp.provider || "fawazahmed0" };
      }
    }
    return null;
  }

  function convertToKrw(amount, currency, ratesOrData) {
    const res = convertToKrwWithSource(amount, currency, ratesOrData);
    return res ? res.krw : null;
  }

  function formatKrw(krw) {
    if (!Number.isFinite(krw) || krw <= 0) return null;
    let rounded;
    if (krw >= 100) {
      rounded = Math.round(krw);
    } else if (krw >= 1) {
      rounded = Math.round(krw);
    } else {
      rounded = Math.max(1, Math.round(krw));
    }
    return `약 ${rounded.toLocaleString("ko-KR")}원`;
  }

  function formatKrwInline(krw) {
    const f = formatKrw(krw);
    return f ? `(${f})` : null;
  }

  // OCR 항목에서 각 외화 금액에 대응하는 글자 상자(glyph box) 영역을 계산
  function locateAmountBoxesInOcrItem(item, matches) {
    if (!item || !Array.isArray(matches) || !matches.length) return [];
    const text = String(item.o || item.t || "");
    const glyphs = Array.isArray(item.g) ? item.g : [];
    const noSpaceChars = [];
    for (let i = 0; i < text.length; i += 1) {
      if (!/\s/.test(text[i])) noSpaceChars.push(i);
    }

    return matches.map((m) => {
      if (glyphs.length > 0) {
        let gStart = 0;
        let gEnd = glyphs.length - 1;
        if (glyphs.length === noSpaceChars.length && noSpaceChars.length > 0) {
          // 공백을 제외한 문자 인덱스와 glyph 배열 매핑
          const firstIdx = noSpaceChars.findIndex((charPos) => charPos >= m.start);
          let lastIdx = -1;
          for (let k = noSpaceChars.length - 1; k >= 0; k -= 1) {
            if (noSpaceChars[k] < m.end) { lastIdx = k; break; }
          }
          if (firstIdx >= 0 && lastIdx >= firstIdx) {
            gStart = firstIdx;
            gEnd = Math.min(glyphs.length - 1, lastIdx);
          }
        } else if (text.length > 0) {
          // 비율로 근사 매핑
          gStart = Math.max(0, Math.min(glyphs.length - 1, Math.floor((m.start / text.length) * glyphs.length)));
          gEnd = Math.max(gStart, Math.min(glyphs.length - 1, Math.ceil((m.end / text.length) * glyphs.length) - 1));
        }
        const slice = glyphs.slice(gStart, gEnd + 1).filter((b) => Array.isArray(b) && b.length === 4);
        if (slice.length > 0) {
          const x0 = Math.min(...slice.map((b) => b[0]));
          const y0 = Math.min(...slice.map((b) => b[1]));
          const x1 = Math.max(...slice.map((b) => b[0] + b[2]));
          const y1 = Math.max(...slice.map((b) => b[1] + b[3]));
          return { ...m, box: { x: x0, y: y0, w: Math.max(0.01, x1 - x0), h: Math.max(0.01, y1 - y0) } };
        }
      }
      // glyph 상자가 없으면 문단 상자 기준에서 여러 금액일 경우 가로 분할
      const count = matches.length;
      const idx = matches.indexOf(m);
      const subW = item.w / count;
      return {
        ...m,
        box: {
          x: item.x + subW * idx,
          y: item.y,
          w: subW,
          h: item.h
        }
      };
    });
  }

  function formatRateDate(ratesData) {
    if (!ratesData) return "";
    const raw = ratesData.observedAt || ratesData.date || "";
    if (!raw) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(raw))) return String(raw);
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  globalThis.BarobogiCurrency = {
    NON_FIAT,
    KNOWN_FIAT,
    isValidFiatCode,
    sanitizeRatesMap,
    findForeignAmounts,
    convertToKrw,
    convertToKrwWithSource,
    formatKrw,
    formatKrwInline,
    locateAmountBoxesInOcrItem,
    formatRateDate
  };
})();
