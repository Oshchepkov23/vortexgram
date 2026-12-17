"""VortexGram для ПК (Fedora) — окно программы со встроенным движком страниц Qt WebEngine.

Внутри — та же версия, что на iPad, но из «своего» канала обновлений для ПК
(releases/<версия>/ на сайте). Окно, своя иконка, значок в трее.

Самопроверка окна: в виртуальной машине движок страниц иногда рисует чёрное окно
(зависит от видеокарты VirtualBox). Поэтому при первом запуске программа сама проверяет,
видна ли страница, и перебирает способы отрисовки, пока не найдёт рабочий. Рабочий запоминается.
Журнал: ~/.local/share/vortexgram/web.log
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

VERSION = "2.12"
URL = "https://oshchepkov23.github.io/vortexgram/"
APP = "vortexgram"
CONF = Path.home() / ".config" / APP / "settings.json"
DATA = Path.home() / ".local" / "share" / APP / "web"
LOG = Path.home() / ".local" / "share" / APP / "web.log"
ICON = Path(__file__).resolve().parent.parent / "icon.svg"

# Способы отрисовки: (название, платформа окна, флаги движка страниц, переменные окружения)
SOFT = {"LIBGL_ALWAYS_SOFTWARE": "1"}
MODES = [
    ("X11, без видеокарты", "xcb", "--disable-gpu --disable-gpu-compositing", SOFT),
    ("Wayland, без видеокарты", "wayland", "--disable-gpu --disable-gpu-compositing", SOFT),
    ("X11, программный OpenGL", "xcb", "--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader", SOFT),
    ("X11, видеокарта", "xcb", "--ignore-gpu-blocklist", {}),
    ("Wayland, видеокарта", "wayland", "--ignore-gpu-blocklist", {}),
]
BASE_FLAGS = "--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows"


# ---------------- настройки и журнал ----------------
def settings():
    try:
        return json.loads(CONF.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save(**kv):
    try:
        s = settings()
        s.update(kv)
        CONF.parent.mkdir(parents=True, exist_ok=True)
        CONF.write_text(json.dumps(s, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception as e:
        log("не сохранил настройки:", e)


def log(*a):
    try:
        LOG.parent.mkdir(parents=True, exist_ok=True)
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(time.strftime("%H:%M:%S ") + " ".join(str(x) for x in a)[:800] + "\n")
    except Exception:
        pass


def notify(title, body=""):
    if shutil.which("notify-send"):
        subprocess.Popen(["notify-send", "-a", "VortexGram", "-i", str(ICON), "--", str(title), str(body)[:300]],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def api_hash_part(s):
    """api_id/api_hash уже введены в этой программе раньше (прежняя версия VortexGram для Fedora) —
    передаю их странице, чтобы не спрашивать снова. Часть после # не уходит на сервер."""
    i, h = str(s.get("api_id") or "").strip(), str(s.get("api_hash") or "").strip()
    if re.fullmatch(r"\d{3,12}", i) and re.fullmatch(r"[0-9a-fA-F]{32}", h):
        return f"#api={i}.{h}"
    return ""


def start_url(s):
    """Канал обновлений для ПК: открываю «свою» версию releases/<версия>/.
    Новая ставится кнопкой «⬆️ Обновить» внутри VortexGram — программа это запоминает."""
    v = s.get("desktop_version")
    if v and re.fullmatch(r"\d+(\.\d+){1,3}", str(v)):
        return URL + "releases/" + v + "/" + api_hash_part(s)
    return URL + "desktop.html" + api_hash_part(s)  # первый запуск — последняя версия, выпущенная для ПК


PKG = Path(__file__).resolve().parent
AUTOSTART = Path.home() / ".config" / "autostart" / "vortexgram.desktop"


