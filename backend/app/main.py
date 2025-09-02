from __future__ import annotations

from pathlib import Path
import uuid
from typing import Optional

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field
import cv2

from .config import (
    STORAGE_DIR, UPLOAD_DIR, PREVIEW_DIR, RESULT_DIR, FRONTEND_ORIGINS, DEFAULT_FONT_PATH
)
from .services.image_io import (
    load_image_bgr, save_png_from_bgr, decode_base64_image_to_gray, image_size
)
from .services.inpaint import inpaint_image
from .services.watermark import apply_text_watermark


app = FastAPI(title="定制化水印服务 - MVP")

app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS + ["http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve storage as static files
app.mount("/files", StaticFiles(directory=str(STORAGE_DIR)), name="files")

# Serve built frontend (if present)
WEB_DIR = Path(__file__).resolve().parent / "web"
if WEB_DIR.exists():
    # Assets subdir
    assets_dir = WEB_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")


class UploadResponse(BaseModel):
    file_id: str
    width: int
    height: int
    format: str
    url: str


@app.post("/api/upload", response_model=UploadResponse)
async def upload_image(file: UploadFile = File(...)):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image uploads are allowed")

    file_id = uuid.uuid4().hex
    suffix = {
        "image/png": ".png",
        "image/jpeg": ".jpg",
        "image/webp": ".webp",
        "image/tiff": ".tiff",
    }.get(file.content_type, ".png")
    out_path = UPLOAD_DIR / f"{file_id}{suffix}"
    content = await file.read()
    with out_path.open("wb") as f:
        f.write(content)

    width, height = image_size(out_path)
    return UploadResponse(
        file_id=file_id,
        width=width,
        height=height,
        format=suffix.lstrip("."),
        url=f"/files/uploads/{out_path.name}",
    )


class InpaintReq(BaseModel):
    file_id: str
    mask_base64: str
    method: str = Field(default="fsr_best", description="telea|ns|mixed|fsr_fast|fsr_best")
    radius: int = Field(default=3, ge=1, le=25)
    dilate: int = Field(default=1, ge=0, le=5)
    feather: int = Field(default=3, ge=0, le=20)


class InpaintResp(BaseModel):
    preview_id: str
    url: str


@app.post("/api/inpaint", response_model=InpaintResp)
async def api_inpaint(req: InpaintReq):
    # resolve upload path (first file with prefix)
    candidates = list(UPLOAD_DIR.glob(f"{req.file_id}.*"))
    if not candidates:
        raise HTTPException(status_code=404, detail="file_id not found")
    upload_path = candidates[0]

    src_bgr = load_image_bgr(upload_path)
    mask = decode_base64_image_to_gray(req.mask_base64)
    if mask.shape[:2] != src_bgr.shape[:2]:
        raise HTTPException(status_code=400, detail="Mask size mismatch with source image")

    algo = req.method.lower()
    out_bgr = inpaint_image(
        src_bgr,
        mask,
        radius=req.radius,
        method=algo,
        dilate=req.dilate,
        feather=req.feather,
    )

    preview_id = uuid.uuid4().hex
    out_path = PREVIEW_DIR / f"{preview_id}.png"
    save_png_from_bgr(out_path, out_bgr)

    return InpaintResp(preview_id=preview_id, url=f"/files/previews/{out_path.name}")


class Position(BaseModel):
    x: int
    y: int


class WatermarkStyle(BaseModel):
    font_size: int = 48
    color: str = "#FFFFFF"
    opacity: float = 0.6  # 0..1


class WatermarkReq(BaseModel):
    preview_id: str
    text: str
    position: Position
    style: WatermarkStyle


class WatermarkResp(BaseModel):
    result_id: str
    url: str


@app.post("/api/watermark/apply", response_model=WatermarkResp)
async def api_watermark(req: WatermarkReq):
    prev_path = PREVIEW_DIR / f"{req.preview_id}.png"
    if not prev_path.exists():
        raise HTTPException(status_code=404, detail="preview_id not found")

    bgr = load_image_bgr(prev_path)
    out = apply_text_watermark(
        bgr,
        text=req.text,
        x=req.position.x,
        y=req.position.y,
        font_path=DEFAULT_FONT_PATH,
        font_size=req.style.font_size,
        color_hex=req.style.color,
        opacity=req.style.opacity,
    )

    result_id = uuid.uuid4().hex
    out_path = RESULT_DIR / f"{result_id}.png"
    save_png_from_bgr(out_path, out)

    return WatermarkResp(result_id=result_id, url=f"/files/results/{out_path.name}")


@app.get("/api/result/{result_id}/download")
async def download_result(result_id: str):
    out_path = RESULT_DIR / f"{result_id}.png"
    if not out_path.exists():
        raise HTTPException(status_code=404, detail="Result not found")
    return FileResponse(str(out_path), media_type="image/png", filename=f"{result_id}.png")


@app.get("/healthz")
async def healthz():
    return JSONResponse({"ok": True})


@app.get("/")
async def root_index() -> HTMLResponse:
    if WEB_DIR.exists():
        index_path = WEB_DIR / "index.html"
        if index_path.exists():
            return HTMLResponse(index_path.read_text(encoding="utf-8"))
    return HTMLResponse("<html><body><h3>前端未构建，请在 frontend 执行 npm run build 并把 dist 拷贝到 backend/app/web</h3></body></html>")


