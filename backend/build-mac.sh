#!/usr/bin/env bash
set -euo pipefail

# cd to script directory/backend
cd "$(dirname "$0")"

ICON_INPUT="${1:-}"  # optional path to .ico or .png; defaults to app/icon.png if exists
APP_ICON_DIR="app/icon.iconset"
APP_ICNS="app/icon.icns"

# Ensure deps
if ! command -v python3 >/dev/null; then
  echo "python3 not found" >&2; exit 1
fi
if ! command -v pyinstaller >/dev/null; then
  python3 -m pip install --upgrade pip
  python3 -m pip install pyinstaller
fi
# Image tools
if ! command -v sips >/dev/null; then
  echo "sips not found (requires macOS)" >&2; exit 1
fi
if [[ -n "${ICON_INPUT}" ]]; then
  SRC_ICON="$ICON_INPUT"
else
  if [[ -f app/icon.png ]]; then
    SRC_ICON="app/icon.png"
  else
    echo "Provide icon path (ico or png) or place app/icon.png" >&2; exit 1
  fi
fi

# If input is .ico, try convert to png via imagemagick if available
WORK_PNG="app/icon.png"
if [[ "${SRC_ICON}" == *.ico ]]; then
  if command -v magick >/dev/null; then
    magick "${SRC_ICON}"[0] "${WORK_PNG}"
  elif command -v convert >/dev/null; then
    convert "${SRC_ICON}"[0] "${WORK_PNG}"
  else
    echo "ImageMagick is required to convert ICO -> PNG. Install: brew install imagemagick" >&2; exit 1
  fi
else
  # copy png
  cp -f "${SRC_ICON}" "${WORK_PNG}"
fi

# Build .icns
rm -rf "${APP_ICON_DIR}" "${APP_ICNS}"
mkdir -p "${APP_ICON_DIR}"
for s in 16 32 64 128 256 512; do
  sips -z $s $s "${WORK_PNG}" --out "${APP_ICON_DIR}/icon_${s}x${s}.png" >/dev/null
done
cp "${APP_ICON_DIR}/icon_32x32.png" "${APP_ICON_DIR}/icon_16x16@2x.png"
cp "${APP_ICON_DIR}/icon_64x64.png" "${APP_ICON_DIR}/icon_32x32@2x.png"
cp "${APP_ICON_DIR}/icon_256x256.png" "${APP_ICON_DIR}/icon_128x128@2x.png"
cp "${APP_ICON_DIR}/icon_512x512.png" "${APP_ICON_DIR}/icon_256x256@2x.png"
sips -z 1024 1024 "${WORK_PNG}" --out "${APP_ICON_DIR}/icon_512x512@2x.png" >/dev/null
iconutil -c icns "${APP_ICON_DIR}" -o "${APP_ICNS}"

# Build app
pyinstaller --noconfirm WatermarkApp-mac.spec

echo "App ready: $(pwd)/dist/WatermarkApp.app"
