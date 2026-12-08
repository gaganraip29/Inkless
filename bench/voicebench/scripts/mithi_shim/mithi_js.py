# Stands in for the browser's espeak-ng (WebAssembly) with the real espeak-ng (espeakng_loader + phonemizer).
import espeakng_loader
from phonemizer.backend.espeak.wrapper import EspeakWrapper
EspeakWrapper.set_library(espeakng_loader.get_library_path())
EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
from phonemizer.backend import EspeakBackend
_b = {}
def phonemize(text, lang):
    if lang not in _b:
        _b[lang] = EspeakBackend(language=lang, preserve_punctuation=True, with_stress=True, tie="^", language_switch="remove-flags")
    return _b[lang].phonemize([text])[0]
