import autoTable from 'jspdf-autotable'
import { jsPDF } from 'jspdf'
import reshaper from 'arabic-persian-reshaper'
import bidiFactory from 'bidi-js'
import { APP_CONFIG } from '@/config/app'
import { isSpecified } from '@/utils/isSpecified'
import { toSafeHref } from '@/utils/safeUrl'
import type { VideoRecord, VideoStats } from '@/features/videos/types'

export interface ExportReportPdfOptions {
  filename: string
  videos: VideoRecord[]
  stats: VideoStats
  generatedAt: string
  filterSummary: string
  videoHrefs?: Record<string, string>
}

const bidi = bidiFactory()

/** Amiri static TTF — reliable Arabic joins in jsPDF (avoid variable Cairo). */
const PDF_FONT = 'Amiri'

const BRAND = {
  primary: [20, 83, 61] as [number, number, number],
  primaryDark: [15, 58, 50] as [number, number, number],
  accent: [11, 115, 93] as [number, number, number],
  gold: [161, 136, 65] as [number, number, number],
  soft: [232, 245, 239] as [number, number, number],
  zebra: [247, 249, 248] as [number, number, number],
  ink: [30, 40, 36] as [number, number, number],
  mute: [110, 122, 117] as [number, number, number],
  line: [215, 224, 219] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
}

/** jsPDF `text` with right alignment — reshape only (no bidi flip). */
function arParagraph(value: string | number | null | undefined): string {
  const text = String(value ?? '').trim()
  if (!text) return '—'
  return reshaper.ArabicShaper.convertArabic(text)
}

/** Autotable cells — reshape + visual reorder for RTL glyph stream. */
function arCell(value: string | number | null | undefined): string {
  const text = String(value ?? '').trim()
  if (!text) return '—'
  const reshaped = reshaper.ArabicShaper.convertArabic(text)
  return bidi.getReorderedString(reshaped, bidi.getEmbeddingLevels(reshaped))
}

function rtlText(
  doc: jsPDF,
  value: string | number | null | undefined,
  xRight: number,
  y: number,
  opts?: { size?: number; bold?: boolean; color?: [number, number, number] },
): void {
  if (opts?.size) doc.setFontSize(opts.size)
  doc.setFont(PDF_FONT, opts?.bold ? 'bold' : 'normal')
  if (opts?.color) doc.setTextColor(...opts.color)
  const lines = doc.splitTextToSize(arParagraph(value), 240) as string[]
  doc.text(lines, xRight, y, { align: 'right' })
}

async function loadFontBase64(path: string): Promise<string> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`تعذر تحميل الخط (${path})`)
  const buffer = await res.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

async function registerArabicFonts(doc: jsPDF): Promise<void> {
  const [regular, bold] = await Promise.all([
    loadFontBase64('/fonts/Amiri-Regular.ttf'),
    loadFontBase64('/fonts/Amiri-Bold.ttf'),
  ])
  doc.addFileToVFS('Amiri-Regular.ttf', regular)
  doc.addFileToVFS('Amiri-Bold.ttf', bold)
  doc.addFont('Amiri-Regular.ttf', PDF_FONT, 'normal')
  doc.addFont('Amiri-Bold.ttf', PDF_FONT, 'bold')
  doc.setFont(PDF_FONT, 'normal')
}

async function tryDrawLogo(
  doc: jsPDF,
  pageWidth: number,
  bandH: number,
): Promise<void> {
  try {
    const res = await fetch(APP_CONFIG.logoUrl)
    if (!res.ok) return
    const buffer = await res.arrayBuffer()
    const bytes = new Uint8Array(buffer)
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    }
    const dataUrl = `data:image/jpeg;base64,${btoa(binary)}`
    const size = 20
    const pad = 14
    doc.setFillColor(...BRAND.white)
    doc.roundedRect(
      pageWidth - pad - size - 3,
      (bandH - size) / 2 - 2,
      size + 6,
      size + 6,
      2,
      2,
      'F',
    )
    doc.addImage(
      dataUrl,
      'JPEG',
      pageWidth - pad - size,
      (bandH - size) / 2,
      size,
      size,
    )
  } catch {
    // optional
  }
}

