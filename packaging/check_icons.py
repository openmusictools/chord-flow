"""Compare packaged launcher artwork with the committed Chord Flow icons."""
from io import BytesIO
from pathlib import Path
from struct import pack, unpack_from
from zipfile import ZipFile

import sys
import pefile
from PIL import Image, ImageChops, ImageStat

icons = Path("src-tauri/icons")


def compare(source, packaged, label):
    expected = Image.open(source).convert("RGBA")
    actual = Image.open(BytesIO(packaged)).convert("RGBA")
    if expected.size != actual.size:
        raise ValueError(f"{label}: unexpected size {actual.size}")
    # Ignore invisible RGB values and allow Android resource quantization.
    diff = ImageChops.difference(expected.convert("RGBa"), actual.convert("RGBa"))
    error = max(ImageStat.Stat(diff).mean)
    print(label, expected.size, error)
    if error > 2:
        raise ValueError(f"{label}: wrong launcher artwork")


def resource(entry):
    data = entry.directory.entries[0].data.struct
    return pe.get_data(data.OffsetToData, data.Size)


for path in ([] if "--android-only" in sys.argv else [Path("app.exe"), *Path("downloads").glob("*.exe")]):
    with pefile.PE(str(path), fast_load=True) as pe:
        pe.parse_data_directories(directories=[pefile.DIRECTORY_ENTRY["IMAGE_DIRECTORY_ENTRY_RESOURCE"]])
        resources = {entry.id: entry.directory.entries for entry in pe.DIRECTORY_ENTRY_RESOURCE.entries}
        images = {entry.id: entry for entry in resources[3]}
        group = resource(resources[14][0])
        # Reconstruct the largest ICO frame of the primary Windows icon.
        frames = [group[i:i+14] for i in range(6, len(group), 14)]
        frame = max(frames, key=lambda f: f[0] or 256)
        payload = resource(images[unpack_from("<H", frame, 12)[0]])
        ico = pack("<HHH", 0, 1, 1) + frame[:12] + pack("<I", 22) + payload
        compare(icons / "icon.ico", ico, path)

with ZipFile(next(Path("downloads").glob("*.apk"))) as apk:
    # R8 may shorten resource paths and remove unused legacy variants.
    # Compare decoded artwork, never rely on a filename inside the archive.
    candidates = {}
    for name in apk.namelist():
        if not name.startswith("res/") or not name.endswith((".png", ".webp")):
            continue
        data = apk.read(name)
        with Image.open(BytesIO(data)) as image:
            candidates.setdefault(image.size, []).append((name,data))
    matched = set()
    for source in (icons / "android").glob("mipmap-*/*.png"):
        with Image.open(source) as image:
            variants = candidates.get(image.size, [])
        for name,data in variants:
            try:
                compare(source,data,name)
            except ValueError:
                continue
            print("Verified",source,"as",name)
            matched.add(source.name)
            break
    if "ic_launcher_foreground.png" not in matched or not {"ic_launcher.png","ic_launcher_round.png"} & matched:
        raise ValueError(f"Missing Android launcher artwork: {matched}, sizes: {list(candidates)}")
