import json
import re
import tempfile
import unittest
from pathlib import Path

import serve
from scripts.build_static_site import REQUIRED_FILES, build_static_site

ROOT_DIR = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT_DIR / "web"


class TestStaticSiteBuild(unittest.TestCase):
    def test_build_static_site_produces_all_required_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            dist = Path(tmp) / "dist"
            sizes = build_static_site(WEB_DIR, dist)
            for rel in REQUIRED_FILES:
                self.assertIn(rel, sizes)
                self.assertGreater(sizes[rel], 0)
                self.assertTrue((dist / rel).is_file())

    def test_index_html_references_existing_assets_and_valid_ramps(self):
        html = (WEB_DIR / "index.html").read_text(encoding="utf-8")
        self.assertIn('href="styles.css"', html)
        self.assertIn('src="app.js"', html)
        self.assertIn('href="favicon.svg?v=2"', html)
        self.assertNotIn('value="detailed"', html)
        for val in ("classic", "blocks", "binary", "minimal"):
            self.assertIn(f'value="{val}"', html)

        # Ensure app.js references the sample video file that exists in web/assets/
        js = (WEB_DIR / "app.js").read_text(encoding="utf-8")
        self.assertIn("assets/eyes.mp4", js)
        self.assertTrue((WEB_DIR / "assets" / "eyes.mp4").is_file())

    def test_firebase_hosting_configuration(self):
        firebaserc = json.loads((ROOT_DIR / ".firebaserc").read_text(encoding="utf-8"))
        self.assertEqual(firebaserc["projects"]["default"], "repo-diligence-app")

        cfg = json.loads((ROOT_DIR / "firebase.json").read_text(encoding="utf-8"))
        hosting = cfg["hosting"]
        self.assertEqual(hosting["site"], "ascii-studio-app")
        self.assertEqual(hosting["public"], "dist")
        self.assertTrue(hosting["cleanUrls"])
        self.assertFalse(hosting["trailingSlash"])

        pdf_rules = [h for h in hosting["headers"] if h["source"] == "**/*.pdf"]
        self.assertEqual(len(pdf_rules), 1)
        pdf_headers = {h["key"]: h["value"] for h in pdf_rules[0]["headers"]}
        self.assertEqual(pdf_headers["Content-Type"], "application/pdf")
        self.assertEqual(pdf_headers["Content-Disposition"], "inline")
        self.assertEqual(pdf_headers["X-Content-Type-Options"], "nosniff")

    def test_local_range_server_regex(self):
        self.assertIsNotNone(re.match(serve.RANGE_RE, "bytes=0-1023"))
        self.assertIsNotNone(re.match(serve.RANGE_RE, "bytes=1024-"))
        self.assertEqual(serve.WEB_DIR, WEB_DIR)


if __name__ == "__main__":
    unittest.main()
