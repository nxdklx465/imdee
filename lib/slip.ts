export function validate(file: File) {
  if (!file || file.size < 1 || file.size > 5 * 1024 * 1024)
    return "โปรดเลือกไฟล์ขนาดไม่เกิน 5 MB";
  if (!["image/jpeg", "image/png"].includes(file.type))
    return "รองรับเฉพาะ JPG หรือ PNG";
  return "";
}
