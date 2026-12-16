import importlib.util
import socket
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "fetch_standalone", Path(__file__).with_name("fetch-standalone.py"))
reader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reader)


def dns(ip):
    return (socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, 443))


class ExtractionTest(unittest.TestCase):
    def test_source_parser(self):
        page = b"<html><title>One paper</title><body><nav>Ignore</nav><article><p>Good</p><p>evidence</p><script>Ignore too</script></article></body></html>"
        title, text = reader.extract(page, "text/html", None)
        self.assertEqual(title, "One paper")
        self.assertEqual(text.split(), ["Good", "evidence"])

    def test_pdf_text(self):
        content = b"BT /F1 18 Tf 50 700 Td (A paper with evidence) Tj ET"
        objects = [
            b"<< /Type /Catalog /Pages 2 0 R >>",
            b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
            b"<< /Length %d >>\nstream\n%s\nendstream" % (len(content), content),
        ]
        pdf = b"%PDF-1.4\n"
        offsets = []
        for n, obj in enumerate(objects, 1):
            offsets.append(len(pdf))
            pdf += b"%d 0 obj\n%s\nendobj\n" % (n, obj)
        start = len(pdf)
        pdf += b"xref\n0 6\n0000000000 65535 f \n"
        pdf += b"".join(b"%010d 00000 n \n" % offset for offset in offsets)
        pdf += b"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF" % start
        title, text = reader.extract(pdf, "application/pdf", None)
        self.assertEqual(title, "A paper with evidence")
        self.assertIn(title, text)

    def test_paywall_metadata(self):
        with self.assertRaises(reader.SourceError):
            reader.extract(b'<script>{"isAccessibleForFree":false}</script>', "text/html", None)

    def test_https_only(self):
        for url in ["http://publisher.example/a", "https://user@publisher.example/a",
                    "https://publisher.example:8443/a"]:
            with self.subTest(url=url), self.assertRaises(reader.SourceError):
                reader.public_url(url)

    def test_transport_keeps_dns_and_tls_roles_separate(self):
        connection = reader.PinnedHTTPS("publisher.example", "8.8.8.8")
        with patch.object(socket, "create_connection") as dial:
            connection._create_connection(("publisher.example", 443), 12, None)
            dial.assert_called_once_with(("8.8.8.8", 443), 12, None)
        self.assertEqual(connection.host, "publisher.example")

    def test_public_address_policy(self):
        with patch.object(socket, "getaddrinfo", return_value=[dns("8.8.8.8")]):
            self.assertEqual(reader.public_addresses("publisher.example"), ["8.8.8.8"])
        with patch.object(socket, "getaddrinfo", return_value=[dns("8.8.8.8"), dns("127.0.0.1")]):
            with self.assertRaises(reader.SourceError):
                reader.public_addresses("publisher.example")


if __name__ == "__main__":
    unittest.main()