async function drawHeaderBand(
  doc: jsPDF,
  pageWidth: number,
  marginX: number,
): Promise<number> {
  const bandH = 34
  doc.setFillColor(...BRAND.primary)
  doc.rect(0, 0, pageWidth, bandH, 'F')
  doc.setFillColor(...BRAND.gold)
  doc.rect(0, bandH, pageWidth, 1.5, 'F')

  await tryDrawLogo(doc, pageWidth, bandH)

  const textRight = pageWidth - marginX - 26
  rtlText(doc, APP_CONFIG.orgName, textRight, 14, {
    size: 17,
    bold: true,
    color: BRAND.white,
  })
  rtlText(doc, APP_CONFIG.title, textRight, 24, {
    size: 11,
    color: BRAND.white,
  })

  return bandH + 10
}

function drawKpiStrip(
  doc: jsPDF,
  pageWidth: number,
  marginX: number,
  y: number,
  stats: VideoStats,
): number {
  const items: Array<[string, number]> = [
    ['المحافظات', stats.uniqueGovernorates],
    ['المساجد', stats.uniqueMosques],
    ['الفيديوهات', stats.totalVideos],
  ]
  const boxW = 46
  const boxH = 20
  const gap = 5
  let xRight = pageWidth - marginX

  for (const [label, value] of items) {
    xRight -= boxW
    doc.setFillColor(...BRAND.soft)
    doc.setDrawColor(...BRAND.primary)
    doc.setLineWidth(0.35)
    doc.roundedRect(xRight, y, boxW - gap, boxH, 2.5, 2.5, 'FD')

    const cx = xRight + (boxW - gap) / 2
    doc.setFont(PDF_FONT, 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...BRAND.primary)
    doc.text(arParagraph(label), cx, y + 7, { align: 'center' })
    doc.setFont(PDF_FONT, 'bold')
    doc.setFontSize(14)
    doc.setTextColor(...BRAND.primaryDark)
    doc.text(String(value), cx, y + 16, { align: 'center' })

    xRight -= 2
  }

  return y + boxH + 10
}

/** Table columns left → right mirror RTL reading (م on the right). */
const COL = {
  VIDEO: 0,
  MAP: 1,
  ADDRESS: 2,
  GOV: 3,
  NAME: 4,
  INDEX: 5,
} as const

const CELL_PAD = { top: 4, right: 6, bottom: 4, left: 4 }

/**
 * Arabic RTL report PDF with clickable فتح الفيديو / فتح الخريطة in each row.
 */
