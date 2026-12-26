const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');

const KOTLIN_FILES = [
  { src: 'AegisSecurityGuard.kt', destSubdir: 'guard' },
  { src: 'AegisAccessibilityService.kt', destSubdir: 'services' },
  { src: 'AegisNotificationListener.kt', destSubdir: 'services' },
  { src: 'AegisCallScreeningService.kt', destSubdir: 'services' },
];

function ensureService(application, name, permission, action, exported = 'false') {
  application.service = application.service || [];
  const exists = application.service.some((s) => s.$ && s.$['android:name'] === name);
  if (!exists) {
    application.service.push({
      $: {
        'android:name': name,
        'android:exported': exported,
        'android:permission': permission,
      },
      'intent-filter': [
        {
          action: [{ $: { 'android:name': action } }],
        },
      ],
    });
  }
}

module.exports = function withAegisAndroidServices(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const requiredPerms = [
      'android.permission.RECORD_AUDIO',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.USE_BIOMETRIC',
    ];
    for (const perm of requiredPerms) {
      const hasPerm = manifest['uses-permission'].some((p) => p.$ && p.$['android:name'] === perm);
      if (!hasPerm) {
        manifest['uses-permission'].push({ $: { 'android:name': perm } });
      }
    }

    const app = manifest.application?.[0];
    if (app) {
      ensureService(
        app,
        'com.aegis.os.services.AegisAccessibilityService',
        'android.permission.BIND_ACCESSIBILITY_SERVICE',
        'android.accessibilityservice.AccessibilityService',
        'false'
      );
      ensureService(
        app,
        'com.aegis.os.services.AegisNotificationListener',
        'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
        'android.service.notification.NotificationListenerService',
        'false'
      );
      ensureService(
        app,
        'com.aegis.os.services.AegisCallScreeningService',
        'android.permission.BIND_SCREENING_SERVICE',
        'android.telecom.CallScreeningService',
        'true'
      );
    }
    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const srcRoot = path.resolve(modConfig.modRequest.projectRoot, '..', 'android-native-bridge');
      const javaRoot = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'aegis',
        'os'
      );
      for (const file of KOTLIN_FILES) {
        const from = path.join(srcRoot, file.src);
        if (fs.existsSync(from)) {
          const toDir = path.join(javaRoot, file.destSubdir);
          fs.mkdirSync(toDir, { recursive: true });
          fs.copyFileSync(from, path.join(toDir, file.src));
        }
      }
      return modConfig;
    },
  ]);

  return config;
};
