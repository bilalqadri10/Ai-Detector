import io
import json
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
SCHEMA_PATH = HERE.parents[2] / "packages" / "schema" / "envelope.schema.json"


@pytest.fixture(scope="session")
def validate_envelope():
    import jsonschema

    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    validator = jsonschema.Draft202012Validator(schema)

    def _validate(env: dict):
        errors = sorted(validator.iter_errors(env), key=lambda e: list(e.path))
        assert not errors, "; ".join(f"{list(e.path)}: {e.message}" for e in errors)

    return _validate


@pytest.fixture()
def png_bytes():
    from PIL import Image

    img = Image.new("RGB", (320, 240), (120, 180, 200))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


SAMPLE_TEXT = (
    "The industrial revolution transformed the economies of Europe in the nineteenth century. "
    "Factories replaced small workshops, and cities grew quickly as workers moved from the countryside. "
    "New machines such as the steam engine made production faster and cheaper than ever before. "
    "However, the working conditions in many factories were harsh and dangerous for adults and children alike. "
    "Over time, reforms improved safety, limited working hours and introduced basic education for children."
)


@pytest.fixture()
def sample_text():
    return SAMPLE_TEXT
