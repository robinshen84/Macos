import React, { useMemo, useRef, useState } from 'react'

type UploadResp = { file_id: string; width: number; height: number; format: string; url: string }
type InpaintResp = { preview_id: string; url: string }
type WatermarkResp = { result_id: string; url: string }

const API_BASE = (typeof window !== 'undefined' && window.location.port === '8000') ? '' : 'http://localhost:8000'

function toDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function drawMaskToDataURL(imgW: number, imgH: number, rect: { x: number; y: number; w: number; h: number }): string {
  const canvas = document.createElement('canvas')
  canvas.width = imgW
  canvas.height = imgH
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'black'
  ctx.fillRect(0, 0, imgW, imgH)
  ctx.fillStyle = 'white'
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h)
  return canvas.toDataURL('image/png')
}

export const App: React.FC = () => {
  const [upload, setUpload] = useState<UploadResp | null>(null)
  const [uploadedURL, setUploadedURL] = useState<string | null>(null)
  const [preview, setPreview] = useState<InpaintResp | null>(null)
  const [result, setResult] = useState<WatermarkResp | null>(null)

  const [text, setText] = useState<string>('专属水印')
  const [fontSize, setFontSize] = useState<number>(64)
  const [color, setColor] = useState<string>('#ffffff')
  const [opacity, setOpacity] = useState<number>(0.6)

  const imgRef = useRef<HTMLImageElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)

  const [dragging, setDragging] = useState<boolean>(false)
  const [selecting, setSelecting] = useState<boolean>(false)
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [start, setStart] = useState<{ x: number; y: number } | null>(null)
  const [wmPos, setWmPos] = useState<{ x: number; y: number }>({ x: 20, y: 40 })

  type Mode = 'idle' | 'drawing' | 'moving' | 'resizing'
  const [mode, setMode] = useState<Mode>('idle')
  const moveOffset = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 })
  const resizeCorner = useRef<'nw' | 'ne' | 'sw' | 'se' | null>(null)

  // 固定视图最大宽度 900px，避免测量容器形成 0 宽度的循环依赖
  const scale = useMemo(() => {
    if (!upload) return 1
    const maxW = 900
    return Math.min(1, maxW / upload.width)
  }, [upload])

  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const form = new FormData()
    form.append('file', file)
    const r = await fetch(`${API_BASE}/api/upload`, { method: 'POST', body: form })
    const data = (await r.json()) as UploadResp
    setUpload(data)
    setUploadedURL(`${API_BASE}${data.url}`)
    setPreview(null)
    setResult(null)
    setRect(null)
  }

  const containerToImage = (clientX: number, clientY: number) => {
    if (!containerRef.current || !upload) return { x: 0, y: 0 }
    const bounds = containerRef.current.getBoundingClientRect()
    const x = (clientX - bounds.left) / scale
    const y = (clientY - bounds.top) / scale
    return { x: Math.max(0, Math.min(upload.width, x)), y: Math.max(0, Math.min(upload.height, y)) }
  }

  const onMouseDown = (e: React.MouseEvent) => {
    if (!upload) return
    // 若不是在重新框选模式，则点击即移动水印标记
    if (!selecting) {
      const p = containerToImage(e.clientX, e.clientY)
      setWmPos({ x: p.x, y: p.y })
      return
    }
    setDragging(true)
    const p = containerToImage(e.clientX, e.clientY)
    setStart(p)
    setMode('drawing')
  }
  const onMouseMove = (e: React.MouseEvent) => {
    if (!upload) return
    const p = containerToImage(e.clientX, e.clientY)
    if (mode === 'drawing' && start) {
      const x = Math.min(start.x, p.x)
      const y = Math.min(start.y, p.y)
      const w = Math.abs(p.x - start.x)
      const h = Math.abs(p.y - start.y)
      setRect({ x, y, w, h })
    } else if (mode === 'moving' && rect) {
      const nx = Math.max(0, Math.min(upload.width - rect.w, p.x + moveOffset.current.dx))
      const ny = Math.max(0, Math.min(upload.height - rect.h, p.y + moveOffset.current.dy))
      setRect({ ...rect, x: nx, y: ny })
    } else if (mode === 'resizing' && rect && resizeCorner.current) {
      let { x, y, w, h } = rect
      if (resizeCorner.current === 'nw') {
        const rx = Math.min(x + w - 1, Math.max(0, p.x))
        const ry = Math.min(y + h - 1, Math.max(0, p.y))
        w = (x + w) - rx; h = (y + h) - ry; x = rx; y = ry
      } else if (resizeCorner.current === 'ne') {
        const rx = Math.max(x + 1, Math.min(upload.width, p.x))
        const ry = Math.min(y + h - 1, Math.max(0, p.y))
        w = rx - x; h = (y + h) - ry; y = ry
      } else if (resizeCorner.current === 'sw') {
        const rx = Math.min(x + w - 1, Math.max(0, p.x))
        const ry = Math.max(y + 1, Math.min(upload.height, p.y))
        w = (x + w) - rx; h = ry - y; x = rx
      } else if (resizeCorner.current === 'se') {
        const rx = Math.max(x + 1, Math.min(upload.width, p.x))
        const ry = Math.max(y + 1, Math.min(upload.height, p.y))
        w = rx - x; h = ry - y
      }
      setRect({ x, y, w, h })
    }
  }
  const onMouseUp = () => {
    setDragging(false)
    if (mode === 'drawing') {
      setSelecting(false)
      // 仅在有明显拖拽时才创建新选区
      setRect((r) => {
        if (!r || r.w < 5 || r.h < 5) return rect // 恢复原选区
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) }
      })
    }
    setMode('idle')
    resizeCorner.current = null
  }

  const onRun = async () => {
    if (!upload || !rect) return
    const maskDataURL = drawMaskToDataURL(upload.width, upload.height, {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      w: Math.round(rect.w),
      h: Math.round(rect.h),
    })
    try {
      const inpaintRes = await fetch(`${API_BASE}/api/inpaint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_id: upload.file_id, mask_base64: maskDataURL, method: 'fsr_best', radius: 3, dilate: 2, feather: 8 }),
      })
      if (!inpaintRes.ok) throw new Error(`Inpaint failed: ${inpaintRes.status}`)
      const inpaint = (await inpaintRes.json()) as InpaintResp
      setPreview(inpaint)

      // 若未拖动水印位置，则默认放在选区内的左上角留白处
      const defaultWmPos = rect ? { x: rect.x + 6, y: rect.y + 6 } : wmPos
      const posToUse = {
        x: Math.round((wmPos?.x ?? defaultWmPos.x)),
        y: Math.round((wmPos?.y ?? defaultWmPos.y)),
      }

      const wmRes = await fetch(`${API_BASE}/api/watermark/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preview_id: inpaint.preview_id,
          text: text || '水印',
          position: posToUse,
          style: { font_size: Math.max(10, fontSize), color: color || '#ffffff', opacity: Math.min(1, Math.max(0.05, opacity)) },
        }),
      })
      if (!wmRes.ok) throw new Error(`Watermark failed: ${wmRes.status}`)
      const wm = (await wmRes.json()) as WatermarkResp
      setResult(wm)
    } catch (err) {
      console.error(err)
      alert('生成失败：请检查后端是否运行，或查看控制台日志。')
    }
  }

  const createDefaultRect = () => {
    if (!upload) return
    const rw = Math.round(upload.width * 0.3)
    const rh = Math.round(upload.height * 0.22)
    const rx = Math.round((upload.width - rw) / 2)
    const ry = Math.round((upload.height - rh) / 2)
    setRect({ x: rx, y: ry, w: rw, h: rh })
    setSelecting(false)
    setMode('idle')
  }

  return (
    <div className="shell">
      <div className="title">定制化水印服务 · 演示</div>
      <div className="muted" style={{ marginTop: 6 }}>此应用由靠谱瓦叔AI趣探开发</div>
      <div className="pane-grid" style={{ marginTop: 16 }}>
        <div className="panel sidebar">
          <div className="controls" style={{ display: 'grid', gap: 10 }}>
            <label>
              <span>选择图片</span>
              <input className="input" type="file" accept="image/*" onChange={onUpload} />
            </label>
            <label>
              <span>文本</span>
              <input className="input" value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <label>
              <span>字号</span>
              <input className="input" type="number" value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} />
            </label>
            <label>
              <span>颜色</span>
              <input className="input" type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </label>
            <label>
              <span>透明</span>
              <input className="range" type="range" min={0} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
              <span className="muted">{opacity}</span>
            </label>
            <div className="inline-actions">
              <button className="button" disabled={!upload} onClick={() => { setSelecting(true); setDragging(false); createDefaultRect() }}>重新框选</button>
              <button className="button" disabled={!rect} onClick={() => setRect(null)}>清除选区</button>
            </div>
            <button className="button" disabled={!upload || !rect} onClick={onRun}>生成预览与结果</button>
            {result && (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <a className="button" href={`${API_BASE}${result.url}`} target="_blank">打开结果图</a>
              </div>
            )}
          </div>
        </div>

        <div className="panel stage">
          <div className="stage-inner" style={{ width: upload ? upload.width * scale : 0, height: upload ? upload.height * scale : 0 }}
               onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseUp={onMouseUp} ref={containerRef}>
            {uploadedURL && (
              <img ref={imgRef} src={uploadedURL} style={{ width: '100%', height: '100%', display: 'block' }} />
            )}
            {upload && (
              <div
                style={{
                  position: 'absolute',
                  left: wmPos.x * scale,
                  top: wmPos.y * scale,
                  color: color,
                  opacity: opacity,
                  fontSize: `${Math.max(10, fontSize) * scale}px`,
                  fontWeight: 600,
                  textShadow: '0 1px 3px rgba(0,0,0,.25)',
                  cursor: 'grab',
                  zIndex: 20,
                  userSelect: 'none',
                  whiteSpace: 'pre',
                }}
                onMouseDown={(e) => {
                  e.stopPropagation()
                  const onMove = (ev: MouseEvent) => {
                    const bounds = containerRef.current!.getBoundingClientRect()
                    const x = (ev.clientX - bounds.left) / scale
                    const y = (ev.clientY - bounds.top) / scale
                    setWmPos({ x: Math.max(0, Math.min(upload.width, x)), y: Math.max(0, Math.min(upload.height, y)) })
                  }
                  const onUp = () => {
                    window.removeEventListener('mousemove', onMove)
                    window.removeEventListener('mouseup', onUp)
                  }
                  window.addEventListener('mousemove', onMove)
                  window.addEventListener('mouseup', onUp)
                }}
              >
                {text || '水印'}
              </div>
            )}
            {rect && (
              <div
                style={{
                  position: 'absolute',
                  left: rect.x * scale,
                  top: rect.y * scale,
                  width: rect.w * scale,
                  height: rect.h * scale,
                  border: '2px dashed #4a90e2',
                  background: 'rgba(74,144,226,0.1)',
                  cursor: 'move'
                }}
                onMouseDown={(e) => {
                  e.stopPropagation()
                  if (!upload) return
                  setMode('moving')
                  const p = containerToImage(e.clientX, e.clientY)
                  moveOffset.current = { dx: rect.x - p.x, dy: rect.y - p.y }
                }}
              >
                {(['nw','ne','sw','se'] as const).map((corner) => {
                  const size = 8
                  const style: React.CSSProperties = { position: 'absolute', width: size, height: size, background: '#4a90e2', borderRadius: 2, border: '1px solid #fff' }
                  if (corner === 'nw') Object.assign(style, { left: -size/2, top: -size/2, cursor: 'nwse-resize' })
                  if (corner === 'ne') Object.assign(style, { right: -size/2, top: -size/2, cursor: 'nesw-resize' })
                  if (corner === 'sw') Object.assign(style, { left: -size/2, bottom: -size/2, cursor: 'nesw-resize' })
                  if (corner === 'se') Object.assign(style, { right: -size/2, bottom: -size/2, cursor: 'nwse-resize' })
                  return (
                    <div key={corner} style={style} onMouseDown={(e) => { e.stopPropagation(); setMode('resizing'); resizeCorner.current = corner }} />
                  )
                })}
              </div>
            )}
          </div>

          <div className="preview-grid">
            {preview && (
              <div className="preview-card">
                <div className="muted">修复预览</div>
                <img src={`${API_BASE}${preview.url}`} style={{ maxWidth: 400 }} />
              </div>
            )}
            {result && (
              <div className="preview-card">
                <div className="muted">最终结果</div>
                <img src={`${API_BASE}${result.url}`} style={{ maxWidth: 400 }} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}


