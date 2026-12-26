"""Extract only independent primary evidence, never MIT publisher text."""
import importlib.util
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
from html.parser import HTMLParser

spec = importlib.util.spec_from_file_location("source_reader", Path(__file__).with_name("fetch-standalone.py"))
reader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reader)

USER_AGENT = "CoreSignal editorial source reader/1.0"
def robots_allows(url):
    parsed = reader.public_url(url)
    host = parsed.hostname
    if host.endswith("technologyreview.com"):
        return False
    connection = reader.PinnedHTTPS(host, reader.public_addresses(host)[0])
    try:
        connection.request("GET", "/robots.txt", headers={"User-Agent": USER_AGENT, "Accept-Encoding":"identity"})
        with connection.getresponse() as response:
            if response.status == 404:
                return True
            if response.status != 200 or response.getheader("Content-Encoding","identity").lower() != "identity":
                return False
            data = response.read(256 * 1024 + 1)
            if len(data) > 256 * 1024:
                return False
        parser = RobotFileParser()
        parser.parse(data.decode("utf-8", errors="replace").splitlines())
        return parser.can_fetch(USER_AGENT, url)
    finally:
        connection.close()

class AuthorParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.authors = []
    def handle_starttag(self, tag, attrs):
        if tag != "meta":
            return
        attrs = dict(attrs)
        if attrs.get("name", "").lower() in ("author", "citation_author") and attrs.get("content"):
            self.authors.append(attrs["content"])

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
            canonical, content_type, charset, data = reader.download(url, allow_host=lambda host: not host.endswith("technologyreview.com"), allow_url=robots_allows)
            if urlsplit(canonical).hostname.endswith("technologyreview.com") or urlsplit(canonical).query:
                raise ValueError("Publisher evidence is restricted")
            title, content = reader.extract(data, content_type, charset)
            evidence = " ".join(content.split()[:3500])[:20000]
            if len(evidence.split()) < 100:
                raise ValueError("Insufficient independent evidence")
            authors = []
            if content_type in ("text/html", "application/xhtml+xml"):
                parser = AuthorParser()
                parser.feed(data.decode(charset or "utf-8", errors="replace"))
                authors = list(dict.fromkeys(" ".join(a.split())[:250] for a in parser.authors))[:10]
            result.append({**candidate, "evidenceAuthors": authors, "evidenceTitle": " ".join(title.split())[:250] or parsed.hostname,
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
