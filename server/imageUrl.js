// Turns a Google Drive "share" link (which opens Drive's viewer page, not the image)
// into a direct image link that works in an <img> tag. Other links pass through unchanged.
export function directImageUrl(url) {
  if (typeof url !== "string") return url;
  const trimmed = url.trim();
  if (!/^https?:\/\/(drive|docs)\.google\.com\//i.test(trimmed)) return trimmed;
  const id = trimmed.match(/\/d\/([a-zA-Z0-9_-]{10,})/)?.[1]
    || trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/)?.[1];
  return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w1600` : trimmed;
}
