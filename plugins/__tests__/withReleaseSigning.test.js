const { applySigning } = require('../withReleaseSigning');

const TEMPLATE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}`;

describe('withReleaseSigning', () => {
  it('adds an optional own-key config and uses it for debug and release', () => {
    const out = applySigning(TEMPLATE);
    expect(out).toContain("if (project.hasProperty('MYBUDGET_STORE_FILE')) {");
    expect(out).toContain('storeFile file(MYBUDGET_STORE_FILE)');
    expect(out.match(/signingConfigs\.mybudget : signingConfigs\.debug/g)).toHaveLength(2);
    expect(out).not.toMatch(/signingConfig signingConfigs\.debug\n/);
    expect(out).toContain("storeFile file('debug.keystore')"); // fallback kept
  });

  it('runs once only', () => {
    const once = applySigning(TEMPLATE);
    expect(applySigning(once)).toBe(once);
  });

  it('fails loudly if the template changes', () => {
    expect(() => applySigning('android {}')).toThrow('no signingConfigs block');
  });
});
