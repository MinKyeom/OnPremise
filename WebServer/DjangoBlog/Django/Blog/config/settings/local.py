from .base import *  # noqa: F403

DEBUG = True
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1", "0.0.0.0"])  # noqa: F405

if "testserver" not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append("testserver")