def set_autostart(on):
    """Запуск вместе с Fedora — тихо, в трее (уведомления и автоответы работают сразу)."""
    try:
        if on:
            run = PKG.parent / "run.sh"
            AUTOSTART.parent.mkdir(parents=True, exist_ok=True)
            AUTOSTART.write_text("[Desktop Entry]\nType=Application\nName=VortexGram\n"
                                 f"Exec={run} --tray\nIcon={ICON}\nX-GNOME-Autostart-enabled=true\nTerminal=false\n", encoding="utf-8")
        elif AUTOSTART.exists():
            AUTOSTART.unlink()
        save(autostart=bool(on))
        log("автозапуск:", "вкл" if on else "выкл")
    except Exception as e:
        log("автозапуск — ошибка:", e)


def vnum(v):
    return tuple(int(x) for x in re.findall(r"\d+", str(v))[:4])


def shell_update_check():
    """Обновление самой программы для ПК (окно, трей) — вместе с обновлением VortexGram по кнопке.
    Файлы берутся с того же сайта (pc-app/), каждый сверяется по SHA-256 из versions.json."""
    import hashlib
    import urllib.request
    try:
        with urllib.request.urlopen(URL + "versions.json?t=" + str(int(time.time())), timeout=20) as r:
            info = json.loads(r.read().decode("utf-8")).get("channels", {}).get("desktop", {}).get("shell") or {}
        nv, files = info.get("version"), info.get("files") or {}
        if not nv or not files or vnum(nv) <= vnum(VERSION):
            return None
        got = {}
        for name, sha in files.items():
            if not re.fullmatch(r"[\w.-]+\.py", name):
                raise ValueError("странное имя файла " + name)
            with urllib.request.urlopen(URL + "pc-app/vortexgram/" + name + "?v=" + nv, timeout=30) as r:
                data = r.read()
            if hashlib.sha256(data).hexdigest() != sha:
                raise ValueError("файл не совпал по SHA-256: " + name)
            got[name] = data
        for name, data in got.items():
            tmp = PKG / (name + ".new")
            tmp.write_bytes(data)
            os.replace(tmp, PKG / name)
        log("программа обновлена до", nv)
        return nv
    except Exception as e:
        log("обновление программы не удалось:", e)
        return None


def in_vm():
    try:
        v = subprocess.run(["systemd-detect-virt", "--vm"], capture_output=True, text=True, timeout=3).stdout.strip()
        return v if v and v != "none" else ""
    except Exception:
        return ""


def pick_mode(s, vm):
    """Какой способ отрисовки пробовать сейчас."""
    ok = s.get("render_ok")
    if isinstance(ok, int) and 0 <= ok < len(MODES):
        return ok, False  # уже проверенный рабочий
    bad = [m for m in s.get("render_bad", []) if isinstance(m, int)]
    order = list(range(len(MODES))) if vm else [3, 4, 0, 1, 2]
    for m in order:
        if m not in bad:
            return m, True  # ещё не проверенный — проверяю
    return (0 if vm else 3), False  # всё перепробовано — больше не перебираю


def apply_mode(m):
    name, platform, flags, env = MODES[m]
    session_wayland = bool(os.environ.get("WAYLAND_DISPLAY"))
    if platform == "xcb" and os.environ.get("DISPLAY"):
        os.environ["QT_QPA_PLATFORM"] = "xcb"
    elif platform == "wayland" and session_wayland:
        os.environ["QT_QPA_PLATFORM"] = "wayland"
    for k, v in env.items():
        os.environ[k] = v
    f = BASE_FLAGS + " " + flags
    if in_vm():
        os.environ["QTWEBENGINE_DISABLE_SANDBOX"] = "1"
        f += " --no-sandbox"
    extra = str(settings().get("web_flags_extra") or "").strip()  # подобрано VortexGram-Fix.bat
    if extra:
        f += " " + extra
    if settings().get("no_proxy"):
        for k in ("http_proxy", "https_proxy", "HTTP_PROXY", "HTTPS_PROXY", "all_proxy", "ALL_PROXY"):
            os.environ.pop(k, None)
    os.environ["QTWEBENGINE_CHROMIUM_FLAGS"] = f
    return name, f


