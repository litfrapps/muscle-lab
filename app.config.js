module.exports = ({ config }) => {
  const version = process.env.APK_VERSION;
  if (!version) return config;
  const versionCode = Number(process.env.APK_CODE);
  if (!Number.isSafeInteger(versionCode) || versionCode < 1 || versionCode > 2100000000) {
    throw Error('Invalid Android version code');
  }
  return {
    ...config,
    version,
    android: { ...config.android, versionCode },
    plugins: [...config.plugins, './scripts/sign-release.js'],
  };
};
