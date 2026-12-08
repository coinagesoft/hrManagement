import fs from 'fs';
import path from 'path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

interface GenerateLetterheadPdfParams {
  templateFileUrl?: string | null;
  templateFileType?: string | null;
  layoutMode?: 'header' | 'full_page';
  title: string;
  content: string;
  companyName?: string;
  employeeName?: string;
  dateStr?: string;
}

function loadTemplateBytes(fileUrl: string): Buffer | null {
  try {
    if (fileUrl.startsWith('data:')) {
      const match = fileUrl.match(/^data:[^;]+;base64,(.+)$/);
      if (!match) return null;
      return Buffer.from(match[1], 'base64');
    }
    if (fileUrl.startsWith('/')) {
      const fullPath = path.join(process.cwd(), 'public', fileUrl.replace(/^\/+/, ''));
      if (fs.existsSync(fullPath)) {
        return fs.readFileSync(fullPath);
      }
    }
  } catch (err) {
    console.error('Failed to load template bytes:', err);
  }
  return null;
}

function wrapText(text: string, font: any, fontSize: number, maxWidth: number): string[] {
  const lines: string[] = [];
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const width = font.widthOfTextAtSize(testLine, fontSize);
      if (width <= maxWidth) {
        currentLine = testLine;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) lines.push(currentLine);
  }
  return lines;
}

export async function generateLetterheadPdf({
  templateFileUrl,
  templateFileType,
  layoutMode = 'header',
  title,
  content,
  companyName = 'Company',
  dateStr,
}: GenerateLetterheadPdfParams): Promise<Buffer> {
  const A4_WIDTH = 595.28;
  const A4_HEIGHT = 841.89;
  const marginX = 52;
  const maxWidth = A4_WIDTH - marginX * 2;

  let pdfDoc = await PDFDocument.create();
  let page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  let startY = A4_HEIGHT - 60;

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const ext = (templateFileType || '').toLowerCase();
  const templateBytes = templateFileUrl ? loadTemplateBytes(templateFileUrl) : null;

  if (templateBytes) {
    if (ext === 'pdf' || templateFileUrl?.toLowerCase().endsWith('.pdf')) {
      try {
        const templatePdf = await PDFDocument.load(templateBytes);
        const [embeddedPage] = await pdfDoc.embedPages([templatePdf.getPages()[0]]);
        const { width, height } = embeddedPage.size();
        const scale = Math.min(A4_WIDTH / width, A4_HEIGHT / height);
        page.drawPage(embeddedPage, {
          x: 0,
          y: A4_HEIGHT - height * scale,
          width: width * scale,
          height: height * scale,
        });
        startY = A4_HEIGHT - 160;
      } catch (err) {
        console.error('Failed to embed PDF template:', err);
      }
    } else {
      try {
        const isPng = ext === 'png' || templateFileUrl?.toLowerCase().includes('.png') || templateFileUrl?.startsWith('data:image/png');
        const img = isPng ? await pdfDoc.embedPng(templateBytes) : await pdfDoc.embedJpg(templateBytes);
        const dims = img.scale(1);

        if (layoutMode === 'full_page') {
          const scale = Math.min(A4_WIDTH / dims.width, A4_HEIGHT / dims.height);
          page.drawImage(img, {
            x: (A4_WIDTH - dims.width * scale) / 2,
            y: A4_HEIGHT - dims.height * scale,
            width: dims.width * scale,
            height: dims.height * scale,
          });
          startY = A4_HEIGHT - 165;
        } else {
          // Header banner at top of A4
          const maxBannerW = A4_WIDTH - 64;
          const maxBannerH = 115;
          const scale = Math.min(maxBannerW / dims.width, maxBannerH / dims.height, 1);
          const drawW = dims.width * scale;
          const drawH = dims.height * scale;
          page.drawImage(img, {
            x: (A4_WIDTH - drawW) / 2,
            y: A4_HEIGHT - 28 - drawH,
            width: drawW,
            height: drawH,
          });
          // Subtle divider line below header
          const dividerY = A4_HEIGHT - 28 - drawH - 12;
          page.drawLine({
            start: { x: marginX, y: dividerY },
            end: { x: A4_WIDTH - marginX, y: dividerY },
            thickness: 0.75,
            color: rgb(0.82, 0.85, 0.89),
          });
          startY = dividerY - 28;
        }
      } catch (err) {
        console.error('Failed to embed image template:', err);
      }
    }
  } else {
    // Fallback clean corporate header if no template uploaded
    page.drawText(companyName.toUpperCase(), {
      x: marginX,
      y: A4_HEIGHT - 55,
      size: 16,
      font: fontBold,
      color: rgb(0.09, 0.14, 0.22),
    });
    page.drawLine({
      start: { x: marginX, y: A4_HEIGHT - 68 },
      end: { x: A4_WIDTH - marginX, y: A4_HEIGHT - 68 },
      thickness: 1,
      color: rgb(0.8, 0.84, 0.88),
    });
    startY = A4_HEIGHT - 98;
  }

  let cursorY = startY;

  // Date on right
  const displayDate =
    dateStr ||
    new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  page.drawText(`Date: ${displayDate}`, {
    x: A4_WIDTH - marginX - fontRegular.widthOfTextAtSize(`Date: ${displayDate}`, 10),
    y: cursorY,
    size: 10,
    font: fontRegular,
    color: rgb(0.35, 0.4, 0.48),
  });

  cursorY -= 24;

  // Title / Subject
  if (title.trim()) {
    page.drawText(title.trim(), {
      x: marginX,
      y: cursorY,
      size: 13,
      font: fontBold,
      color: rgb(0.08, 0.12, 0.2),
    });
    cursorY -= 26;
  }

  // Body content
  const fontSize = 11;
  const lineHeight = 16.5;
  const bottomMargin = 64;
  const wrappedLines = wrapText(content, fontRegular, fontSize, maxWidth);

  for (const line of wrappedLines) {
    if (cursorY < bottomMargin) {
      page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
      cursorY = A4_HEIGHT - 64;
    }
    if (line !== '') {
      page.drawText(line, {
        x: marginX,
        y: cursorY,
        size: fontSize,
        font: fontRegular,
        color: rgb(0.15, 0.19, 0.26),
      });
    }
    cursorY -= lineHeight;
  }

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
