#!/usr/bin/env bash
# 바로보기 웹 번역 — 빌드·검증·패키지 스크립트(Chrome·Whale 두 패키지를 같은 소스에서 만든다).
# 1) 모든 .js/.mjs 문법 검사(node --check, ES 모듈은 모듈로 검사)
# 2) 원본 manifest.json·HTML·Worker·importScripts·import·WASM 경로가 가리키는 파일이 실제로 있는지 확인
# 3) 원격 실행 코드가 없는지 확인(HTML script src, importScripts, Worker, import, CSP), 모델 Worker가 WASM 경로를
#    패키지 안으로 고정하고 네트워크를 막는지 확인, 고정 모델 명세(리비전·파일 7개·총 639,977,588바이트) 확인
# 4) 브라우저별 manifest를 만들어 검증한다. 두 브라우저 모두 action 팝업 + 숨은 엔진 문서(offscreen 권한)로 같은 흐름이며
#    보이는 엔진 창·사이드패널은 없다. Chrome만 minimum_chrome_version 116을 두고, Whale은 버전 번호 체계가 달라 그 키를 뺀다.
# 5) output/Barobogi-Windows-Chrome-<버전>.zip, output/Barobogi-Windows-Whale-<버전>.zip 생성(최상위에 manifest.json,
#    설치 안내 README.txt는 루트 README.md 앞에 "이 ZIP은 어느 브라우저용인지·설치 절 번호" 머리말을 붙여 매번 새로 만든다).
#    모델 가중치는 넣지 않는다(설치 후 첫 실행 때 내려받음). 다른 버전의 기존 ZIP은 지우지 않는다.
# 추가 무결성 검사: 자동 OCR 언어 데이터(ocr.js AUTO_TESS·VERTICAL_TESS) 존재와 jpn_vert 하위 언어 포함, ocr.js PT_VERTICAL_TEXT가
#    core wasm의 실제 enum 값(내보낸 함수 본문)과 같은지, manifest 버전이 README.md·help.html과 일치,
#    popup.js가 $("id")로 찾는 요소가 popup.html에 실제로 있는지,
#    엔진 문서(engine.html이 싣는 직접 작성 스크립트)와 Worker가 chrome.runtime(connect·getURL·onMessage·id) 외 확장 API를 쓰지 않는지,
#    배경이 offscreen 문서를 정확한 주소로 확인·생성하는지(WORKERS·BLOBS), 보이는 창·사이드패널·설치 때 탭 열기 경로가 남지 않았는지,
#    ZIP 안 manifest 버전이 빌드 버전과 같은지.
# 테스트 코드·러너는 두지 않는다. 이 스크립트의 문법·자원 검사만 빌드 확인 수단이다.
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
EXT_DIR="$ROOT_DIR/extension"
OUT_DIR="$ROOT_DIR/output"
STAGE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/barobogi-build.XXXXXXXX")" || exit 1
[[ -n "$STAGE_DIR" && -d "$STAGE_DIR" ]] || exit 1
STAGE_DIR="$(cd "$STAGE_DIR" && pwd -P)" || exit 1
case "$STAGE_DIR" in
  /|"$ROOT_DIR"|"$EXT_DIR"|"$OUT_DIR") echo "Unsafe build staging directory" >&2; exit 1 ;;
esac
trap 'rm -rf -- "$STAGE_DIR"' EXIT

VERSION="$(node -e "console.log(require('$EXT_DIR/manifest.json').version)")"
echo "==> 바로보기 웹 번역 $VERSION 빌드 검증"

echo "==> 1) JavaScript 문법 검사(node --check)"
# ES 모듈(import/export 문을 쓰는 파일)은 .mjs로 복사해 모듈 문법으로 검사한다.
MODULE_FILES=("engine/model-worker.js" "vendor/transformers/transformers.min.js")
fail=0
while IFS= read -r -d '' file; do
  rel="${file#$EXT_DIR/}"
  target="$file"
  for m in "${MODULE_FILES[@]}"; do
    if [ "$rel" = "$m" ]; then target="$STAGE_DIR/check-$(basename "$file" .js).mjs"; cp "$file" "$target"; fi
  done
  if ! node --check "$target" 2>"$STAGE_DIR/check-err"; then
    echo "   [실패] $rel"; cat "$STAGE_DIR/check-err"; fail=1
  fi
