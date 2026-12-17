import sys

if "--voice" in sys.argv:
    from .voice_app import main
elif "--classic" in sys.argv:
    from .app import main          # прежний VortexGram для Fedora
else:
    from .webapp import main       # новая версия: звонки, видео, ИИ-фон, маски, боты — в окне программы

main()
