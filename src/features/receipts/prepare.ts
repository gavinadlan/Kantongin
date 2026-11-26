import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { targetWidth } from './logic';

/** Kecilkan foto struk (lebar 1200 px, JPEG 0,7) sebelum diunggah. Jalan juga di web (canvas). */
export async function preparePhoto(uri: string, width: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  const w = targetWidth(width);
  if (w) context.resize({ width: w });
  const image = await context.renderAsync();
  const result = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  return result.uri;
}