done < <(find "$EXT_DIR" -type f \( -name "*.js" -o -name "*.mjs" \) -print0)
if [ "$fail" -ne 0 ]; then echo "==> 문법 검사 실패"; exit 1; fi
echo "   모든 .js/.mjs 파일 문법 검사 통과"

echo "==> 2~3) 참조 자원·원격 코드·모델 명세 확인"
EXT_DIR="$EXT_DIR" node <<'NODE'
const fs = require("fs");
const path = require("path");
const root = process.env.EXT_DIR;
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(root, rel));
const fail = (msg) => { console.error("   [실패] " + msg); process.exit(1); };
const manifest = JSON.parse(read("manifest.json"));

// manifest 기본 형식
if (manifest.manifest_version !== 3) fail("manifest_version 3이어야 합니다.");
const hostLike = (p) => p === "<all_urls>" || p.includes("://");
for (const key of ["permissions", "optional_permissions"]) {
  const bad = (manifest[key] || []).filter(hostLike);
  if (bad.length) fail(`MV3는 호스트 패턴을 ${key}에 둘 수 없습니다: ${bad.join(", ")}`);
}
const csp = manifest.content_security_policy?.extension_pages || "";
if (/https?:|\*/.test(csp)) fail("CSP에 원격 출처가 있습니다: " + csp);
if (!/'wasm-unsafe-eval'/.test(csp)) fail("CSP에 'wasm-unsafe-eval'이 없어 WASM(OCR·번역 모델)이 실행되지 않습니다.");

// manifest가 가리키는 파일
const must = new Set();
Object.values(manifest.icons || {}).forEach((p) => must.add(p));
must.add(manifest.action.default_popup);
Object.values(manifest.action.default_icon || {}).forEach((p) => must.add(p));
must.add(manifest.background.service_worker);
must.add("engine.html"); // offscreen 문서(배경이 createDocument로 연다)
if (manifest.side_panel || manifest.sidebar_action) fail("보이는 사이드패널·사이드바 설정이 남아 있습니다.");
if (!(manifest.permissions || []).includes("offscreen")) fail("offscreen 권한이 없습니다.");
for (const entry of manifest.web_accessible_resources || []) {
  for (const pattern of entry.resources) {
    if (!pattern.includes("*")) { must.add(pattern); continue; }
    const dir = path.join(root, path.dirname(pattern));
    if (!fs.existsSync(dir) || !fs.readdirSync(dir).length) fail("없음(패턴 폴더): " + pattern);
  }
}

