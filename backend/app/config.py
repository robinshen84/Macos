from pathlib import Path
import os


BASE_DIR = Path(__file__).resolve().parents[1]
STORAGE_DIR = BASE_DIR / "storage"
UPLOAD_DIR = STORAGE_DIR / "uploads"
PREVIEW_DIR = STORAGE_DIR / "previews"
RESULT_DIR = STORAGE_DIR / "results"

# Ensure directories exist
for _dir in (STORAGE_DIR, UPLOAD_DIR, PREVIEW_DIR, RESULT_DIR):
    _dir.mkdir(parents=True, exist_ok=True)


# CORS origins (dev)
FRONTEND_ORIGINS = [
    os.getenv("FRONTEND_ORIGIN", "http://localhost:5173"),
]


# Default font path for Windows demo; prefer a CJK-friendly font if available
DEFAULT_FONT_PATH = os.getenv(
    "DEFAULT_FONT_PATH",
    r"C:/Windows/Fonts/msyh.ttc" if Path(r"C:/Windows/Fonts/msyh.ttc").exists() else r"C:/Windows/Fonts/arial.ttf",
)


