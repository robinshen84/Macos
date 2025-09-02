import webbrowser
import threading
import time
import sys

def open_browser_when_ready(url: str, retry: int = 30):
    import socket
    for _ in range(retry):
        try:
            with socket.create_connection(('127.0.0.1', 8000), timeout=0.3):
                webbrowser.open(url)
                return
        except Exception:
            time.sleep(0.3)

def main():
    # Import FastAPI app explicitly so PyInstaller bundles the package
    from app.main import app as fastapi_app
    import uvicorn
    t = threading.Thread(target=open_browser_when_ready, args=("http://127.0.0.1:8000/",), daemon=True)
    t.start()
    # Disable uvicorn default logging config in windowed mode to avoid isatty errors
    uvicorn.run(
        fastapi_app,
        host="127.0.0.1",
        port=8000,
        log_config=None,
        log_level="warning",
        access_log=False,
    )

if __name__ == "__main__":
    sys.exit(main())