def main():
    try:
        LOG.parent.mkdir(parents=True, exist_ok=True)
        if LOG.exists() and LOG.stat().st_size > 400_000:
            LOG.write_text("", encoding="utf-8")
    except Exception:
        pass
    s = settings()
    vm = in_vm()
    mode, testing = pick_mode(s, vm)
    mname, flags = apply_mode(mode)
    log("данные приложения Telegram из прошлой версии:", "есть" if api_hash_part(s) else "нет")
    log(f"=== VortexGram {VERSION} | vm={vm or 'нет'} | сеанс={os.environ.get('XDG_SESSION_TYPE')} | режим {mode}: {mname} | проверка={testing}")
    log("flags:", flags, "| qpa:", os.environ.get("QT_QPA_PLATFORM", "auto"))

    try:
        from PySide6 import __version__ as pyside_ver
        from PySide6.QtCore import QUrl, Qt, QTimer, qInstallMessageHandler
        from PySide6.QtGui import QIcon, QAction, QKeySequence, QShortcut, QColor
        from PySide6.QtNetwork import QNetworkProxy
        from PySide6.QtWidgets import (QApplication, QMainWindow, QSystemTrayIcon, QMenu, QStackedWidget,
                                       QLabel, QMessageBox)
        from PySide6.QtWebEngineCore import QWebEngineProfile, QWebEnginePage, QWebEngineSettings
        from PySide6.QtWebEngineWidgets import QWebEngineView
    except Exception as e:
        log("ОШИБКА импорта Qt:", repr(e))
        notify("VortexGram", f"Не хватает компонента окна ({e}). Запусти VortexGram-Install.bat ещё раз.")
        raise
    log("PySide6", pyside_ver)
    qInstallMessageHandler(lambda t, ctx, msg: log("qt:", msg))


    if s.get("no_proxy"):
        QNetworkProxy.setApplicationProxy(QNetworkProxy(QNetworkProxy.ProxyType.NoProxy))
    elif s.get("use_tor") and not testing:
        QNetworkProxy.setApplicationProxy(QNetworkProxy(QNetworkProxy.ProxyType.Socks5Proxy, "127.0.0.1", 9050))
        log("Tor включён")

    QApplication.setAttribute(Qt.ApplicationAttribute.AA_ShareOpenGLContexts)  # нужно движку страниц до создания приложения
    QApplication.setApplicationName("VortexGram")
    QApplication.setDesktopFileName("vortexgram")
    app = QApplication(sys.argv)
    app.setQuitOnLastWindowClosed(False)
    # один экземпляр программы: повторный запуск показывает уже открытое окно,
    # а если старый экземпляр завис и не отвечает — закрываю его и запускаюсь сам
    import fcntl
    import signal
    from PySide6.QtNetwork import QLocalSocket, QLocalServer
    SOCK = f"vortexgram-{os.getuid()}"
    DATA.mkdir(parents=True, exist_ok=True)
    lock = open(DATA / "app.lock", "a+")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        sock = QLocalSocket()
        sock.connectToServer(SOCK)
        if sock.waitForConnected(1500):
            sock.write(b"show"); sock.flush()
            if sock.waitForReadyRead(2500) and bytes(sock.readAll()).startswith(b"ok"):
                log("уже запущен — показал его окно")
                sys.exit(0)
        log("старый экземпляр не отвечает — закрываю его")
        try:
            lock.seek(0); old = int((lock.read() or "0").strip() or 0)
        except Exception:
            old = 0
        pids = [old] if old and old != os.getpid() else []
        if not pids:  # старая версия не записала свой номер — ищу по имени
            out = subprocess.run(["pgrep", "-af", "python.* -m vortexgram"], capture_output=True, text=True).stdout.splitlines()
            pids = [int(l.split()[0]) for l in out if l.split() and l.split()[0].isdigit()
                    and int(l.split()[0]) != os.getpid() and "--voice" not in l and "--classic" not in l]
        for old in pids:
            subprocess.run(["pkill", "-TERM", "-P", str(old)], capture_output=True)
            try:
                os.kill(old, signal.SIGTERM)
            except Exception:
                pass
            for _ in range(20):
                time.sleep(0.2)
                try:
                    os.kill(old, 0)
                except Exception:
                    break
            else:
                try:
                    os.kill(old, signal.SIGKILL)
                except Exception:
                    pass
        for _ in range(50):  # дождаться, пока старый отпустит (до 10 сек)
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except OSError:
                time.sleep(0.2)
    lock.seek(0); lock.truncate(); lock.write(str(os.getpid())); lock.flush()
    icon = QIcon(str(ICON))
    app.setWindowIcon(icon)
    log("платформа окна:", app.platformName())

    profile = QWebEngineProfile("vortexgram", app)  # свой постоянный профиль: вход сохраняется
    profile.setPersistentStoragePath(str(DATA / "storage"))
    profile.setCachePath(str(DATA / "cache"))
    profile.setPersistentCookiesPolicy(QWebEngineProfile.PersistentCookiesPolicy.ForcePersistentCookies)
    profile.setHttpUserAgent(profile.httpUserAgent() + f" VortexGramDesktop/{VERSION}")
    # (кэш не чищу при запуске: очистка кэша в Qt WebEngine задерживает загрузку страницы —
    #  свежую версию и так даёт Service Worker «сначала сеть»)

    from PySide6.QtCore import QProcess
    pending = []

    def presenter(n):  # уведомления VortexGram → уведомления Fedora; клик по ним открывает окно
        try:
            n.show()
            if not shutil.which("notify-send"):
                return
            pr = QProcess(app)
            pending.append(pr)
            def done(*_):
                out = bytes(pr.readAllStandardOutput()).decode(errors="ignore")
                if "open" in out or "default" in out:
                    try:
                        n.click()
                    except Exception:
                        pass
                    show_win()
                if pr in pending:
                    pending.remove(pr)
            pr.finished.connect(done)
            pr.start("notify-send", ["-a", "VortexGram", "-i", str(ICON), "--wait",
                                     "--action=default=Открыть", "--action=open=Открыть VortexGram",
                                     "--", n.title(), n.message()[:300]])
        except Exception as e:
            log("уведомление:", e)
    try:
        profile.setNotificationPresenter(presenter)
    except Exception:
        pass

    class Page(QWebEnginePage):
        def javaScriptConsoleMessage(self, level, msg, line, src):
            if "error" in str(level).lower() or "Error" in msg:
                log("js:", msg, f"({src.rsplit('/', 1)[-1]}:{line})")

        def acceptNavigationRequest(self, url, nav_type, is_main):
            u = url.toString()
            if is_main and u.startswith("http") and not u.startswith(URL):
                subprocess.Popen(["xdg-open", u], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                return False  # чужие сайты — в обычном браузере
            return True

    page = Page(profile, app)
    st = page.settings()
    for attr, val in (("PlaybackRequiresUserGesture", False), ("JavascriptCanAccessClipboard", True),
                      ("JavascriptCanPaste", True), ("ScreenCaptureEnabled", True), ("WebGLEnabled", True),
                      ("Accelerated2dCanvasEnabled", True), ("LocalStorageEnabled", True)):
        if hasattr(QWebEngineSettings.WebAttribute, attr):
            st.setAttribute(getattr(QWebEngineSettings.WebAttribute, attr), val)
    page.setBackgroundColor(QColor("#0b0f17"))

    # микрофон, камера, уведомления, геолокация — разрешаю (это твоя программа)
    try:
        page.permissionRequested.connect(lambda perm: perm.grant())  # Qt 6.8+
    except Exception:
        pass
    try:
        page.featurePermissionRequested.connect(
            lambda origin, feature: page.setFeaturePermission(origin, feature, QWebEnginePage.PermissionPolicy.PermissionGrantedByUser))
    except Exception:
        pass
    def new_window(req):
        u = req.requestedUrl().toString()
        if u.startswith("vgapp:"):  # команда от страницы VortexGram (window.open("vgapp:…"))
            cmd = u[len("vgapp:"):]
            log("команда от страницы:", cmd)
            if cmd.startswith("autostart="):
                set_autostart(cmd.endswith("1"))
            return
        subprocess.Popen(["xdg-open", u], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    page.newWindowRequested.connect(new_window)

    view = QWebEngineView()
    view.setPage(page)
    view.setZoomFactor(float(s.get("web_zoom", 1.2)))  # крупнее — для зрения

    # экран загрузки — обычная надпись Qt (не страница): если видишь её, окно программы рисуется
    splash = QLabel()
    splash.setAlignment(Qt.AlignmentFlag.AlignCenter)
    splash.setWordWrap(True)
    splash.setStyleSheet("background:#0b0f17;color:#e6edf6;font-size:26px;padding:40px")
    splash.setText("⏳ Загружаю VortexGram…")
    stack = QStackedWidget()
    stack.addWidget(splash)
    stack.addWidget(view)

    has_tray = QSystemTrayIcon.isSystemTrayAvailable()

    class Win(QMainWindow):
        told = False

        def closeEvent(self, ev):  # закрыл окно — VortexGram работает дальше в трее
            if has_tray:
                ev.ignore()
                self.hide()
                if not self.told:
                    self.told = True
                    notify("VortexGram работает в фоне", "Уведомления и автоответы работают. Выйти — правый клик по значку в трее.")
            else:
                ev.accept()
                app.quit()

    win = Win()

    def show_win(*_):
        win.showNormal(); win.raise_(); win.activateWindow()

    QLocalServer.removeServer(SOCK)
    server = QLocalServer(app)
    server.listen(SOCK)

    def on_conn():
        c = server.nextPendingConnection()
        if not c:
            return
        def handle():
            c.readAll(); c.write(b"ok"); c.flush(); show_win()
        c.readyRead.connect(handle)
    server.newConnection.connect(on_conn)
    win.setWindowTitle("VortexGram")
    win.setWindowIcon(icon)
    win.setCentralWidget(stack)
    win.resize(1280, 820)

    state = {"loaded": False, "checked": not testing}

    def restart_with(next_bad=None):
        if next_bad is not None:
            bad = set(settings().get("render_bad", []))
            bad.add(next_bad)
            save(render_bad=sorted(bad), render_ok=None)
        log("перезапуск программы")
        try:
            lock.close()
        except Exception:
            pass
        os.execv(sys.executable, [sys.executable, "-m", "vortexgram"])

    def all_failed():
        keep = 0 if vm else 3
        log("ни один режим не прошёл проверку — оставляю режим", keep)
        save(render_ok=keep)
        QMessageBox.warning(win, "VortexGram",
                            "Не получилось проверить, видно ли страницу ни в одном режиме.\n\n"
                            "Если окно чёрное: нажми F9 — программа переберёт способы отрисовки заново.\n"
                            "Или запусти на Windows файл VortexGram-Check.bat и пришли отчёт.")

    # ---- самопроверка: закрашиваю страницу розовым и делаю снимок окна изнутри программы ----
    def self_check():
        if state["checked"]:
            return
        page.runJavaScript("(()=>{let d=document.getElementById('vgprobe');if(!d){d=document.createElement('div');d.id='vgprobe';"
                           "d.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#ff00ff';document.documentElement.append(d)}return 1})()")
        QTimer.singleShot(1200, measure)

    def measure():
        img = view.grab().toImage()
        w, h = img.width(), img.height()
        pink = total = 0
        if w > 10 and h > 10:
            for y in range(5, h, max(1, h // 30)):
                for x in range(5, w, max(1, w // 40)):
                    c = img.pixelColor(x, y)
                    total += 1
                    if c.red() > 200 and c.green() < 90 and c.blue() > 200:
                        pink += 1
        share = pink / total if total else 0
        page.runJavaScript("document.getElementById('vgprobe')?.remove()")
        log(f"самопроверка режима {mode} ({mname}): снимок {w}x{h}, розового {share:.0%}")
        state["checked"] = True
        if share > 0.5:
            save(render_ok=mode, render_bad=[])
            log("✔ режим рабочий — запомнил")
            notify("VortexGram", f"Окно работает (режим: {mname})")
            return
        nxt, still = pick_mode({**settings(), "render_bad": list(set(settings().get("render_bad", [])) | {mode})}, vm)
        if still:
            notify("VortexGram", "Окно не отрисовалось — пробую другой способ…")
            restart_with(mode)
        else:
            all_failed()

    def loaded(ok):
        url = page.url().toString()
        log("страница", "загружена" if ok else "НЕ загрузилась", url)
        if ok:
            if not state["loaded"] and settings().get("profile_reset_done"):
                save(profile_reset_done=False)
            state["loaded"] = True
            stack.setCurrentWidget(view)
            if not state["checked"]:
                QTimer.singleShot(2500, self_check)
        elif "/releases/" in url and not state.get("fellback"):  # нужной версии нет на сайте — последняя для ПК
            state["fellback"] = True
            view.setUrl(QUrl(URL + "desktop.html"))
        else:
            splash.setText("⚠️ Не удалось открыть VortexGram — нет интернета?\n\nПроверь сеть, потом нажми F5.")
            stack.setCurrentWidget(splash)
    page.loadFinished.connect(loaded)
    page.loadStarted.connect(lambda: log("загрузка началась:", page.url().toString() or start_url(settings())))
    page.loadProgress.connect(lambda p: p in (10, 50, 100) and log("загрузка", f"{p}%"))

    def crashed(status, code):
        log("страница упала:", status, code)
        if testing and not state["checked"]:
            state["checked"] = True
            restart_with(mode)  # в этом режиме движок падает — следующий
        else:
            QTimer.singleShot(1500, lambda: view.setUrl(QUrl(start_url(settings()))))
    page.renderProcessTerminated.connect(crashed)

    def watchdog_retry():
        if not state["loaded"]:
            log("за 20 секунд страница не загрузилась — загружаю заново")
            splash.setText("⏳ Загружаю VortexGram… (ещё попытка)")
            view.setUrl(QUrl(start_url(settings())))

    def watchdog_reset():
        if state["loaded"]:
            return
        log("за 45 секунд страница не загрузилась")
        if not settings().get("profile_reset_done"):
            # хранилище движка страниц могло испортиться — откладываю его в сторону и запускаю с чистым
            bak = DATA / f"storage.bak-{int(time.time())}"
            try:
                if (DATA / "storage").exists():
                    shutil.move(str(DATA / "storage"), str(bak))
                shutil.rmtree(DATA / "cache", ignore_errors=True)
                log("старое хранилище отложено:", bak)
            except Exception as e:
                log("не смог отложить хранилище:", e)
            save(profile_reset_done=True)
            restart_with()
            return
        splash.setText("⏳ VortexGram долго грузится…\n\nПроверь интернет. F5 — попробовать снова, F9 — другой способ отрисовки.")
        stack.setCurrentWidget(splash)
    QTimer.singleShot(20000, watchdog_retry)
    QTimer.singleShot(45000, watchdog_reset)

    def remember(url):  # перешли на новую версию кнопкой «Обновить» — запоминаю её
        m = re.search(r"/releases/(\d+(?:\.\d+){1,3})/", url.toString())
        if m and settings().get("desktop_version") != m.group(1):
            first = settings().get("desktop_version") is None
            save(desktop_version=m.group(1))
            log("версия для ПК:", m.group(1))
            if not first:  # обновился по кнопке — заодно обновляю саму программу, если для неё есть новое
                import threading
                res = {}
                threading.Thread(target=lambda: res.setdefault("v", shell_update_check()), daemon=True).start()
                def wait_res(n=0):
                    if "v" not in res:
                        return QTimer.singleShot(500, lambda: wait_res(n + 1)) if n < 120 else None
                    if res["v"]:
                        notify("VortexGram", f"Программа обновлена до {res['v']} — перезапускаю")
                        QTimer.singleShot(1500, restart_with)
                wait_res()
    page.urlChanged.connect(remember)

    def recheck_modes():  # F9: заново перебрать способы отрисовки
        save(render_ok=None, render_bad=[])
        notify("VortexGram", "Заново проверяю, как рисовать окно…")
        restart_with()

    # Ctrl + / Ctrl - / Ctrl 0 — размер текста, F5 — обновить, F9 — перебрать режимы окна
    def zoom(d):
        z = 1.2 if d == 0 else max(0.6, min(2.5, view.zoomFactor() + d))
        view.setZoomFactor(z)
        save(web_zoom=round(z, 2))
    for keys, fn in (("Ctrl++", lambda: zoom(0.1)), ("Ctrl+=", lambda: zoom(0.1)), ("Ctrl+-", lambda: zoom(-0.1)),
                     ("Ctrl+0", lambda: zoom(0)), ("F5", lambda: view.setUrl(QUrl(start_url(settings())))),
                     ("Ctrl+R", view.reload), ("F9", recheck_modes)):
        QShortcut(QKeySequence(keys), win, activated=fn)

    # трей
    tray = QSystemTrayIcon(icon, app)
    menu = QMenu()
    a_show = QAction("Открыть VortexGram", menu)
    a_show.triggered.connect(show_win)
    a_mode = QAction("Окно чёрное? Перебрать способы (F9)", menu)
    a_mode.triggered.connect(recheck_modes)
    a_quit = QAction("Выйти полностью", menu)
    a_quit.triggered.connect(app.quit)
    for a in (a_show, a_mode):
        menu.addAction(a)
    menu.addSeparator()
    menu.addAction(a_quit)
    tray.setContextMenu(menu)
    tray.setToolTip("VortexGram")
    tray.activated.connect(lambda r: a_show.trigger())
    tray.show()

    from PySide6.QtGui import QPixmap, QPainter, QFont
    def badge_icon(n):
        if not n:
            return icon
        pm = icon.pixmap(64, 64)
        if pm.isNull():
            pm = QPixmap(64, 64); pm.fill(QColor("#2b5278"))
        p = QPainter(pm)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setBrush(QColor("#e53935")); p.setPen(Qt.PenStyle.NoPen)
        p.drawEllipse(26, 0, 38, 38)
        p.setPen(QColor("white")); f = QFont(); f.setBold(True); f.setPixelSize(22 if n < 10 else 17); p.setFont(f)
        p.drawText(26, 0, 38, 38, int(Qt.AlignmentFlag.AlignCenter), "99+" if n > 99 else str(n))
        p.end()
        return QIcon(pm)

    def on_title(t):
        m = re.match(r"\((\d+)\+?\)", t or "")
        n = int(m.group(1)) if m else 0
        win.setWindowTitle(t or "VortexGram")
        tray.setIcon(badge_icon(n))
        tray.setToolTip(f"VortexGram — непрочитанных: {n}" if n else "VortexGram")
    page.titleChanged.connect(on_title)

    if settings().get("autostart") is None:
        set_autostart(True)  # по умолчанию: VortexGram запускается вместе с Fedora (в трее)
    view.setUrl(QUrl(start_url(s)))
    if "--tray" in sys.argv and has_tray:
        log("запущен в трее (автозапуск)")
    else:
        win.show()
        log("окно показано")
    sys.exit(app.exec())


if __name__ == "__main__":
    main()
