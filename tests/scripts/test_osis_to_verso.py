"""Tests de scripts/osis_to_verso.py : `python3 -m unittest discover tests/scripts`."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parents[2] / "scripts" / "osis_to_verso.py"
HEAD = '<osis xmlns="http://www.bibletechnologies.net/2003/OSIS/namespace"><osisText><div type="book" osisID="Gen">'
FOOT = "</div></osisText></osis>"


def verse(ref, text):
    return f'<verse sID="{ref}"/>{text}<verse eID="{ref}"/>'


class OsisToVerso(unittest.TestCase):
    def run_script(self, xml):
        with tempfile.TemporaryDirectory() as tmp:
            src, out = Path(tmp, "in.xml"), Path(tmp, "out.json")
            src.write_text(xml, encoding="utf-8")
            done = subprocess.run(
                [sys.executable, str(SCRIPT), str(src), str(out), "--code", "T", "--name", "Test"],
                capture_output=True, text=True)
            return done, json.loads(out.read_text(encoding="utf-8")) if out.exists() else None

    def chapters(self, body):
        done, bible = self.run_script(HEAD + body + FOOT)
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(bible["books"][0]["name"], "Genèse")
        return bible["books"][0]["chapters"]

    def test_notes_and_titles_are_removed(self):
        body = "<title>Titre</title>" + verse("Gen.1.1", "Un <note>n</note>texte .")
        self.assertEqual(self.chapters(body), [["Un texte."]])

    def test_missing_verses_and_chapters_keep_their_place(self):
        body = verse("Gen.1.1", "Un") + verse("Gen.1.3", "Trois") + verse("Gen.3.1", "C3")
        self.assertEqual(self.chapters(body), [["Un", "", "Trois"], [], ["C3"]])

    def test_verses_as_containers(self):
        body = '<verse osisID="Gen.1.1">Un <hi>gras</hi></verse> <verse osisID="Gen.1.2">Deux</verse>'
        self.assertEqual(self.chapters(body), [["Un gras", "Deux"]])

    def test_lists_ranges_parts_and_prefix(self):
        body = (verse("Gen.1.1 Gen.1.2", "Un et deux") + verse("Gen.1.3-Gen.1.5", "Plage")
                + verse("Bible.T:Gen.1.6!a", "Six") + verse("Gen.1.6!b", "suite"))
        self.assertEqual(self.chapters(body), [["Un et deux", "", "Plage", "", "", "Six suite"]])

    def test_stray_tag_is_removed(self):
        self.assertEqual(self.chapters(verse("Gen.1.1", "Un <pnodit>deux")), [["Un deux"]])

    def test_failures_write_nothing_and_say_why(self):
        for xml in (HEAD + FOOT, HEAD + "<p>coupé", "x", HEAD + verse("Gen", "Un") + FOOT):
            done, bible = self.run_script(xml)
            self.assertNotEqual(done.returncode, 0, xml)
            self.assertIsNone(bible)
            self.assertIn("Erreur", done.stderr)
            self.assertNotIn("Traceback", done.stderr)


if __name__ == "__main__":
    unittest.main()
