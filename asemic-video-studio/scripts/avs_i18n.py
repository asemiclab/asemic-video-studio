"""Only translate tool-generated text, never user-provided data."""
import json
import os
from pathlib import Path

_strings = json.loads((Path(__file__).parent.parent / 'assets' / 'strings.en.json').read_text(encoding='utf-8'))

def tr(message):
    return _strings.get(message, message) if os.getenv('AVS_LANG') == 'en' else message
