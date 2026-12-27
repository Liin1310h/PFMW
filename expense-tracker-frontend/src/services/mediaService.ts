import { getT } from "../utils/i18n";
import API from "./api";

export const uploadImages = async (
  files: File[],
  onProgress?: (percent: number) => void,
): Promise<string[]> => {
  const { data: signatureData } = await API.get("/media/signature");
  const { timestamp, signature, apiKey, cloudName } = signatureData;

  let uploaded = 0;

  const uploadPromises = files.map(async (file) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("api_key", apiKey);
    formData.append("timestamp", timestamp);
    formData.append("signature", signature);
    formData.append("folder", "expense-tracker");

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      {
        method: "POST",
        body: formData,
      },
    );

    if (!res.ok) {
      throw new Error(getT().common.couldNotUploadThePhotoPlease);
    }

    const data = await res.json();

    uploaded++;
    const percent = Math.round((uploaded / files.length) * 100);
    onProgress?.(percent);

    return data.secure_url;
  });

  return Promise.all(uploadPromises);
};
