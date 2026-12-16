import { isSafeExternalUrl } from '@/utils/safeUrl'

/** `null` means valid; otherwise Arabic error message. */
export type FieldError = string | null

const USERNAME_RE = /^[\w.-]+$/

export function validateUsername(value: string): FieldError {
  const v = value.trim()
  if (!v) return 'اسم المستخدم مطلوب.'
  if (v.length < 3) return 'اسم المستخدم ٣ أحرف على الأقل.'
  if (v.length > 64) return 'اسم المستخدم لا يتجاوز ٦٤ حرفاً.'
  if (!USERNAME_RE.test(v)) {
    return 'استخدم أحرفاً إنجليزية وأرقاماً ونقطة أو شرطة أو شرطة سفلية فقط.'
  }
  return null
}

export function validateEmail(value: string): FieldError {
  const v = value.trim()
  if (!v) return 'البريد الإلكتروني مطلوب.'
  if (v.length > 255) return 'البريد الإلكتروني طويل جداً.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
    return 'أدخل بريداً إلكترونياً صالحاً.'
  }
  return null
}

export function validateFullName(value: string): FieldError {
  const v = value.trim()
  if (!v) return 'الاسم الكامل مطلوب.'
  if (v.length < 2) return 'الاسم الكامل حرفان على الأقل.'
  if (v.length > 200) return 'الاسم الكامل طويل جداً.'
  return null
}

export function validatePassword(value: string): FieldError {
  if (!value) return 'كلمة المرور مطلوبة.'
  if (value.length < 8) return 'كلمة المرور ٨ أحرف على الأقل.'
  if (value.length > 128) return 'كلمة المرور طويلة جداً.'
  return null
}

export function validateMosqueName(value: string): FieldError {
  const v = value.trim()
  if (!v) return 'اسم المسجد مطلوب.'
  if (v.length < 2) return 'اسم المسجد حرفان على الأقل.'
  if (v.length > 500) return 'اسم المسجد طويل جداً.'
  return null
}

export function validateGovernorateRequired(value: string): FieldError {
  if (!value.trim()) return 'اختر المحافظة.'
  if (value.trim().length > 200) return 'قيمة المحافظة غير صالحة.'
  return null
}

export function validateLatitude(value: string): FieldError {
  const v = value.trim()
  if (!v) return 'خط العرض مطلوب.'
  const n = Number(v)
  if (!Number.isFinite(n)) return 'أدخل خط عرض رقماً صالحاً.'
  if (n < -90 || n > 90) return 'خط العرض يجب أن يكون بين -٩٠ و ٩٠.'
  return null
}

export function validateLongitude(value: string): FieldError {
  const v = value.trim()
  if (!v) return 'خط الطول مطلوب.'
  const n = Number(v)
  if (!Number.isFinite(n)) return 'أدخل خط طول رقماً صالحاً.'
  if (n < -180 || n > 180) return 'خط الطول يجب أن يكون بين -١٨٠ و ١٨٠.'
  return null
}

const VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v|avi|mkv)$/i

const VIDEO_MIME = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'video/x-msvideo',
  'video/x-matroska',
  'application/octet-stream',
])

export function validateVideoFile(file: File | null): FieldError {
  if (!file) return null
  const name = file.name.toLowerCase()
  if (!VIDEO_EXTENSIONS.test(name)) {
    return 'صيغة الملف غير مدعومة. يُسمح: mp4, webm, mov, m4v, avi, mkv.'
  }
  const mime = file.type?.toLowerCase()
  if (mime && !VIDEO_MIME.has(mime)) {
    return 'نوع الملف غير مدعوم كفيديو.'
  }
  return null
}

/** Valid http(s) URL; empty string is valid (optional). */
export function validateOptionalVideoUrl(value: string): FieldError {
  const v = value.trim()
  if (!v) return null
  return validateVideoUrlRequired(v)
}

export function validateVideoUrlRequired(value: string): FieldError {
  const v = value.trim()
  if (!v) return 'أدخل رابط فيديو أو ارفع ملفاً.'
  try {
    const url = new URL(v)
    if (!isSafeExternalUrl(v)) {
      return 'الرابط يجب أن يبدأ بـ http أو https.'
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return 'الرابط يجب أن يبدأ بـ http أو https.'
    }
  } catch {
    return 'أدخل رابطاً صالحاً للفيديو.'
  }
  return null
}

/** Link / upload dialog: need file or valid URL. */
export function validateVideoSource(
  file: File | null,
  url: string,
): FieldError {
  const fileErr = validateVideoFile(file)
  if (fileErr) return fileErr
  if (file) return null
  return validateVideoUrlRequired(url)
}

/** Create mosque optional video: if URL without file, validate URL; file errors if present. */
export function validateCreateOptionalVideo(
  file: File | null,
  url: string,
): FieldError {
  const fileErr = validateVideoFile(file)
  if (fileErr) return fileErr
  if (file) return null
  return validateOptionalVideoUrl(url)
}