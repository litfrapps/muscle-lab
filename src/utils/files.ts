import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import { getDocumentAsync } from 'expo-document-picker';

export async function pickText() {
  const result = await getDocumentAsync({
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled) return;
  const asset = result.assets[0];
  if (asset.file) {
    try {
      return await asset.file.text();
    } finally {
      URL.revokeObjectURL(asset.uri);
    }
  }
  return new File(asset.uri).text();
}
export async function saveText(
  content: string,
  format: 'csv' | 'json',
  prefix = 'muscle-lab'
) {
  const mimeType = format === 'json' ? 'application/json' : 'text/csv';
  const name =
    prefix + '-' + new Date().toISOString().slice(0, 10) + '.' + format;
  if (Platform.OS === 'web') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type: mimeType }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } else {
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    file.write(content);
    await shareAsync(file.uri, { mimeType });
  }
}