export async function downloadReportPdf({
  filename,
  videos,
  stats,
  generatedAt,
  filterSummary,
  videoHrefs = {},
}: ExportReportPdfOptions): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  })

  await registerArabicFonts(doc)

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const marginX = 14
  const textRight = pageWidth - marginX

  let y = await drawHeaderBand(doc, pageWidth, marginX)

  rtlText(doc, 'تقرير التصوير الجوي للمساجد', textRight, y, {
    size: 14,
    bold: true,
    color: BRAND.primaryDark,
  })
  y += 8

  rtlText(
    doc,
    'تقرير رسمي — فيديوهات التصوير الجوي للمساجد وملحقاتها',
    textRight,
    y,
    { size: 10, color: BRAND.mute },
  )
  y += 7

  doc.setDrawColor(...BRAND.line)
  doc.setLineWidth(0.25)
  doc.line(marginX, y, pageWidth - marginX, y)
  y += 7

  doc.setFont(PDF_FONT, 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...BRAND.ink)
  const meta = [
    `${arParagraph('تاريخ الإصدار')}: ${arParagraph(generatedAt)}`,
    `${arParagraph('نطاق الاستعلام')}: ${arParagraph(filterSummary)}`,
    `${arParagraph('إجمالي النتائج')}: ${videos.length}`,
  ]
  for (const line of meta) {
    doc.text(line, textRight, y, { align: 'right' })
    y += 5.5
  }
  y += 4

  y = drawKpiStrip(doc, pageWidth, marginX, y, stats)

  rtlText(doc, 'سجل النتائج التفصيلي', textRight, y, {
    size: 11,
    bold: true,
    color: BRAND.primary,
  })
  y += 4

  const rowLinks = videos.map((video) => {
    const mapUrl = isSpecified(video.mapUrl) ? toSafeHref(video.mapUrl) : null
    const videoUrl =
      toSafeHref(videoHrefs[video.id] || '') ||
      (isSpecified(video.videoUrl) ? toSafeHref(video.videoUrl) : null)
    return { mapUrl, videoUrl }
  })

  const body = videos.map((video, index) => {
    const { mapUrl, videoUrl } = rowLinks[index]!
    return [
      videoUrl ? arCell('فتح الفيديو') : arCell(APP_CONFIG.unspecified),
      mapUrl ? arCell('فتح الخريطة') : arCell(APP_CONFIG.unspecified),
      arCell(video.address || APP_CONFIG.unspecified),
      arCell(video.governorate || APP_CONFIG.unspecified),
      arCell(video.name || APP_CONFIG.unspecified),
      String(index + 1),
    ]
  })

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 16 },
    tableWidth: pageWidth - marginX * 2,
    head: [
      [
        arCell('الفيديو'),
        arCell('الموقع الجغرافي'),
        arCell('العنوان'),
        arCell('المحافظة'),
        arCell('اسم المسجد وملحقاته'),
        arCell('م'),
      ],
    ],
    body,
    styles: {
      font: PDF_FONT,
      fontStyle: 'normal',
      fontSize: 10,
      halign: 'right',
      valign: 'middle',
      cellPadding: CELL_PAD,
      textColor: BRAND.ink,
      lineColor: BRAND.line,
      lineWidth: 0.25,
      overflow: 'linebreak',
      minCellHeight: 12,
    },
    headStyles: {
      font: PDF_FONT,
      fontStyle: 'bold',
      fillColor: BRAND.primary,
      textColor: BRAND.white,
      halign: 'right',
      fontSize: 10,
      cellPadding: CELL_PAD,
    },
    alternateRowStyles: {
      fillColor: BRAND.zebra,
    },
    columnStyles: {
      [COL.VIDEO]: { cellWidth: 34, halign: 'center' },
      [COL.MAP]: { cellWidth: 34, halign: 'center' },
      [COL.ADDRESS]: { cellWidth: 88 },
      [COL.GOV]: { cellWidth: 32 },
      [COL.NAME]: { cellWidth: 44 },
      [COL.INDEX]: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section !== 'body') return
      const links = rowLinks[data.row.index]
      if (!links) return
      if (data.column.index === COL.MAP && links.mapUrl) {
        data.cell.styles.textColor = BRAND.accent
        data.cell.styles.fontStyle = 'bold'
      }
      if (data.column.index === COL.VIDEO && links.videoUrl) {
        data.cell.styles.textColor = BRAND.accent
        data.cell.styles.fontStyle = 'bold'
      }
    },
    didDrawCell: (data) => {
      if (data.section !== 'body') return
      const links = rowLinks[data.row.index]
      if (!links) return
      const url =
        data.column.index === COL.MAP
          ? links.mapUrl
          : data.column.index === COL.VIDEO
            ? links.videoUrl
            : null
      if (!url) return
      doc.link(data.cell.x, data.cell.y, data.cell.width, data.cell.height, {
        url,
      })
    },
    didDrawPage: (data) => {
      const footerY = pageHeight - 9
      doc.setDrawColor(...BRAND.line)
      doc.setLineWidth(0.3)
      doc.line(marginX, footerY - 4, pageWidth - marginX, footerY - 4)

      doc.setFont(PDF_FONT, 'normal')
      doc.setFontSize(8.5)
      doc.setTextColor(...BRAND.mute)
      doc.text(
        arParagraph(
          `وثيقة صادرة عن المنصة الرقمية للتصوير الجوي — ${APP_CONFIG.orgName}`,
        ),
        textRight,
        footerY,
        { align: 'right' },
      )
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.setTextColor(...BRAND.mute)
      doc.text(APP_CONFIG.poweredBy, marginX, footerY)
      doc.text(String(data.pageNumber), pageWidth / 2, footerY, {
        align: 'center',
      })
    },
  })

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`)
}