"""Check real Play AAB/APK manifests, signer identity and 64-bit ELF segment alignment."""
import argparse
import hashlib
import ssl
import pathlib
import re
import struct
import xml.etree.ElementTree as ET
import zipfile

ANDROID = "{http://schemas.android.com/apk/res/android}"
PACKAGE = "com.raghavvsobti.reelbrain"
FORBIDDEN = {
    "REQUEST_INSTALL_PACKAGES", "UPDATE_PACKAGES_WITHOUT_USER_ACTION", "READ_SMS",
    "READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO", "READ_MEDIA_VISUAL_USER_SELECTED",
    "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE", "SYSTEM_ALERT_WINDOW",
}
REQUIRED_PAGE_SIZE = 16384


def manifest(xml, version):
    root = ET.fromstring(xml)
    assert root.attrib["package"] == PACKAGE, "Unexpected app package"
    assert int(root.attrib[ANDROID + "versionCode"]) == version, "Wrong build version"
    target_sdk = int(root.find("uses-sdk").get(ANDROID + "targetSdkVersion"))
    assert target_sdk >= 36, f"Target SDK {target_sdk} is too old"
    perms = {e.get(ANDROID + "name", "").split(".")[-1]
             for e in root if e.tag.startswith("uses-permission")}
    assert not perms & FORBIDDEN, f"Unexpected restricted permissions: {perms & FORBIDDEN}"
    app = root.find("application")
    assert app is not None and app.get(ANDROID + "allowBackup") == "false", "Play backup must be explicitly disabled"
    for attr in ("fullBackupContent", "dataExtractionRules"):
        assert app.get(ANDROID + attr, "").startswith("@"), f"Missing Play {attr} resource"
    return target_sdk, perms


def apk_certificate(output):
    # apksigner has used both "#1" and SDK-range labels for certificate output.
    # Obtain verified certificate bytes directly rather than matching its human-readable label.
    certs = re.findall(r"-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----", output)
    digests = {hashlib.sha256(ssl.PEM_cert_to_DER_cert(cert)).hexdigest() for cert in certs}
    # Some Android SDK ranges may repeat the same certificate. Different certificates fail closed.
    assert len(digests) == 1, f"Expected exactly one APK signer certificate; found {len(digests)} distinct fingerprints"
    return next(iter(digests))

def aab_certificate(output):
    hashes = re.findall(r"^\s*SHA256:\s*([a-fA-F0-9:]{64,95})\s*$", output, re.M)
    assert len(hashes) == 1, "Expected exactly one AAB signer certificate"
    result = hashes[0].replace(":", "").lower()
    assert len(result) == 64, "Malformed AAB certificate digest"
    return result


def verify_elf(data):
    # Android's 16 KiB requirement affects 64-bit native ELF libraries.
    assert data[:4] == b"\x7fELF" and data[4:6] == b"\x02\x01", "Expected little-endian ELF64"
    phoff = struct.unpack_from("<Q", data, 32)[0]
    phentsize, phnum = struct.unpack_from("<HH", data, 54)
    assert phentsize >= 56, "Invalid ELF program header"
    load = 0
    for i in range(phnum):
        typ, _, offset, vaddr, _, _, _, align = struct.unpack_from("<IIQQQQQQ", data, phoff + i * phentsize)
        if typ == 1:  # PT_LOAD
            load += 1
            assert align >= REQUIRED_PAGE_SIZE and align & (align-1) == 0, f"ELF LOAD alignment {align} < 16 KiB or invalid"
            assert offset % REQUIRED_PAGE_SIZE == vaddr % REQUIRED_PAGE_SIZE, "ELF LOAD offset/address incongruent"
    assert load, "ELF contains no LOAD segments"


def inspect_native(path):
    count = 0
    with zipfile.ZipFile(path) as archive:
        for name in archive.namelist():
            if re.search(r"(?:^|/)lib/(?:arm64-v8a|x86_64)/[^/]+\.so$", name):
                try:
                    verify_elf(archive.read(name))
                except (AssertionError, struct.error) as exc:
                    raise AssertionError(f"{path}:{name}: {exc}") from exc
                count += 1
    assert count > 0, f"No 64-bit native libraries in {path}"
    print(f"{path}: verified {count} ELF64 libraries")


def main():
    p = argparse.ArgumentParser()
    for flag in ["aab", "apk", "aab-manifest", "apk-manifest", "aab-cert", "apk-cert", "expected-cert"]:
        p.add_argument("--" + flag, type=pathlib.Path, required=True)
    p.add_argument("--version", type=int, required=True)
    args = p.parse_args()
    assert manifest(args.aab_manifest.read_text(), args.version) == manifest(args.apk_manifest.read_text(), args.version), "AAB and APK target SDK or permissions differ"
    aab = aab_certificate(args.aab_cert.read_text())
    apk = apk_certificate(args.apk_cert.read_text())
    assert aab == apk, "AAB and APK signing certificates differ"
    if args.expected_cert.exists():
        expected = args.expected_cert.read_text().strip().lower()
        assert expected == aab, "Artifacts were not signed by the configured upload key"
    inspect_native(args.aab)
    inspect_native(args.apk)
    print("AAB/APK package, version, manifests, signer and native ELF alignment verified.")


if __name__ == "__main__":
    main()
