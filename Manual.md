### 定制化水印服务 - 开发与演示手册

本手册用于指导快速搭建并演示“上传图片 → 框选原始水印区域 → OpenCV 修复 → 叠加专属水印 → 下载结果”的最小可用版本（MVP）。

---

## 1. 目标与功能

- 上传原图，保持原始分辨率与画质。
- 在前端预览中框选原始水印位置（矩形选择，MVP）。
- 后端使用 OpenCV `inpaint` 对选区进行修复（去除原始水印）。
- 在同一位置叠加专属水印（文本样式：字体大小、颜色、透明度）。
- 生成结果图并提供下载链接（默认 PNG 无损导出）。

可选增强（后续）：自由笔遮罩、多区域、LOGO 水印、透视/阴影、深度修复（LaMa/SD）。

---

## 2. 技术栈

- 后端：FastAPI、OpenCV-Python、Pillow、NumPy
- 前端：React + Vite + TypeScript（原生 `<img>` + 绝对定位矩形遮罩）
- 运行：Windows 本地（PowerShell），也可拓展到 Docker

---

## 3. 项目结构

```
C:\定制化水印服务\
  Manual.md
  backend\
    requirements.txt
    app\
      main.py
      config.py
      services\
        image_io.py
        inpaint.py
        watermark.py
  frontend\   (由 Vite 初始化生成)
```

---

## 4. 后端 API 概览（MVP）

- POST `/api/upload`
  - form-data: `file` (image)
  - resp: `{ file_id, width, height, format, url }`

- POST `/api/inpaint`
  - json: `{ file_id, mask_base64, method?: "telea"|"ns", radius?: number }`
  - resp: `{ preview_id, url }`

- POST `/api/watermark/apply`
  - json: `{ preview_id, text, position: { x, y }, style: { font_size, color, opacity } }`
  - resp: `{ result_id, url }`

- GET `/api/result/{result_id}/download`
  - 下载结果图（默认 PNG）。

静态文件：`/files/*` 映射后端存储目录，前端可直接显示 `url`。

---

## 5. 安装与运行（Windows PowerShell）

1) 后端

```powershell
cd C:\定制化水印服务\backend
python -m venv venv
./venv/Scripts/python -m pip install -U pip
./venv/Scripts/python -m pip install -r requirements.txt
./venv/Scripts/python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

2) 前端（需要 Node.js 18+）

```powershell
cd C:\定制化水印服务
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm run dev
```

访问：`http://localhost:5173`（前端）与 `http://localhost:8000/docs`（API 文档）

---

## 5.1 一键打包为 Windows 可执行文件（exe）

目标：生成一个无需安装环境即可运行的 exe，启动后自动打开内置前端页面。

步骤：

1) 构建前端并拷贝到后端内置目录

```powershell
cd C:\定制化水印服务\frontend
npm install
npm run build
robocopy .\dist C:\定制化水印服务\backend\app\web /MIR | Out-Null
```

2) 安装打包工具并打包后端（包含静态前端）

```powershell
cd C:\定制化水印服务\backend
./venv/Scripts/python -m pip install pyinstaller
./venv/Scripts/pyinstaller -F -w -n WatermarkApp run_server.py
```

说明：`-F` 单文件，`-w` 无控制台窗口（可换成去掉 `-w` 便于调试）。

3) 运行打包结果

```powershell
cd C:\定制化水印服务\backend\dist
./WatermarkApp.exe
```

程序会启动内置服务（默认 8000），并可直接访问 `http://127.0.0.1:8000/` 使用界面。


---

## 6. 前端操作流程（MVP）

1. 选择并上传图片，成功后页面显示原图预览。
2. 在图片上拖拽绘制矩形，选中需要去除的原始水印区域。
3. 输入专属水印文本，配置字体大小、颜色、透明度。
4. 点击“生成预览”：前端生成与原图等大的遮罩（选区为白色，其余黑色），调用 `/api/inpaint`。
5. 后端返回修复图 `preview_id` 与预览地址；随后调用 `/api/watermark/apply` 生成结果图。
6. 页面显示结果图并提供下载按钮。

---

## 7. 图像处理要点

- 遮罩放大：对用户矩形选区边缘做一次形态学膨胀，提升过渡自然度。
- Inpaint 算法：`telea`（默认）与 `ns`（可选）。
- 水印叠加：Pillow 在 RGBA 层绘制文本后合成回 OpenCV BGR。
- 画质策略：MVP 统一以 PNG 输出无损结果；如需 JPEG，建议 `quality>=95` 且保留 ICC。

---

## 8. 验收与演示要点

- 4K 以内图片可在 1~2s 内完成修复与水印叠加（视机器）。
- 修复区域过渡自然、无明显边缘残留。
- 结果图分辨率与原图一致；下载正常。

---

## 9. 常见问题

- 看不到前端预览：请确认前端 `npm run dev` 已运行，且浏览器访问 `http://localhost:5173`。
- 请求被拦：确认后端已允许 CORS（已在后端配置中启用）。
- 字体找不到：默认使用 `C:/Windows/Fonts/arial.ttf`；如系统缺失，请在配置中更换字体路径。

---

## 10. 后续扩展建议

- 前端支持自由笔/多区域遮罩；撤销/重做。
- 增加 LOGO 水印、阴影/描边/透视等样式。
- 深度学习修复（LaMa/SD Inpaint），以异步队列方式提供增强修复。
- 元数据与色彩管理（EXIF/ICC）完整保留与选项化。


