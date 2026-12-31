"""Verify exact generated resources before compiling the APK and AAB."""
import pathlib
import sys
import xml.etree.ElementTree as ET
root = pathlib.Path(sys.argv[1])
a = "{http://schemas.android.com/apk/res/android}"
app = ET.parse(root / "AndroidManifest.xml").getroot().find("application")
assert app.get(a+"allowBackup") == "false"
assert app.get(a+"fullBackupContent") == "@xml/reelbrain_full_backup"
assert app.get(a+"dataExtractionRules") == "@xml/reelbrain_data_extraction"
domains = {"root", "file", "database", "sharedpref", "external", "device_root", "device_file", "device_database", "device_sharedpref"}
def excluded(parent):
    assert parent is not None
    assert {x.get("domain") for x in parent.findall("exclude") if x.get("path") == "."} == domains
    assert not parent.findall("include")
legacy = ET.parse(root / "res/xml/reelbrain_full_backup.xml").getroot()
assert legacy.tag == "full-backup-content"
excluded(legacy)
new = ET.parse(root / "res/xml/reelbrain_data_extraction.xml").getroot()
assert new.tag == "data-extraction-rules"
excluded(new.find("cloud-backup"))
excluded(new.find("device-transfer"))
print("Play cloud and device transfer exclusions validated.")
