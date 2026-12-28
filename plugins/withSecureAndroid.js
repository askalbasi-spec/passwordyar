/**
 * تنظیمات بومی امنیتی:
 *  - allowBackup=false تا گاوصندوق از طریق پشتیبان‌گیری گوگل یا ADB بیرون نرود
 *  - supportsRtl=false (چینش راست‌به‌چپ در خود برنامه دستی است)
 */
const { withAndroidManifest } = require("@expo/config-plugins");

module.exports = function withSecureAndroid(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) {
      app.$["android:allowBackup"] = "false";
      app.$["android:supportsRtl"] = "false";
      app.$["android:fullBackupContent"] = "false";
    }
    return cfg;
  });
};
