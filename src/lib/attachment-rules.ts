/** Limits for the one photo or document an event may carry. Shared by the browser form and the server. */
export const MAX_FILE_MB = 4;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const ACCEPT_ATTRIBUTE = ".jpg,.jpeg,.png,.webp,.pdf," + ACCEPTED_TYPES.join(",");
export const FILE_HELP = `A photo (JPG, PNG or WebP) or a PDF, up to ${MAX_FILE_MB} MB.`;
export const isImage = (mime: string) => mime.startsWith("image/");
