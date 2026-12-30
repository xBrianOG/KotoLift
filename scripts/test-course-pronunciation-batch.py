#!/usr/bin/env python3
"""Fast, offline regression checks for public course manifest/pack/reading logic."""
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

spec=importlib.util.spec_from_file_location("course_generator",Path(__file__).with_name("generate-course-pronunciation-batch.py"))
batch=importlib.util.module_from_spec(spec);spec.loader.exec_module(batch)


class BatchTests(unittest.TestCase):
    def test_exact_key_preserves_question_case_and_punctuation(self):
        self.assertNotEqual(batch.clip_name("Hello?"),batch.clip_name("Hello."))
        self.assertNotEqual(batch.clip_name("Word"),batch.clip_name("word"))
        self.assertEqual(batch.canonical(" cafe\u0301 "), "café")
        with self.assertRaises(ValueError):
            batch.canonical("bad\x00text")

    def test_japanese_phonetic_equivalence_and_ambiguous_reading(self):
        self.assertEqual(batch.kana_key("つづける"),batch.kana_key("ツズケル"))
        self.assertEqual(batch.kana_key("ちぢむ"),batch.kana_key("チジム"))
        self.assertEqual(batch.kana_key("を"),batch.kana_key("オ"))
        self.assertEqual(batch.kana_key("きのう"),batch.kana_key("キノー"))
        self.assertNotEqual(batch.kana_key("あく"),batch.kana_key("ヒラク"))
        self.assertNotEqual(batch.kana_key("は"),batch.kana_key("ワ"))

    def test_deterministic_bounded_partition(self):
        # Synthetic payloads test deterministic packaging only, not pronunciation.
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);work=root/"work";release=root/"release"
            clips=work/"clips/ja";clips.mkdir(parents=True)
            index={"en":{},"ja":{}}
            for i in range(7):
                text=f"fixture {i}"
                name=batch.clip_name(text)
                index["ja"][text]=name
                (clips/name).write_bytes(bytes([i])*250_000)
            packs=batch.package(work,release,index)
            self.assertEqual(len(packs),3)
            self.assertEqual(sum(len(p["clips"]) for p in packs),7)
            for p in packs:
                self.assertLessEqual(p["bytes"],batch.PACK_MAX_BYTES)
                file=release/"public/assets"/p["file"]
                self.assertEqual(batch.sha_file(file),p["sha256"])
                with zipfile.ZipFile(file) as z:
                    self.assertIsNone(z.testzip())
                    self.assertEqual(sorted(z.namelist()),p["clips"])
            again=batch.package(work,release,index)
            self.assertEqual(again,packs)


if __name__=="__main__":
    unittest.main()
