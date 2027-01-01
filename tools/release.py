#!/usr/bin/env python3
"""Выпуск обновлений VortexGram по каналам.

  python3 tools/release.py bump 5.2.0                 — поднять номер версии в коде
  python3 tools/release.py mobile "что нового" ...    — выпустить текущую версию для планшетов/телефонов
  python3 tools/release.py desktop "что нового" ...   — выпустить для ПК/ноутбуков (делает копию releases/<версия>/)

Планшеты и телефоны открывают корень сайта, поэтому код у них новый сразу после git push;
versions.json говорит уже открытым вкладкам «есть обновление». ПК-программа открывает
«замороженную» копию releases/<версия>/ и переходит на новую только по кнопке «Обновить».
"""
import datetime, json, re, shutil, sys
from pathlib import Path

R = Path(__file__).resolve().parent.parent
FILES = ["index.html", "app.js", "voice.js", "voice-worklet.js", "video-fx.js", "privacy.js", "themes.js", "relax.js", "voicelab.js", "voicedsp.js", "mesh.js", "qrscan.js", "holidays.js", "tree.js", "wish.js", "quill.js", "scenes.js", "fonts/lora-italic.woff", "fonts/lora-regular.woff", "fonts/OFL-Lora.txt"]
VJ = R / "versions.json"


def cur_version():
    return re.search(r'const APP_VERSION = "([\d.]+)"', (R / "app.js").read_text(encoding="utf-8")).group(1)


def load():
    try:
        return json.loads(VJ.read_text(encoding="utf-8"))
    except Exception:
        return {"channels": {}}


def save(v):
    VJ.write_text(json.dumps(v, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def bump(new):
    old = cur_version()
    for f in ["app.js", "index.html", "sw.js", "voicelab.js", "mesh.js"]:
        p = R / f
        p.write_text(p.read_text(encoding="utf-8").replace(old, new), encoding="utf-8")
    print(f"версия {old} → {new}")


def snapshot(ver):
    dst = R / "releases" / ver
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir(parents=True)
    for f in FILES:
        (dst / f).parent.mkdir(parents=True, exist_ok=True)
        if f.endswith((".woff", ".woff2", ".png")):  # двоичные — просто копия
            shutil.copy(R / f, dst / f)
            continue
        t = (R / f).read_text(encoding="utf-8")
        if f == "index.html":
            t = t.replace("<head>", '<head>\n<meta name="vg-root" content="../../">', 1)
            t = t.replace('href="manifest.webmanifest"', 'href="../../manifest.webmanifest"').replace('href="icon-192.png"', 'href="../../icon-192.png"')
        if f in ("app.js", "video-fx.js"):
            t = t.replace('"./vendor/', '"../../vendor/')
        (dst / f).write_text(t, encoding="utf-8")
    return dst


def shell_info():
    """Программа для ПК (окно/трей): файлы в pc-app/vortexgram/, их SHA-256 — в versions.json."""
    import hashlib
    d = R / "pc-app" / "vortexgram"
    if not d.is_dir():
        return None
    files = {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted(d.glob("*.py"))}
    sv = re.search(r'__version__ = "([\d.]+)"', (d / "__init__.py").read_text(encoding="utf-8")).group(1)
    return {"version": sv, "files": files}


def release(channel, notes):
    ver = cur_version()
    v = load()
    entry = {"version": ver, "date": datetime.date.today().isoformat(), "notes": notes}
    if channel == "desktop":
        print("копия для ПК:", snapshot(ver).relative_to(R))
        sh = shell_info()
        if sh:
            entry["shell"] = sh
            print("программа для ПК:", sh["version"], list(sh["files"]))
    v.setdefault("channels", {})[channel] = entry
    save(v)
    print(f"выпущено {ver} для {channel}")


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:] or ["help"]
    if cmd == "bump":
        bump(rest[0])
    elif cmd in ("mobile", "desktop"):
        release(cmd, rest)
    else:
        print(__doc__)
