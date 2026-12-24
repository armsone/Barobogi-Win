#!/usr/bin/env bash
# Regenerated recovery helper, 2026-10-22. Exact original npm/bundling recipe is unrecovered.
# Equivalent byte-for-byte assets come from the verified, pinned public Barobogi release ZIP.
# Existing files are verified and never overwritten; no model weights or new runtime dependencies.
# Optional BAROBOGI_RECOVERY_ARCHIVE points to an already downloaded ZIP with the SAME pinned SHA-256.
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
STAGE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/barobogi-assets.XXXXXXXX")" || exit 1
[[ -n "$STAGE_DIR" && -d "$STAGE_DIR" ]] || exit 1
STAGE_DIR="$(cd "$STAGE_DIR" && pwd -P)" || exit 1
case "$STAGE_DIR" in /|"$ROOT_DIR"|"$ROOT_DIR/extension") echo "Unsafe staging directory" >&2; exit 1 ;; esac
trap 'rm -rf -- "$STAGE_DIR"' EXIT
ARCHIVE_URL='https://hanstree.com/apps/barobogi/downloads/Barobogi-Windows-Chrome-0.3.0.zip'
ARCHIVE_SHA='3bd5e8ee37885879eb4072739826eb6745e40d3530460a8ab58afb34ba181d5d'
VERIFIED_ARCHIVE=''
archive() {
  [[ -z "$VERIFIED_ARCHIVE" ]] || return 0
  local candidate actual
  candidate="${BAROBOGI_RECOVERY_ARCHIVE:-}"
  if [[ -z "$candidate" ]]; then
    candidate="$STAGE_DIR/release.zip"
    curl --silent --show-error --fail --location --proto '=https' --tlsv1.2 --retry 2 --max-time 180 "$ARCHIVE_URL" --output "$candidate"
  fi
  [[ -f "$candidate" ]] || { echo 'Pinned recovery ZIP not found' >&2; exit 1; }
  actual="$(shasum -a 256 "$candidate" | cut -d' ' -f1)"
  [[ "$actual" == "$ARCHIVE_SHA" ]] || { echo 'Recovery ZIP hash mismatch; no entry extracted' >&2; exit 1; }
  VERIFIED_ARCHIVE="$candidate"
}
asset() {
  local relative="$1" expected="$2" actual destination="$ROOT_DIR/$1"
  case "$relative" in extension/vendor/*|extension/ocr/*) ;; *) echo 'Unexpected asset scope' >&2; exit 1 ;; esac
  if [[ -f "$destination" ]]; then
    actual="$(shasum -a 256 "$destination" | cut -d' ' -f1)"
    [[ "$actual" == "$expected" ]] || { echo "Preserved changed asset; hash mismatch: $relative" >&2; exit 1; }
    return
  fi
  archive
  # Extract exactly one fixed member to staging, never wholesale extract a ZIP into the project.
  unzip -p "$VERIFIED_ARCHIVE" "${relative#extension/}" > "$STAGE_DIR/asset"
  actual="$(shasum -a 256 "$STAGE_DIR/asset" | cut -d' ' -f1)"
  [[ "$actual" == "$expected" ]] || { echo "Recovery entry hash mismatch; destination untouched: $relative" >&2; exit 1; }
  mkdir -p "$(dirname "$destination")"
  ( set -o noclobber; cat "$STAGE_DIR/asset" > "$destination" )
  echo "Recovered: $relative"
}
asset 'extension/vendor/franc/VERSION' 'b880217b476c3f7e925daa476588dfdd6975859cb45a1e8cbf9fc2e24dd81d69'
asset 'extension/vendor/franc/franc-min.js' '92e1e6924ec5304d261d56ae3d03eed513dac6d14169332edef66076cd6b5e20'
asset 'extension/vendor/licenses/collapse-white-space-LICENSE.txt' '63cb98b3f6abfb3c3592c16f88253c1bdc834087bf52671e8ce5609e4eb693cf'
asset 'extension/vendor/licenses/franc-min-LICENSE.txt' 'f5e0c5c44706ddda7ac2f9096f848222f1e0e90f88643955041c2735be84592b'
asset 'extension/vendor/licenses/m2m100-fairseq-LICENSE.txt' '52412d7bc7ce4157ea628bbaacb8829e0a9cb3c58f57f99176126bc8cf2bfc85'
asset 'extension/vendor/licenses/n-gram-LICENSE.txt' '9966260ba3ea9d6a5f839297dca80ddc99735a34b4ae82811cac7b956d2e3afd'
asset 'extension/vendor/licenses/onnxruntime-ThirdPartyNotices.txt' 'e9e90971a8e75a9a8ac0c6412e29c1202d079998389915aa485f46c816c3b4cc'
asset 'extension/vendor/licenses/onnxruntime-web-LICENSE.txt' '2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c'
asset 'extension/vendor/licenses/transformers.js-LICENSE.txt' 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30'
asset 'extension/vendor/licenses/trigram-utils-LICENSE.txt' '9966260ba3ea9d6a5f839297dca80ddc99735a34b4ae82811cac7b956d2e3afd'
asset 'extension/vendor/transformers/VERSION' '0b054a5e3f5e1d54d0dc3e682d3a125fd6cd4416d3fc9327d672760d7bf1319c'
asset 'extension/vendor/transformers/ort-wasm-simd-threaded.jsep.mjs' '08fb86ec433c78bfb032c5d84a68b8e8e5a8d81268fa39e24314179a5767a5b9'
asset 'extension/vendor/transformers/ort-wasm-simd-threaded.jsep.wasm' 'c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39'
asset 'extension/vendor/transformers/transformers.min.js' '92d9448b16b928cd53e23d2b7d09b78cd91631cee890e7c6664a459b184f0f03'
echo "Pinned release asset recovery/verification complete; no model weights downloaded."
