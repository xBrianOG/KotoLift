#!/usr/bin/env python3
"""Fast, offline regression checks for supplemental EN exact-key/pack logic."""
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

spec=importlib.util.spec_from_file_location("extra_generator",Path(__file__).with_name("generate-english-extra-pronunciation.py"))
batch=importlib.util.module_from_spec(spec);spec.loader.exec_module(batch)


class ExtraBatchTests(unittest.TestCase):
    def test_exact_key_preserves_question_case_and_punctuation(self):
        self.assertNotEqual(batch.clip_name("Hello?"),batch.clip_name("Hello."))
        self.assertNotEqual(batch.clip_name("Word"),batch.clip_name("word"))
        self.assertEqual(batch.canonical(" cafe\u0301 "), "café")
        with self.assertRaises(ValueError):
            batch.canonical("bad\x00text")

    def test_deterministic_bounded_partition_without_japanese_assets(self):
        # Synthetic payloads test deterministic packaging only, not pronunciation.
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);work=root/"work";release=root/"release"
            clips=work/"clips/en";clips.mkdir(parents=True)
            index={"en":{},"ja":{}}
            legacy=release/"public/assets/course-pronunciation-v2-ja-001.zip"
            legacy.parent.mkdir(parents=True)
            legacy.write_bytes(b"untouched-JP")
            for i in range(7):
                text=f"fixture {i}"
                name=batch.clip_name(text)
                index["en"][text]=name
                (clips/name).write_bytes(bytes([i])*250_000)
            packs=batch.package(work,release,index)
            self.assertEqual(len(packs),3)
            self.assertEqual(sum(len(p["clips"]) for p in packs),7)
            self.assertEqual(legacy.read_bytes(),b"untouched-JP")
            written=json.loads((release/"src/content/englishCoursePronunciationExtraIndex.json").read_text())
            self.assertEqual(written,{"en":index["en"]})
            for p in packs:
                self.assertLessEqual(p["bytes"],batch.PACK_MAX_BYTES)
                file=release/"public/assets"/p["file"]
                self.assertEqual(batch.sha_file(file),p["sha256"])
                with zipfile.ZipFile(file) as z:
                    self.assertIsNone(z.testzip())
                    self.assertEqual(sorted(z.namelist()),p["clips"])
            self.assertEqual(batch.package(work,release,index),packs)


if __name__=="__main__":
    unittest.main()
