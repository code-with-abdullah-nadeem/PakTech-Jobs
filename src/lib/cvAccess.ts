/** True if the Cloudinary public id is one this user was issued by /api/upload/cv-signature. */
export function isOwnCvId(publicId: string, userId: string): boolean {
  const name = publicId.startsWith(`cvs/${userId}/`) ? publicId.slice(`cvs/${userId}/`.length) : publicId;
  return name.startsWith(`${userId}_`) && /^[A-Za-z0-9_-]+(\.[A-Za-z0-9]+)?$/.test(name);
}
