import { fillText, getT } from "../../utils/i18n";

const MAX_TRANSACTION_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_TRANSACTION_IMAGE_COUNT = 5;

const ALLOWED_TRANSACTION_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const ALLOWED_TRANSACTION_IMAGE_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
];

const validateTransactionImageFile = (file: File): string | null => {
  const fileType = file.type.toLowerCase();
  const fileName = file.name.toLowerCase();

  const isValidExtension = ALLOWED_TRANSACTION_IMAGE_EXTENSIONS.some((ext) =>
    fileName.endsWith(ext),
  );

  const isValidMimeType =
    !fileType || ALLOWED_TRANSACTION_IMAGE_TYPES.includes(fileType);

  if (!isValidExtension || !isValidMimeType) {
    return fillText(getT().transaction.theFormatOfIsNotSupported, file.name);
  }

  if (file.size > MAX_TRANSACTION_IMAGE_SIZE) {
    return fillText(getT().transaction.thePhotoIsLargerThan5, file.name);
  }

  return null;
};

export const validateTransactionImageFiles = (
  files: File[],
  existingImageCount = 0,
): string | null => {
  if (files.length + existingImageCount > MAX_TRANSACTION_IMAGE_COUNT) {
    return fillText(getT().transaction.aTransactionCanHaveAtMost, MAX_TRANSACTION_IMAGE_COUNT);
  }

  for (const file of files) {
    const error = validateTransactionImageFile(file);
    if (error) return error;
  }

  return null;
};

