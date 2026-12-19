const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = (config) => withAppBuildGradle(config, (project) => {
  project.modResults.contents += `
android {
    signingConfigs {
        production {
            storeFile file(System.getenv("APK_KEYSTORE"))
            storePassword System.getenv("APK_STORE_PASSWORD")
            keyAlias System.getenv("APK_KEY_ALIAS")
            keyPassword System.getenv("APK_KEY_PASSWORD")
        }
    }
    buildTypes.release.signingConfig = signingConfigs.production
}
`;
  return project;
});
