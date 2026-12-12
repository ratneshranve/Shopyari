import api from "./axios.js"

export const MAX_IMAGE_MB = 5
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"]

export const MAX_PDF_MB = 10

// PDF documents (e.g. the terms & conditions). Resolves to { url, provider }.
export async function uploadPdf(file) {
  const body = new FormData()
  body.append("file", file)
  const res = await api.post("/uploads/file", body)
  return res.data.data
}

// type: hotel | room | banner | profile | logo | favicon | misc. Resolves to { url, provider }; `url` is what to store.
export async function uploadImage(file, type = "misc", onProgress) {
  const body = new FormData()
  body.append("type", type) // fields must come before the file so the server can read them
  body.append("file", file)
  const res = await api.post("/uploads/image", body, {
    onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
  })
  return res.data.data
}

export const MAX_VIDEO_MB = 50
export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"]

// Short clips (e.g. Home page reels). Resolves to { url, provider }.
export async function uploadVideo(file) {
  const body = new FormData()
  body.append("file", file)
  const res = await api.post("/uploads/video", body)
  return res.data.data
}

// Phone photos are big (3-10 MB) and, on a phone, are read from the gallery while they upload; a slow network or a photo
// that lives in the cloud can drop that upload ("Cannot reach the server"). So the photo is first shrunk in memory
// (longest side 2400 px, JPEG) which makes it small, fast and fully read before it is sent. Anything that cannot be
// shrunk (GIF, an odd format, an old browser) is sent as it is.
export const MAX_SIDE = 2400
export async function shrinkImage(file) {
  try {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || typeof createImageBitmap !== "function") return file
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close?.()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88))
    if (!blob || blob.size >= file.size) return file // already small: keep the original
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" })
  } catch {
    return file
  }
}

// Upload that tries once more when the connection dropped (no reply at all from the server)
export async function uploadImageWithRetry(file, type = "misc", onProgress) {
  try {
    return await uploadImage(file, type, onProgress)
  } catch (err) {
    if (err?.response) throw err // the server answered: retrying will not help
    await new Promise((r) => setTimeout(r, 800))
    return uploadImage(file, type, onProgress)
  }
}
