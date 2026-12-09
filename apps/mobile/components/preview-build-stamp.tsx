import { StyleSheet, Text } from 'react-native';

/**
 * Development-only source identity.
 * The preview launcher injects the current Git commit SHA into Expo's public env.
 * A missing ID means Metro was not started through the supported Hifzroom launcher.
 */
export function PreviewBuildStamp() {
  if (!__DEV__) return null;

  const buildId = process.env.EXPO_PUBLIC_HIFZROOM_PREVIEW_ID ?? 'UNVERIFIED';

  return (
    <Text
      accessibilityLabel={`Hifzroom UI preview build ${buildId}`}
      testID="hifzroom-preview-build-stamp"
      style={styles.label}
    >
      UI PREVIEW · {buildId}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    color: '#D8EDE3',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
});
