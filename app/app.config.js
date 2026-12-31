// The GitHub APK is unchanged; the Play lane uses scoped user-selected files.
module.exports = ({ config }) => {
  if (process.env.EXPO_PUBLIC_PLAY_STORE !== "1") return config;
  return {
    ...config,
    plugins: [...(config.plugins || []), ["expo-secure-store", { configureAndroidBackup: false }], "./plugins/withPlayBackup"],
    android: {
      ...config.android,
      package: "com.raghavvsobti.reelbrain",
      allowBackup: false,
      versionCode: Number(process.env.PLAY_VERSION_CODE || config.android.versionCode),
      blockedPermissions: [
        ...(config.android.blockedPermissions || []),
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
        "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.REQUEST_INSTALL_PACKAGES",
        "android.permission.SYSTEM_ALERT_WINDOW",
      ],
    },
  };
};
