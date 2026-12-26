"""Fetch public, operator-selected evidence. Never log URLs or source text."""

import http.client
import ipaddress
import json
import os
import re
import resource
import socket
import ssl
import subprocess
import sys
import tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit

LIMIT = 8 * 1024 * 1024


class SourceError(Exception):
    pass


def public_url(value):
    if len(value) > 2048 or re.search(r"[\x00-\x20\x7f\\]", value):
        raise SourceError("Enter a public HTTPS URL.")
    url = urlsplit(value)
    if (url.scheme != "https" or not url.hostname or url.port not in (443, None)
            or url.username or url.password or "." not in url.hostname
            or not re.fullmatch(r"[a-zA-Z0-9.-]+", url.hostname)):
        raise SourceError("Enter a public HTTPS URL without credentials or custom ports.")
    return url


def public_addresses(host):
    addresses = {item[4][0] for item in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}
    for value in addresses:
        ip = ipaddress.ip_address(value)
        if (not ip.is_global or ip.is_multicast or ip.is_reserved or ip.is_loopback
                or (ip.version == 6 and (ip.ipv4_mapped or ip.sixtofour or ip.teredo
                                         or ip not in ipaddress.ip_network("2000::/3")))):
            raise SourceError("The source resolved to an unsupported address.")
    # A GitHub-hosted runner may only have IPv4 egress.
    return sorted(addresses, key=lambda value: ipaddress.ip_address(value).version)


class PinnedHTTPS(http.client.HTTPSConnection):
    def __init__(self, host, address):
        super().__init__(host, timeout=12, context=ssl.create_default_context())
        self._create_connection = lambda _, timeout, bind=None: socket.create_connection((address, 443), timeout, bind)


def download(value, *, allow_host=lambda _host: True, allow_url=lambda _url: True):
    for _ in range(5):
        url = public_url(value)
        host = url.hostname
        if not allow_host(host) or not allow_url(value):
            raise SourceError("Restricted evidence host.")
        addresses = public_addresses(host)
        if not addresses:
            raise SourceError("The source could not be resolved.")
        connection = PinnedHTTPS(host, addresses[0])
        target = urlunsplit(("", "", url.path or "/", url.query, ""))
        try:
            connection.request("GET", target, headers={
                "User-Agent": "CoreSignal editorial source reader/1.0",
                "Accept": "text/html, application/pdf",
                "Accept-Encoding": "identity",
            })
            with connection.getresponse() as response:
                if response.status in (301, 302, 303, 307, 308):
                    location = response.getheader("Location")
                    if not location:
                        raise SourceError("The source returned an invalid redirect.")
                    value = urljoin(value, location)
                    continue
                if response.status != 200:
                    raise SourceError(f"Source returned HTTP {response.status}; access restrictions are not bypassed.")
                content_type = response.headers.get_content_type()
                if content_type not in ("text/html", "application/xhtml+xml", "application/pdf"):
                    raise SourceError("The URL did not return an HTML article or PDF.")
                if response.getheader("Content-Encoding", "identity").lower() != "identity":
                    raise SourceError("Unsupported source encoding.")
                if int(response.getheader("Content-Length", "0")) > LIMIT:
                    raise SourceError("Source exceeds the 8 MiB size limit.")
                data = response.read(LIMIT + 1)
                if len(data) > LIMIT:
                    raise SourceError("Source exceeds the 8 MiB size limit.")
                canonical = urlunsplit(("https", host, url.path or "/", url.query, ""))
                return canonical, content_type, response.headers.get_content_charset(), data
        finally:
            connection.close()
    raise SourceError("Too many redirects.")


class ArticleParser(HTMLParser):
    skip = {"script", "style", "template", "noscript", "nav", "footer", "aside", "svg"}
    blocks = {"p", "div", "li", "h1", "h2", "h3", "br", "pre", "blockquote", "section"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.excluded = []
        self.title = []
        self.body = []
        self.article = []
        self.main = []
        self.active = set()
        self.paywalled = False

    def handle_starttag(self, tag, attrs):
        if tag in self.skip:
            self.excluded.append(tag)
        if tag in ("title", "body", "article", "main"):
            self.active.add(tag)
        if tag in self.blocks:
            self.handle_data(" ")
        if tag == "meta":
            attrs = dict(attrs)
            if (attrs.get("itemprop", "").lower() == "isaccessibleforfree"
                    and attrs.get("content", "").lower() == "false"):
                self.paywalled = True

    def handle_endtag(self, tag):
        if self.excluded and self.excluded[-1] == tag:
            self.excluded.pop()
        self.active.discard(tag)
        if tag in self.blocks:
            self.handle_data(" ")

    def handle_data(self, data):
        if not self.excluded:
            for tag in self.active:
                getattr(self, tag).append(data)


def pdf_limits():
    resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024,) * 2)
    resource.setrlimit(resource.RLIMIT_FSIZE, (2 * 1024 * 1024,) * 2)


def extract(data, content_type, charset):
    if content_type == "application/pdf":
        if not data.startswith(b"%PDF-"):
            raise SourceError("The response is not a valid PDF.")
        with tempfile.TemporaryDirectory() as folder:
            pdf = Path(folder) / "source.pdf"
            txt = Path(folder) / "source.txt"
            pdf.write_bytes(data)
            subprocess.run(["pdftotext", "-f", "1", "-l", "20", str(pdf), str(txt)],
                           check=True, timeout=20, preexec_fn=pdf_limits,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            contents = txt.read_text(encoding="utf-8", errors="replace")
        # The operator can override the first nonblank line of text.
        title = next((line.strip() for line in contents.splitlines() if line.strip()), "")
        return title, contents

    page = data.decode(charset or "utf-8", errors="replace")
    if re.search(r'"isAccessibleForFree"\s*:\s*(?:false|"false")', page, re.I):
        raise SourceError("The publisher marks this content as paywalled.")
    parser = ArticleParser()
    parser.feed(page)
    if parser.paywalled:
        raise SourceError("The publisher marks this content as paywalled.")
    return "".join(parser.title), "".join(parser.article or parser.main or parser.body)


def main():
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    inputs = event["inputs"]
    source = inputs["source_url"]
    if urlsplit(source).query:
        raise SourceError("Use a public, clean link without query parameters or access tokens.")
    canonical, content_type, charset, data = download(source)
    if urlsplit(canonical).query:
        raise SourceError("The source redirected to a URL with query parameters; supply its clean public URL.")
    title, content = extract(data, content_type, charset)
    title = " ".join((inputs.get("source_title") or title).split())[:250]
    summary = " ".join(content.split()[:5000])[:28000]
    if len(summary.split()) < 100:
        raise SourceError("Too little extractable text; scanned PDFs and sign-in pages are not supported.")
    Path(sys.argv[1]).write_text(json.dumps({
        "title": title or urlsplit(canonical).hostname,
        "url": canonical,
        "summary": summary,
    }), encoding="utf-8")
    print("Extracted sufficient source text for editorial review.")


if __name__ == "__main__":
    try:
        main()
    except SourceError as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(1)
    except Exception:
        print("Source download or extraction failed.", file=sys.stderr)
        sys.exit(1)
