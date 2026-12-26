/** Crops to a centered square and shrinks, so that a phone photo of several MB becomes a small data URL. */
export async function toPicture(file: File, size = 256): Promise<string> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error('This file is not a picture that can be read. Use a PNG, JPEG or WebP.');
  const side = Math.min(image.width, image.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
  image.close();
  return canvas.toDataURL('image/jpeg', 0.88);
}
