"""Run on a clean, ephemeral Android emulator only."""
import os
from pathlib import Path
import subprocess
import time
import re
from xml.etree import ElementTree

report = Path("report")
package = os.getenv('FLOW_PACKAGE','org.openmusictools.chordflow.debug')


def adb(*args, check=True):
    return subprocess.run(["adb", *args], check=check, timeout=60,
                          stdout=subprocess.PIPE).stdout


def shell(*args):
    return adb("shell", *args).decode().strip()


def snapshot(name):
    (report / (name + ".png")).write_bytes(adb("exec-out", "screencap", "-p"))


def wait_text(name, words):
    for _ in range(10):
        shell("uiautomator", "dump", "/sdcard/chord.xml")
        xml = shell("cat", "/sdcard/chord.xml")
        (report / (name + ".xml")).write_text(xml)
        try:
            nodes = ElementTree.fromstring(xml).iter("node")
            for node in nodes:
                label = node.get("text", "") + node.get("content-desc", "")
                if "Pixel Launcher isn't responding" in xml and label == "Close app":
                    left, top, right, bottom = map(int, re.findall(r"\d+", node.get("bounds")))
                    shell("input", "tap", str((left+right)//2), str((top+bottom)//2))
                    break
                if any(word in label for word in words):
                    snapshot(name)
                    print(name, label[:100], flush=True)
                    return list(map(int, re.findall(r"\d+", node.get("bounds"))))
        except ElementTree.ParseError:
            pass
        time.sleep(1)
    raise AssertionError(f"{name} missing: {xml[:600]}")


try:
    for prop in ["ro.build.version.release", "ro.product.cpu.abilist", "ro.dalvik.vm.native.bridge"]:
        print(prop, shell("getprop", prop), flush=True)
    print(shell("dumpsys", "webviewupdate")[:500])
    print(adb("install", "-g", "app.apk").decode())
    shell("svc", "wifi", "disable")
    shell("svc", "data", "disable")
    shell("input", "keyevent", "82")
    print(shell("am", "start", "-W", "-n", package + "/org.openmusictools.chordflow." + ("CheckWebView" if package.endswith(".beta03") else "MainActivity")))
    x,y,right,bottom = wait_text("home", ["מילון אקורדים"])
    shell("input", "tap", str((x+right)//2), str((y+bottom)//2))
    wait_text("dictionary", ["שורש", "סוג האקורד", "בחירת אקורד", "דו רה מי"])
    assert shell("pidof", package)
finally:
    snapshot("last")
    (report / "logcat.txt").write_bytes(adb("logcat", "-d", "-t", "700", check=False))
