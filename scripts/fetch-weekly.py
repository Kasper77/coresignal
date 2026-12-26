"""Extract only independent primary evidence, never MIT publisher text."""
import importlib.util
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

spec = importlib.util.spec_from_file_location("source_reader", Path(__file__).with_name("fetch-standalone.py"))
reader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reader)

def main():
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    inputs = event["inputs"]
    candidates = json.loads(inputs["candidates"])
    if not isinstance(candidates, list) or not 1 <= len(candidates) <= 5:
        raise ValueError("Invalid candidate count")
    result = []
    for candidate in candidates:
        try:
            url = candidate["evidenceUrl"]
            parsed = reader.public_url(url)
            if parsed.query or parsed.hostname.endswith("technologyreview.com"):
                raise ValueError("Only clean independent evidence URLs permitted")
            canonical, content_type, charset, data = reader.download(url, allow_host=lambda host: not host.endswith("technologyreview.com"))
            if urlsplit(canonical).hostname.endswith("technologyreview.com") or urlsplit(canonical).query:
                raise ValueError("Publisher evidence is restricted")
            title, content = reader.extract(data, content_type, charset)
            evidence = " ".join(content.split()[:3500])[:20000]
            if len(evidence.split()) < 100:
                raise ValueError("Insufficient independent evidence")
            result.append({**candidate, "evidenceTitle": " ".join(title.split())[:250] or parsed.hostname,
                           "evidenceUrl": canonical, "evidence": evidence})
        except Exception:
            print("One candidate unavailable or restricted; skipped.", file=sys.stderr)
    Path(sys.argv[1]).write_text(json.dumps(result), encoding="utf-8")
    print(f"Extracted independent evidence for {len(result)} candidate(s).")

if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("Weekly evidence extraction failed.", file=sys.stderr)
        sys.exit(1)
