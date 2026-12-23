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
    xml=""
    for _ in range(18):
        if b"dumped" not in adb("shell","uiautomator","dump","/sdcard/chord.xml",check=False).lower():
            time.sleep(1)
            continue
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
    print(shell("am", "start", "-W", "-n", package + "/org.openmusictools.chordflow." + ("CheckWebView" if package.endswith((".beta03",".native03")) else "MainActivity")))
    if os.getenv("EXPECT_LEGACY")=="true":
        wait_text("legacy",["יש לעדכן או להפעיל"])
        print("WebView update prompt shown before startup")
    elif package.endswith(".native03"):
        import wave, math, struct
        with wave.open("CFtest.wav", "wb") as wav:
            wav.setparams((1,2,22050,0,"NONE","NONE"))
            for second in range(8):
                notes = [261.63,329.63,392] if second<4 else [220,261.63,329.63]
                def sample(i):
                    t=second+i/22050
                    return int(2700*math.exp(-3*(t%1))*sum(math.sin(2*math.pi*f*t*h)/h for f in notes for h in range(1,6)))
                wav.writeframes(struct.pack("<22050h",*(sample(i) for i in range(22050))))
        adb("push","CFtest.wav","/sdcard/Download/CFtest.wav")
        shell("am","broadcast","-a","android.intent.action.MEDIA_SCANNER_SCAN_FILE","-d","file:///sdcard/Download/CFtest.wav")
        def tap(bounds):
            x,y,right,bottom=bounds
            shell("input","tap",str((x+right)//2),str((y+bottom)//2))
        wait_text("native-home",["בחירת קובץ שמע"])
        # Deliver the same launch intent used by a failed queue notification.
        shell("am","start","-W","-a","org.openmusictools.chordflow.NOTIFICATION",
              "--es","target","failed","-n",package+"/org.openmusictools.chordflow.CheckWebView")
        wait_text("failure-link",["כשלים בתור"])
        for name,label in [("back-queue","הפעל ניתוח כעת"),("back-menu","ניתוחים שמורים"),("back-home","בחירת קובץ שמע")]:
            shell("input","keyevent","4")
            wait_text(name,[label])
        listing=shell("content","query","--uri","content://media/external/audio/media","--projection","_id:_display_name")
        match=re.search(r"_id=(\d+), _display_name=CFtest.wav",listing)
        assert match,listing
        uri="content://media/external/audio/media/"+match[1]
        print(shell("am","start","-W","-a","android.intent.action.VIEW","--grant-read-uri-permission","-d",uri,"-t","audio/wav","-n",package+"/org.openmusictools.chordflow.CheckWebView"))
        def events():
            return adb("logcat","-d","-s","FlowNight:I").decode()
        def finish_off(count):
            for _ in range(60):
                if "item 0" in events():break
                time.sleep(.25)
            else:raise AssertionError("Native service did not start: "+events())
            shell("input","keyevent","223")
            time.sleep(2)
            for _ in range(360):
                if all("item "+str(i)+" הושלם" in events() for i in range(count)):break
                if "נכשל" in events():break
                time.sleep(1)
            power=shell("dumpsys","power")
            print("Screen off analysis",events(),flush=True)
            assert "mWakefulness=Asleep" in power or "mWakefulness=Dozing" in power
            assert all("item "+str(i)+" הושלם" in events() for i in range(count))
        finish_off(1)
        shell("input","keyevent","224")
        shell("wm","dismiss-keyguard")
        wait_text("native-result",["BPM","ניתוח הקצב נכשל","ניתוח האקורדים נכשל"])
        xml=(report/"native-result.xml").read_text()
        if "נכשל" in xml:
            tap(wait_text("error",["פרטי התקלה"]))
            snapshot("diagnostics")
            raise AssertionError("Native analysis failed")
        assert "BPM" in xml
        # No WebView action between the first and second queued file.
        adb("install","-g","helper/sender.apk")
        shell("dumpsys","battery","unplug")
        uris=[]
        for k in (1,2):
            name="queue%d.wav"%k
            sample=bytearray(Path("CFtest.wav").read_bytes())
            sample[-20]=k
            Path(name).write_bytes(sample)
            adb("push",name,"/sdcard/Download/"+name)
            shell("am","broadcast","-a","android.intent.action.MEDIA_SCANNER_SCAN_FILE","-d","file:///sdcard/Download/"+name)
            for _ in range(20):
                files=shell("content","query","--uri","content://media/external/audio/media","--projection","_id:_display_name")
                found=re.search(r"_id=(\d+), _display_name="+re.escape(name),files)
                if found:break
                time.sleep(.5)
            assert found,files
            uris.append("content://media/external/audio/media/"+found[1])
        shell("am","start","-W","-n","org.openmusictools.flowtest/.Send","--es","first",uris[0],"--es","second",uris[1])
        adb("logcat","-c")
        tap(wait_text("queue-charge",["הפעלה אוטומטית בחיבור למטען"]))
        time.sleep(2)
        assert "item 0" not in events(),events()
        try:
            shell("dumpsys","battery","set","ac","1")
            shell("dumpsys","battery","set","status","2")
            finish_off(2)
        finally:
            shell("dumpsys","battery","reset")
        shell("input","keyevent","224")
        shell("wm","dismiss-keyguard")
        wait_text("queue-result",["נותרו 0 שירים"])
        tap(wait_text("queue-close",["סגירת תפריט"]))
        print("Both queue entries completed in the dark",flush=True)
        shell("input","swipe","520","1750","520","470","250")
        tap(wait_text("playback",["נגינה"]))
        time.sleep(1)
        def media():
            state=shell("dumpsys","media_session")
            print([line for line in state.splitlines() if "state=" in line or package in line][:8],flush=True)
            return state
        assert package in media()
        assert "id=42 " in shell("dumpsys","notification")
        shell("input","keyevent","223")
        shell("cmd","media_session","dispatch","pause")
        time.sleep(1.2)
        assert re.search(r"state=(PAUSED|2)",media())
        shell("cmd","media_session","dispatch","play")
        time.sleep(1.2)
        assert re.search(r"state=(PLAYING|3)",media())
        shell("input","keyevent","224")
        shell("wm","dismiss-keyguard")
        shell("am","start","-W","-a","android.intent.action.SEND","--grant-read-uri-permission","--eu","android.intent.extra.STREAM",uri,"-t","audio/wav","-n",package+"/org.openmusictools.chordflow.CheckWebView")
        wait_text("shared",["BPM"])
    else:
        x,y,right,bottom = wait_text("home", ["מילון אקורדים"])
        shell("input", "tap", str((x+right)//2), str((y+bottom)//2))
        wait_text("dictionary", ["שורש", "סוג האקורד", "בחירת אקורד", "דו רה מי"])
    assert shell("pidof", package)
finally:
    snapshot("last")
    (report / "logcat.txt").write_bytes(adb("logcat", "-d", "-t", "700", check=False))
