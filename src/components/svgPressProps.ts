import { Platform } from 'react-native';

export function svgPressProps(onPress?: () => void) {
  // react-native-svg adds native responders for onPress and overwrites onClick on web.
  return Platform.OS === 'web' ? { onClickCapture: onPress } : { onPress };
}
