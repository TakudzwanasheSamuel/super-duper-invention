/**
 * Sign every Android build (debug and release) with your own key when it is
 * configured, so installs from GitHub releases can update each other and
 * Google sign-in sees a fingerprint that belongs to this app alone.
 *
 * The key never goes in the repo. Put these in %USERPROFILE%\.gradle\gradle.properties:
 *   MYBUDGET_STORE_FILE=D:/keys/mybudget.jks
 *   MYBUDGET_STORE_PASSWORD=...
 *   MYBUDGET_KEY_ALIAS=mybudget
 *   MYBUDGET_KEY_PASSWORD=...
 * Without them, builds fall back to the standard debug key.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// mybudget-signing';
const PICK = "project.hasProperty('MYBUDGET_STORE_FILE') ? signingConfigs.mybudget : signingConfigs.debug";

function applySigning(gradle) {
  if (gradle.includes(MARKER)) return gradle;
  const config = `signingConfigs {
        ${MARKER}
        if (project.hasProperty('MYBUDGET_STORE_FILE')) {
            mybudget {
                storeFile file(MYBUDGET_STORE_FILE)
                storePassword MYBUDGET_STORE_PASSWORD
                keyAlias MYBUDGET_KEY_ALIAS
                keyPassword MYBUDGET_KEY_PASSWORD
            }
        }`;
  if (!/signingConfigs\s*\{/.test(gradle)) throw new Error('withReleaseSigning: no signingConfigs block in app/build.gradle');
  return gradle
    .replace(/signingConfigs\s*\{/, config)
    .replace(/signingConfig\s+signingConfigs\.debug/g, `signingConfig ${PICK}`);
}

const withReleaseSigning = config =>
  withAppBuildGradle(config, cfg => {
    cfg.modResults.contents = applySigning(cfg.modResults.contents);
    return cfg;
  });

module.exports = withReleaseSigning;
module.exports.applySigning = applySigning;
