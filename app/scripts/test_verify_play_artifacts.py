import struct
import hashlib
import unittest

from verify_play_artifacts import manifest, apk_certificate, aab_certificate, verify_elf

A = "http://schemas.android.com/apk/res/android"
BASE = f'<manifest xmlns:android="{A}" package="com.raghavvsobti.reelbrain" android:versionCode="100001"><uses-sdk android:targetSdkVersion="36"/><application android:allowBackup="false" android:fullBackupContent="@xml/reelbrain_full_backup" android:dataExtractionRules="@xml/reelbrain_data_extraction"/>{{}}</manifest>'


def elf(align, offset=0, vaddr=0):
    data = bytearray(120)
    data[:6] = b"\x7fELF\x02\x01"
    struct.pack_into("<Q", data, 32, 64)
    struct.pack_into("<HH", data, 54, 56, 1)
    struct.pack_into("<IIQQQQQQ", data, 64, 1, 0, offset, vaddr, 0, 0, 0, align)
    return data


class VerificationTest(unittest.TestCase):
    def test_manifest_rejects_permission_and_version(self):
        self.assertEqual(manifest(BASE.format(""), 100001)[0], 36)
        with self.assertRaises(AssertionError):
            manifest(BASE.format("").replace("com.raghavvsobti.reelbrain", "com.recap.app"), 100001)
        with self.assertRaises(AssertionError):
            manifest(BASE.format('<uses-permission android:name="android.permission.READ_SMS"/>'), 100001)
        with self.assertRaises(AssertionError):
            manifest(BASE.format(""), 100002)
        with self.assertRaises(AssertionError):
            manifest(BASE.format("").replace('allowBackup="false"', 'allowBackup="true"'), 100001)
        with self.assertRaises(AssertionError):
            manifest(BASE.format("").replace('android:dataExtractionRules="@xml/reelbrain_data_extraction"', ""), 100001)

    def test_cert_digests(self):
        sha = "ab" * 32
        pem = "-----BEGIN CERTIFICATE-----\nYWJj\n-----END CERTIFICATE-----"
        self.assertEqual(apk_certificate("Signer (minSdkVersion=24, maxSdkVersion=32)\n" + pem), hashlib.sha256(b"abc").hexdigest())
        self.assertEqual(apk_certificate(pem + "\n" + pem), hashlib.sha256(b"abc").hexdigest())
        with self.assertRaises(AssertionError):
            apk_certificate(pem + "\n-----BEGIN CERTIFICATE-----\nZGVm\n-----END CERTIFICATE-----")
        self.assertEqual(aab_certificate("  SHA256: " + ":".join(["AB"] * 32)), sha)
        with self.assertRaises(AssertionError):
            apk_certificate("No cert")

    def test_native_alignment(self):
        verify_elf(elf(16384))
        with self.assertRaises(AssertionError):
            verify_elf(elf(4096))
        with self.assertRaises(AssertionError):
            verify_elf(elf(16384, 0, 4096))


if __name__ == "__main__":
    unittest.main()
