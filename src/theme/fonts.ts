import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed/700Bold';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { fonts } from '@/theme/tokens';

export const appFontAssets = {
  [fonts.displaySemiBold]: BarlowCondensed_600SemiBold,
  [fonts.displayBold]: BarlowCondensed_700Bold,
  [fonts.bodyMedium]: PlusJakartaSans_500Medium,
  [fonts.bodySemiBold]: PlusJakartaSans_600SemiBold,
  [fonts.bodyBold]: PlusJakartaSans_700Bold,
};
