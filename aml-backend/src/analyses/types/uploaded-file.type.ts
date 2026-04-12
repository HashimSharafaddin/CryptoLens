/** Minimal shape of a file from multer memory storage (no @types/multer required). */
export type UploadedMemoryFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};
