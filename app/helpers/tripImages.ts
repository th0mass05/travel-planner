import { getDownloadURL, getStorage, ref, uploadString } from "firebase/storage";

const WIDTH = 1920; // Headers stretch across the screen, so width matters most, even for portrait photos
const MAX_INLINE = 450_000; // A trip's record can hold 1 MB, which may include two photos

function draw(source: string, maxWidth: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, maxWidth / image.naturalWidth, (maxWidth * 2) / image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      const context = canvas.getContext("2d");
      if (!context || !canvas.width || !canvas.height) return reject(new Error("Could not read that image"));
      context.fillStyle = "#fff"; // JPEGs have no see-through areas
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    image.onerror = () => reject(new Error("Could not read that image"));
    image.src = source;
  });
}

export async function prepareTripImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try { return await draw(url, WIDTH, 0.82); } finally { URL.revokeObjectURL(url); }
}

// Uploads a newly chosen photo and returns its link. Links are returned as they are.
export async function storeTripImage(tripId: number, image: string): Promise<string> {
  if (!image.startsWith("data:")) return image;
  try {
    const target = ref(getStorage(), `trips/${tripId}/thumbnails/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_header.jpg`);
    await uploadString(target, image, "data_url");
    return await getDownloadURL(target);
  } catch (issue) {
    console.warn("Could not upload the trip photo, so a smaller copy is saved with the trip", issue);
    for (const width of [1600, 1280, 960, 640]) {
      const smaller = await draw(image, width, 0.7);
      if (smaller.length < MAX_INLINE) return smaller;
    }
    throw new Error("Could not save that photo. Please try a different one.");
  }
}
