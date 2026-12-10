/** Réduit une image choisie (photo de profil) en carré JPEG de `size` px, en data URL. Tout se fait sur l'appareil. */
export async function squareThumbnail(file: File, size = 256): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choisis une image.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error('Image illisible.');
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image illisible.');
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch (e) {
    throw e instanceof Error && e.message.startsWith('Image') ? e : new Error('Image illisible. Essaie une photo JPEG ou PNG.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
