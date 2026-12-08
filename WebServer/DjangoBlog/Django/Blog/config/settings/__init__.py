import os

_settings_module = os.environ.get("DJANGO_SETTINGS_MODULE", "config.settings.local")

if _settings_module.endswith(".local"):
    from .local import *  # noqa: F403
elif _settings_module.endswith(".server"):
    from .server import *  # noqa: F403
else:
    from .local import *  # noqa: F403