// HTML이 가리키는 스크립트·CSS(원격 script 금지)
for (const html of ["popup.html", "engine.html", "help.html"]) {
  const text = read(html);
  for (const m of text.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) {
    if (/^(https?:)?\/\//.test(m[1])) fail(`${html}: 원격 스크립트 ${m[1]}`);
    must.add(m[1]);
  }
  for (const m of text.matchAll(/<link[^>]*\shref="([^"]+)"/g)) {
    if (/^(https?:)?\/\//.test(m[1])) fail(`${html}: 원격 스타일 ${m[1]}`);
    must.add(m[1]);
  }
  if (/\son[a-z]+="/i.test(text)) fail(`${html}: 인라인 이벤트 처리기는 MV3 CSP에서 막힙니다.`);
  if (/<script(?![^>]*\ssrc=)[^>]*>/i.test(text)) fail(`${html}: 인라인 스크립트는 MV3 CSP에서 막힙니다.`);
}

// 직접 작성한 코드: Worker·importScripts·import 경로, 원격 실행 코드 금지
const ownJs = [];
const walk = (dir) => {
  for (const name of fs.readdirSync(path.join(root, dir))) {
    const rel = path.join(dir, name);
    if (fs.statSync(path.join(root, rel)).isDirectory()) { if (!["vendor", "ocr", "fonts", "icons"].includes(rel)) walk(rel); }
    else if (rel.endsWith(".js")) ownJs.push(rel);
  }
};
walk("");
for (const rel of ownJs) {
  const text = read(rel);
  for (const m of text.matchAll(/new Worker\(chrome\.runtime\.getURL\("([^"]+)"\)/g)) must.add(m[1]);
  if (/new Worker\(\s*["'`]https?:/.test(text)) fail(`${rel}: 원격 Worker`);
  const imports = text.match(/importScripts\(([^)]*)\)/);
  if (imports) {
    for (const m of imports[1].matchAll(/"([^"]+)"/g)) {
      if (/^https?:/.test(m[1])) fail(`${rel}: 원격 importScripts ${m[1]}`);
      must.add(path.join(path.dirname(rel), m[1]));
    }
  }
  for (const m of text.matchAll(/^import\s+(?:[^"']*\sfrom\s+)?["']([^"']+)["'];?$/gm)) {
    if (/^https?:/.test(m[1])) fail(`${rel}: 원격 import ${m[1]}`);
    must.add(path.join(path.dirname(rel), m[1]));
  }
  for (const m of text.matchAll(/new URL\("([^"]+)", import\.meta\.url\)/g)) must.add(path.join(path.dirname(rel), m[1]));
  if (/\beval\(|new Function\(/.test(text)) fail(`${rel}: eval/new Function 사용`);
  if (/import\(\s*["'`]https?:/.test(text)) fail(`${rel}: 원격 동적 import`);
}

// 모델 Worker: WASM 경로를 패키지 안으로 고정하고, 단일 스레드, 네트워크 차단, 브라우저 기본 캐시 끔
const mw = read("engine/model-worker.js");
for (const needle of ["env.backends.onnx.wasm.wasmPaths = {", "numThreads = 1", "env.allowLocalModels = false",
                      "env.useBrowserCache = false", "env.useCustomCache = true", "self.fetch = "]) {
  if (!mw.includes(needle)) fail("model-worker.js에 필요한 설정이 없습니다: " + needle);
}
// 번들 안 기본 CDN 문자열은 wasmPaths가 비어 있을 때만 쓰이는 기본값이다. 다른 원격 실행 주소가 생기면 막는다.
const vendorText = read("vendor/transformers/transformers.min.js");
const vendorUrls = [...new Set(vendorText.match(/https?:\/\/[A-Za-z0-9.\/_@-]+/g) || [])];
const allowedVendorUrls = /^(https:\/\/cdn\.jsdelivr\.net\/npm\/|https:\/\/huggingface\.co\/|https:\/\/developer\.mozilla\.org\/|https:\/\/gist\.github\.com\/|https:\/\/github\.com\/huggingface\/|https:\/\/web\.dev\/)/;
const unexpected = vendorUrls.filter((u) => !allowedVendorUrls.test(u));
if (unexpected.length) fail("transformers.min.js에 예상하지 못한 원격 주소: " + unexpected.join(", "));

// 고정 모델 명세
eval(read("engine/model-spec.js")); // 빌드 검사용으로 명세 파일만 평가(확장 실행 코드에는 eval 없음)
const spec = globalThis.BAROBOGI_MODEL;
if (!/^[0-9a-f]{40}$/.test(spec.revision)) fail("모델 리비전이 40자리 커밋 해시가 아닙니다.");
const expected = ["config.json", "generation_config.json", "special_tokens_map.json", "tokenizer_config.json", "tokenizer.json",
                  "onnx/encoder_model_quantized.onnx", "onnx/decoder_model_merged_quantized.onnx"];
if (spec.files.map((f) => f.path).join("|") !== expected.join("|")) fail("모델 파일 목록이 고정 목록과 다릅니다.");
if (globalThis.BAROBOGI_MODEL_TOTAL !== 639977588) fail("모델 총 크기가 639,977,588바이트가 아닙니다: " + globalThis.BAROBOGI_MODEL_TOTAL);
for (const f of spec.files) if (!(f.sha256 ? /^[0-9a-f]{64}$/.test(f.sha256) : /^[0-9a-f]{40}$/.test(f.gitSha1))) fail("해시 형식 오류: " + f.path);
if (!globalThis.BAROBOGI_MODEL_URL("x").startsWith(`https://huggingface.co/${spec.id}/resolve/${spec.revision}/`)) fail("모델 URL이 고정 리비전이 아닙니다.");

// OCR: ocr.js가 고른 정확한 core 파일과 언어 데이터
const ocrSrc = read("engine/ocr.js");
const core = ocrSrc.match(/corePath:\s*baseUrl\("([^"]+)"\)/);
if (!core || core[1].endsWith("/")) fail("ocr.js corePath는 정확한 core 파일을 가리켜야 합니다.");
must.add(core[1]);
const worker = ocrSrc.match(/workerPath:\s*baseUrl\("([^"]+)"\)/);
if (worker) must.add(worker[1]);
for (const m of ocrSrc.matchAll(/tess: "([a-z_]+)"/g)) must.add(`ocr/lang/${m[1]}.traineddata.gz`);
const autoTess = ocrSrc.match(/const AUTO_TESS = \[([^\]]+)\]/);
const vertTess = ocrSrc.match(/const VERTICAL_TESS = "([a-z_]+)"/);
if (!autoTess || !vertTess) fail("ocr.js에 AUTO_TESS·VERTICAL_TESS가 없습니다(자동 다국어 OCR).");
const autoLangs = [...autoTess[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
for (const lang of ["eng", "kor", "jpn", "chi_sim"]) if (!autoLangs.includes(lang)) fail("자동 OCR 언어에 빠짐: " + lang);
for (const lang of [...autoLangs, vertTess[1]]) must.add(`ocr/lang/${lang}.traineddata.gz`);
// jpn 데이터의 하위 언어 설정(tessedit_load_sublangs jpn_vert)이 동작하려면 jpn_vert가 같은 가로 Worker에 실려야 한다.
if (!autoLangs.includes("jpn_vert") || autoLangs.indexOf("jpn_vert") < autoLangs.indexOf("jpn")) fail("자동 OCR 언어에 jpn 다음 jpn_vert(하위 언어)가 없습니다.");
// ocr.js의 PT_VERTICAL_TEXT가 패키지 core wasm의 실제 enum 값과 같은지: 내보낸 함수 본문(i32.const N)을 읽어 확인한다.
{
  const coreText = read(core[1]);
  const exportName = (coreText.match(/_emscripten_enum_PolyBlockType_PT_VERTICAL_TEXT=\w+=c\.(\w+)/) || [])[1];
  const start = coreText.indexOf('Ga("AGFzbQ');
  if (!exportName || start < 0) fail("core wasm에서 PolyBlockType 내보내기를 찾지 못했습니다.");
  const wasm = Buffer.from(coreText.slice(start + 4, coreText.indexOf('"', start + 4)), "base64");
  if (!wasm.includes(Buffer.from('"blocktype": '))) fail("core wasm JSON 출력에 blocktype 필드가 없습니다.");
  const leb = (p) => { let r = 0, sh = 0, x; do { x = wasm[p++]; r |= (x & 0x7f) << sh; sh += 7; } while (x & 0x80); return [r >>> 0, p]; };
  const sections = {};
  for (let p = 8; p < wasm.length;) { const id = wasm[p++]; const [size, q] = leb(p); sections[id] = [q, size]; p = q + size; }
  const name = (p) => { const [n, q] = leb(p); return [wasm.slice(q, q + n).toString(), q + n]; };
  let [p, ] = sections[2]; let count; [count, p] = leb(p); let importedFns = 0;
  for (let i = 0; i < count; i += 1) {
    [, p] = name(p); [, p] = name(p); const kind = wasm[p++];
    if (kind === 0) { [, p] = leb(p); importedFns += 1; }
    else if (kind === 1) { p += 1; let fl; [fl, p] = leb(p); [, p] = leb(p); if (fl & 1) [, p] = leb(p); }
    else if (kind === 2) { let fl; [fl, p] = leb(p); [, p] = leb(p); if (fl & 1) [, p] = leb(p); }
    else if (kind === 3) p += 2;
    else { p += 1; [, p] = leb(p); }
  }
  [p, ] = sections[7]; [count, p] = leb(p); let fnIndex = -1;
  for (let i = 0; i < count; i += 1) { let n; [n, p] = name(p); const kind = wasm[p++]; let idx; [idx, p] = leb(p); if (kind === 0 && n === exportName) fnIndex = idx; }
  [p, ] = sections[10]; [count, p] = leb(p); let body = null;
  for (let i = 0; i < count; i += 1) { let size; [size, p] = leb(p); if (i === fnIndex - importedFns) body = wasm.slice(p, p + size); p += size; }
  // 본문 모양: 지역 변수 0개, i32.const N(0x41 N), end(0x0b)
  if (!body || body.length !== 4 || body[0] !== 0 || body[1] !== 0x41 || body[3] !== 0x0b) fail("PT_VERTICAL_TEXT 함수 본문을 해석하지 못했습니다.");
  const declared = Number((ocrSrc.match(/const PT_VERTICAL_TEXT = (\d+);/) || [])[1]);
  if (body[2] !== declared) fail(`ocr.js PT_VERTICAL_TEXT(${declared})가 core wasm 값(${body[2]})과 다릅니다.`);
}

// 버전 일치: manifest ↔ README.md(ZIP README.txt 원본) ↔ 확장 안 도움말
const version = manifest.version;
const readme = fs.readFileSync(path.join(root, "..", "README.md"), "utf8");
if (!readme.split("\n")[0].includes(version)) fail("README.md 첫 줄에 버전 " + version + "이 없습니다.");
for (const zip of ["Barobogi-Windows-Chrome-" + version + ".zip", "Barobogi-Windows-Whale-" + version + ".zip"]) {
  if (!readme.includes(zip)) fail("README.md 설치 안내에 ZIP 이름이 없습니다: " + zip);
  if (!read("help.html").includes(zip)) fail("help.html 설치 안내에 ZIP 이름이 없습니다: " + zip);
}
if (!read("help.html").includes("버전 " + version)) fail("help.html에 버전 " + version + " 표시가 없습니다.");

// 숨은 엔진 문서 경계: offscreen 문서는 runtime 외 확장 API를 쓸 수 없다(Chrome 공식 문서). engine.html이 싣는 직접 작성 스크립트와
// 엔진 Worker에서 chrome.runtime.connect·getURL·onMessage·id 외의 확장 API(whale.*·browser.* 포함)를 쓰면 실패로 본다(주석 제외).
// 블록 주석은 줄 첫머리에서 시작하는 것만 지운다(문자열 속 "https://*.hf.co/*" 같은 /*를 주석으로 오인하지 않게).
const stripComments = (text) => text.replace(/^\s*\/\*[\s\S]*?\*\//gm, "").split("\n").map((line) => line.replace(/(^|[^:"'`\\])\/\/.*$/, "$1")).join("\n");
const engineHtml = read("engine.html");
const engineScripts = [...engineHtml.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]).filter((rel) => rel.startsWith("engine/"));
if (!engineScripts.includes("engine/page.js") || !engineScripts.includes("engine/local-model.js")) fail("engine.html이 엔진 스크립트를 싣지 않습니다.");
if (/<(button|select|input|progress|section)\b/i.test(engineHtml) || /<link[^>]*stylesheet/i.test(engineHtml)) fail("engine.html에 화면 요소가 남아 있습니다(숨은 엔진 문서 전용).");
for (const rel of [...engineScripts, "engine/download-worker.js", "engine/model-worker.js"]) {
  const code = stripComments(read(rel));
  const bad = [...code.matchAll(/\b(chrome|whale|browser)\.([A-Za-z]+)(?:\.([A-Za-z]+))?/g)]
    .filter((m) => !(m[1] === "chrome" && m[2] === "runtime" && ["connect", "getURL", "onMessage", "id"].includes(m[3])))
    .map((m) => m[0]);
  if (bad.length) fail(`${rel}: 엔진 문서에서 쓸 수 없는 확장 API: ${[...new Set(bad)].join(", ")}`);
  if (/\b(document\.getElementById|window\.open|confirm\(|alert\()/.test(code)) fail(`${rel}: 엔진 문서에 화면 처리 코드가 남아 있습니다.`);
}
// 배경: offscreen 문서를 정확한 주소로 확인하고, 실제로 쓰는 이유(WORKERS·BLOBS)만으로 만든다.
const bg = stripComments(read("background.js"));
for (const needle of ["chrome.offscreen.createDocument(", "chrome.runtime.getContexts(", 'contextTypes: ["OFFSCREEN_DOCUMENT"]',
                      "documentUrls: [ENGINE_URL]", 'reasons: ["WORKERS", "BLOBS"]', 'const ENGINE_PATH = "engine.html"', "sender.documentId"]) {
  if (!bg.includes(needle)) fail("background.js에 offscreen 엔진 문서 처리가 없습니다: " + needle);
}
// 보이는 창·사이드패널·설치 때 새 창/탭 경로가 남지 않았는지(직접 작성 코드·화면).
for (const rel of [...ownJs, "popup.html", "engine.html", "help.html"]) {
  const code = /\.js$/.test(rel) ? stripComments(read(rel)) : read(rel);
  for (const needle of ["windows.create", "windows.update", "sidePanel", "side_panel", "openEngine", "keepOpen", "context=window"]) {
    if (code.includes(needle)) fail(`${rel}: 없어진 보이는 엔진 창·사이드패널 경로가 남아 있습니다: ${needle}`);
  }
}
if (/tabs\.create|chrome\.windows\b/.test(bg)) fail("background.js가 창이나 탭을 엽니다(설치 때 포함, 0.3.0은 열지 않음).");
for (const rel of ["popup.html", "popup.js", "help.html", "engine/model-status.js", "engine/translate.js"]) {
  const text = /\.js$/.test(rel) ? stripComments(read(rel)) : read(rel);
  for (const phrase of ["엔진 창", "다른 창", "창을 열어 두", "창을 닫지"]) {
    if (text.includes(phrase)) fail(`${rel}: 별도 창을 전제로 한 문구가 남아 있습니다: ${phrase}`);
  }
}

// 화면 스크립트가 찾는 요소 id가 HTML에 실제로 있는지
for (const [script, html] of [["popup.js", "popup.html"]]) {
  const ids = new Set([...read(html).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const used = new Set([...read(script).matchAll(/\$\("([A-Za-z0-9_-]+)"\)/g)].map((m) => m[1]));
  const absent = [...used].filter((id) => !ids.has(id));
  if (absent.length) fail(script + "가 찾는 요소가 " + html + "에 없습니다: " + absent.join(", "));
}
must.add("help.css");
must.add("currency.js");
must.add("content.js");
if (!read("background.js").includes('files: ["currency.js", "content.js"]')) {
  fail("background.js가 currency.js를 content.js보다 먼저 주입하지 않습니다.");
}

// 라이선스 파일
for (const lic of ["vendor/licenses/transformers.js-LICENSE.txt", "vendor/licenses/onnxruntime-web-LICENSE.txt",
                   "vendor/licenses/franc-min-LICENSE.txt", "vendor/licenses/m2m100-fairseq-LICENSE.txt",
                   "ocr/tesseract.js-LICENSE.md", "ocr/tesseract.js-core-LICENSE.txt", "ocr/lang/LICENSE-traineddata.txt"]) must.add(lic);

const missing = [...must].filter((rel) => !exists(rel));
if (missing.length) fail("없는 파일: " + missing.join(", "));
console.log(`   참조 자원 ${must.size}개 확인, 원격 실행 코드 없음, 모델 명세 확인(총 ${globalThis.BAROBOGI_MODEL_TOTAL}바이트)`);
NODE

echo "==> 4~5) 브라우저별 패키지"
mkdir -p "$OUT_DIR"
rm -f "$OUT_DIR/Barobogi-Windows-Chrome-$VERSION.zip" "$OUT_DIR/Barobogi-Windows-Whale-$VERSION.zip"
for BROWSER in Chrome Whale; do
  PKG="$STAGE_DIR/$BROWSER"
  mkdir -p "$PKG"
  rsync -a --exclude ".DS_Store" "$EXT_DIR/" "$PKG/"
  BROWSER="$BROWSER" PKG="$PKG" node <<'NODE'
const fs = require("fs");
const path = require("path");
const pkg = process.env.PKG, browser = process.env.BROWSER;
const file = path.join(pkg, "manifest.json");
const m = JSON.parse(fs.readFileSync(file, "utf8"));
const fail = (msg) => { console.error(`   [실패] ${browser}: ${msg}`); process.exit(1); };
if (browser === "Whale") {
  delete m.minimum_chrome_version; // Whale 버전 번호 체계에서 오판될 수 있는 키는 두지 않는다
}
const known = new Set(["storage", "unlimitedStorage", "activeTab", "scripting", "offscreen"]);
const unknown = m.permissions.filter((p) => !known.has(p));
if (unknown.length) fail("알 수 없는 필수 권한: " + unknown.join(", "));
for (const p of ["storage", "unlimitedStorage", "activeTab", "scripting", "offscreen"]) if (!m.permissions.includes(p)) fail("필수 권한 없음: " + p);
const allowedHosts = new Set([
  "https://api.exchangerate.dev/v1/latest*",
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@*",
  "https://latest.currency-api.pages.dev/v1/currencies/*"
]);
const hosts = m.host_permissions || [];
const unexpectedHosts = hosts.filter((h) => !allowedHosts.has(h));
if (unexpectedHosts.length) fail("허용되지 않은 필수 호스트 권한이 있습니다: " + unexpectedHosts.join(", "));
for (const h of allowedHosts) if (!hosts.includes(h)) fail("환율 조회 호스트 권한 누락: " + h);
if (!m.action || !m.action.default_popup) fail("action 팝업이 없습니다.");
if (m.side_panel || m.sidebar_action) fail("보이는 사이드패널·사이드바 설정이 남아 있습니다.");
if (browser === "Chrome" && m.minimum_chrome_version !== "116") fail("Chrome 최소 버전 116이 아닙니다.");
if (browser === "Whale" && "minimum_chrome_version" in m) fail("Whale 패키지에 minimum_chrome_version이 남아 있습니다.");
const opt = m.optional_host_permissions || [];
for (const o of ["<all_urls>", "https://huggingface.co/*", "https://*.hf.co/*"]) if (!opt.includes(o)) fail("선택 호스트 권한 누락: " + o);
fs.writeFileSync(file, JSON.stringify(m, null, 2) + "\n");
console.log(`   ${browser} manifest: version=${m.version} permissions=${m.permissions.join(",")} minimum_chrome_version=${m.minimum_chrome_version || "없음"}`);
NODE
  # README.txt: 이 ZIP이 어느 브라우저용인지와 해당 설치 절을 맨 앞에 밝히고, 그 뒤에 README.md 전체를 붙인다(CRLF: 메모장 호환).
  if [ "$BROWSER" = "Chrome" ]; then
    SECTION="1. Chrome에 설치"; EXT_PAGE="chrome://extensions"
  else
    SECTION="2. Naver Whale에 설치"; EXT_PAGE="whale://extensions"
  fi
  {
    echo "이 ZIP은 ${BROWSER}용 바로보기 웹 번역 ${VERSION}입니다."
    echo "설치: 아래 [${SECTION}] 절을 순서대로 따르세요. 확장 페이지 주소: ${EXT_PAGE}"
    echo "압축을 푼 뒤 manifest.json이 바로 보이는 폴더를 고릅니다(ZIP 파일이나 그 위 폴더가 아님)."
    echo "설치 후에는 툴바 아이콘 팝업의 [도움말]에서도 같은 안내를 볼 수 있습니다(help.html, 인터넷 불필요)."
    echo ""
    cat "$ROOT_DIR/README.md"
  } | awk '{ printf "%s\r\n", $0 }' > "$PKG/README.txt"
  ZIP_PATH="$OUT_DIR/Barobogi-Windows-$BROWSER-$VERSION.zip"
  ( cd "$PKG" && zip -rq -X "$ZIP_PATH" . )
  unzip -l "$ZIP_PATH" | awk 'NR>3 {print $4}' | grep -qx "manifest.json" || { echo "   [실패] zip 최상위에 manifest.json 없음"; exit 1; }
  if unzip -l "$ZIP_PATH" | grep -q "\.onnx"; then echo "   [실패] 모델 가중치가 패키지에 들어갔습니다."; exit 1; fi
  ZIP_VERSION="$(unzip -p "$ZIP_PATH" manifest.json | node -e "let s='';process.stdin.on('data',(d)=>s+=d).on('end',()=>console.log(JSON.parse(s).version))")"
  if [ "$ZIP_VERSION" != "$VERSION" ]; then echo "   [실패] ZIP 안 manifest 버전($ZIP_VERSION)이 빌드 버전($VERSION)과 다릅니다."; exit 1; fi
  echo "   생성됨: $ZIP_PATH ($(stat -f%z "$ZIP_PATH") 바이트, 파일 $(unzip -Z1 "$ZIP_PATH" | wc -l | tr -d ' ')개)"
  echo "   SHA-256: $(shasum -a 256 "$ZIP_PATH" | cut -d' ' -f1)"
done

METADATA_HELPER="${HANSTREE_RELEASE_METADATA_HELPER:-$ROOT_DIR/../NasFinder.com/build/release-metadata.mjs}"
node "$METADATA_HELPER" --version "$VERSION" \
  --artifact "Barobogi-Windows-Chrome=$OUT_DIR/Barobogi-Windows-Chrome-$VERSION.zip" \
  --artifact "Barobogi-Windows-Whale=$OUT_DIR/Barobogi-Windows-Whale-$VERSION.zip" \
  --output "$OUT_DIR/release.json"

echo "==> 다른 버전 ZIP(지우지 않음)"
for OTHER in "$OUT_DIR"/Barobogi-Windows-*.zip; do
  case "$OTHER" in *"-$VERSION.zip") continue ;; esac
  echo "   보존: $(basename "$OTHER") SHA-256 $(shasum -a 256 "$OTHER" | cut -d' ' -f1)"
done
echo "==> 빌드 검증 완료"
