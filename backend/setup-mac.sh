#!/usr/bin/env bash
set -euo pipefail

# macOS dependency setup for building/packing WatermarkApp
# - Creates/activates venv
# - Installs requirements with robust OpenCV handling (Intel/Apple Silicon)
# - Installs PyInstaller

cd "$(dirname "$0")"

PY=${PYTHON:-python3}

if ! command -v "$PY" >/dev/null 2>&1; then
  echo "python3 not found. Install Xcode Command Line Tools and Python 3." >&2
  exit 1
fi

echo "[1/4] Create/activate virtualenv"
if [[ ! -d venv ]]; then
  "$PY" -m venv venv
fi
source venv/bin/activate

echo "[2/4] Upgrade pip/setuptools/wheel"
python -m pip install -U pip setuptools wheel

echo "[3/4] Install project dependencies (may retry OpenCV variants)"
set +e
pip install -r requirements.txt
OPENCV_OK=0
python - <<'PY' 2>/dev/null && OPENCV_OK=1 || OPENCV_OK=0
import cv2
print(cv2.__version__)
PY
set -e

if [[ "$OPENCV_OK" -ne 1 ]]; then
  echo "OpenCV import failed after requirements install. Retrying with alternatives..."
  pip uninstall -y opencv-contrib-python opencv-python opencv-python-headless >/dev/null 2>&1 || true
  ARCH=$(uname -m)
  if [[ "$ARCH" == "arm64" ]]; then
    # Apple Silicon: prefer opencv-python wheels
    pip install "opencv-python>=4.9.0.80" || pip install opencv-python
  else
    # Intel mac: try contrib first, then fall back to main
    pip install "opencv-contrib-python>=4.9.0.80" || pip install "opencv-python>=4.9.0.80" || pip install opencv-python
  fi

  # verify again
  python - <<'PY'
import sys
try:
    import cv2
    print('OpenCV OK', cv2.__version__)
except Exception as e:
    print('OpenCV still failing:', e, file=sys.stderr)
    sys.exit(1)
PY
fi

echo "[4/4] Install PyInstaller"
pip install -U pyinstaller

echo "Done. Activate env with: source venv/bin/activate"
echo "Build next with: ./build-mac.sh /path/to/icon.ico (or PNG)"


