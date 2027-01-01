from pathlib import Path
import re
page=Path('index.html')
html=page.read_text()
def size(m):
    n=Path('files',m[2]).stat().st_size
    assert n>0
    print(m[2],n)
    return f'{m[1]}{n/1_000_000:.2f} MB'
html,count=re.subn(r'(href="[^"]*/download/v2\.1\.1/([^"/]+)">[^<]*? · )[\d.]+ MB',size,html)
assert count==3
page.write_text(html)
