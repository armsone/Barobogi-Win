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
asset 'extension/ocr/lang/LICENSE-traineddata.txt' '5fe939f53e974d9e48eec582dc42e525f7fd1141cb65bf0dcb7a2f5fdae73217'
asset 'extension/ocr/lang/chi_sim.traineddata.gz' 'b8a23f10c7de500891eb458a8adc9cc58ab7f242f08b7d149f5e9aea4ad5db7c'
asset 'extension/ocr/lang/eng.traineddata.gz' '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91'
asset 'extension/ocr/lang/jpn.traineddata.gz' '2b63ebfbf1484de4a08ce53b29ef98a1c17658a93cbd38acb665d7d316d0be88'
asset 'extension/ocr/lang/jpn_vert.traineddata.gz' '3a4f4df8df8f50f3389fe0da10502effced38faef763d8e540142bdc9b770308'
asset 'extension/ocr/lang/kor.traineddata.gz' '78c21276ab14c9bb734d83be1055d9fe5469a4e7e977c51ad385be5737e61126'
asset 'extension/ocr/tesseract-core-simd-lstm.wasm.js' 'c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38'
asset 'extension/ocr/tesseract.js-LICENSE.md' 'b40930bbcf80744c86c46a12bc9da056641d722716c378f5659b9e555ef833e1'
asset 'extension/ocr/tesseract.js-core-LICENSE.txt' 'c6596eb7be8581c18be736c846fb9173b69eccf6ef94c5135893ec56bd92ba08'
asset 'extension/ocr/tesseract.min.js' '000c27d9cd0def655f77b36c72a389c0ab13793aa31cb4d7aab56d09c0afbc7e'
asset 'extension/ocr/worker.min.js' '576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d'
echo "Pinned release asset recovery/verification complete; no model weights downloaded."
