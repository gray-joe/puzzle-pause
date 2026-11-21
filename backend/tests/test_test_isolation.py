import os
import tempfile
from pathlib import Path

import pytest

from app.database import engine

pytestmark = pytest.mark.unit


def test_app_startup_uses_a_temporary_test_database():
    assert engine.url.database is not None
    database = Path(engine.url.database).resolve()
    assert database.is_relative_to(Path(tempfile.gettempdir()).resolve())
    assert str(engine.url) == os.environ["DATABASE_URL"]
    assert database.name == "test.db"
