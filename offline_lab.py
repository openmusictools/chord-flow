"""Adapt the pinned Chord Lab snapshot for local use only."""
from pathlib import Path
import re

lab = Path('public/lab')
page = lab / 'index.html'
html = page.read_text(encoding='utf8')
html = html.replace("connect-src https://docs.google.com", "connect-src 'none'")
html = re.sub(r'<button [^>]*data-open-feedback>.*?</button>', '', html)
html = re.sub(r'<a [^>]*href="https://[^"]+"[^>]*>(.*?)</a>', r'\1', html)
html = html.replace('<script src="js/feedback.js"></script>', '')
html = re.sub(r'<footer>.*?</footer><dialog id="licenses">.*?</dialog>', "", html, flags=re.S)
page.write_text(html, encoding='utf8')
app = lab / 'js/app.js'
code = app.read_text(encoding='utf8')
app.write_text(re.sub(r'(?m)^ *ChordFeedback\.init.*$', '', code), encoding='utf8')
(lab / 'js/feedback.js').unlink(missing_ok=True)
