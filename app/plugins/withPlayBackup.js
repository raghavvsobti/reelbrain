const { withAndroidManifest, withDangerousMod } = require("expo/config-plugins");
const fs = require("node:fs/promises");
const path = require("node:path");

// Android 12+ may transfer data between devices even with allowBackup=false.
// Exclude all local app content in both modes, including old AsyncStorage databases
// and SecureStore encrypted preferences. The legacy sideload flavor is unchanged.
const domains = ["root", "file", "database", "sharedpref", "external", "device_root", "device_file", "device_database", "device_sharedpref"];
const excludes = domains.map(domain => `    <exclude domain="${domain}" path="." />`).join("\n");
const legacy = `<?xml version="1.0" encoding="utf-8"?>\n<full-backup-content>\n${excludes}\n</full-backup-content>\n`;
const extraction = `<?xml version="1.0" encoding="utf-8"?>\n<data-extraction-rules>\n  <cloud-backup>\n${excludes}\n  </cloud-backup>\n  <device-transfer>\n${excludes}\n  </device-transfer>\n</data-extraction-rules>\n`;
module.exports = config => {
  config = withAndroidManifest(config, config => {
    const app = config.modResults.manifest.application[0].$;
    app["android:allowBackup"] = "false";
    app["android:fullBackupContent"] = "@xml/reelbrain_full_backup";
    app["android:dataExtractionRules"] = "@xml/reelbrain_data_extraction";
    return config;
  });
  return withDangerousMod(config, ["android", async config => {
    const dir = path.join(config.modRequest.platformProjectRoot, "app/src/main/res/xml");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, "reelbrain_full_backup.xml"), legacy);
    await fs.writeFile(path.join(dir, "reelbrain_data_extraction.xml"), extraction);
    return config;
  }]);
};
