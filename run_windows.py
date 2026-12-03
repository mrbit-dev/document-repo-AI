from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser


ROOT = Path(__file__).resolve().parent
ADDRESS = ("127.0.0.1", 8765)


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)


def main():
    try:
        server = ThreadingHTTPServer(ADDRESS, AppHandler)
    except OSError as error:
        raise SystemExit(f"Khong the mo may chu tai {ADDRESS[0]}:{ADDRESS[1]}: {error}")
    url = f"http://{ADDRESS[0]}:{ADDRESS[1]}/index.html"
    print(f"Ung dung dang chay tai {url}")
    print("Giu cua so nay mo; nhan Ctrl+C de dung may chu.")
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nDa dung may chu.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
