import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { formatTagCode } from '../utils/code.util.js';
import { tagUrl } from './asset.service.js';
import { getSettings } from './settings.service.js';
import { brandName } from '../../../core/brand/brand.service.js';

/**
 * Printable sticker sheets, generated on the server so every phone gets the
 * same crisp, correctly sized output.
 *
 * Design rules:
 *  - No personal data on the sticker. Ever. Not the name, phone or plate.
 *  - Error correction Q: up to ~25% of the code can be dirty or scratched.
 *  - The short code is printed in text so a damaged QR can still be typed in.
 */

const MM = 72 / 25.4;
const INK = '#1C1A17';
const GOLD = '#C9A04A';
const SOFT = '#6B635A';
const CUT = '#B9B0A4';

export const STICKER_LAYOUTS = ['vehicle', 'sheet', 'card'];

const TYPE_LINES = {
  vehicle: 'Blocking, lights on, towing or damage? Scan to alert the owner.',
  person: 'If you found me, scan to alert my family.',
  self: 'Scan to alert my family in an emergency.',
  item: 'Found this? Scan to alert the owner.',
};

const cutBox = (doc, x, y, w, h) => {
  doc.save().lineWidth(0.5).dash(3, { space: 3 }).strokeColor(CUT).rect(x, y, w, h).stroke().undash().restore();
};

/** Portrait tag: band · QR · code · footer. Used for the vehicle sticker. */
const drawPortrait = (doc, { x, y, w, h, qr, code, type, brand }) => {
  const r = Math.min(w, h) * 0.06;
  doc.save().roundedRect(x, y, w, h, r).fillAndStroke('#FFFFFF', INK).restore();
  doc.save().lineWidth(2).roundedRect(x, y, w, h, r).stroke(INK).restore();

  const bandH = h * 0.13;
  doc.save().roundedRect(x, y, w, bandH + r, r).clip().rect(x, y, w, bandH).fill(INK).restore();
  doc.fillColor(GOLD).font('Helvetica-Bold').fontSize(bandH * 0.36)
    .text('SCAN TO ALERT OWNER', x, y + bandH * 0.32, { width: w, align: 'center', characterSpacing: 1 });

  const qrSize = Math.min(w * 0.78, h * 0.58);
  doc.image(qr, x + (w - qrSize) / 2, y + bandH + h * 0.04, { width: qrSize, height: qrSize });

  let cy = y + bandH + h * 0.04 + qrSize + h * 0.025;
  doc.fillColor(INK).font('Courier-Bold').fontSize(h * 0.05)
    .text(formatTagCode(code), x, cy, { width: w, align: 'center', characterSpacing: 1.5 });
  cy += h * 0.07;
  doc.fillColor(SOFT).font('Helvetica').fontSize(h * 0.03)
    .text(TYPE_LINES[type] || TYPE_LINES.item, x + w * 0.08, cy, { width: w * 0.84, align: 'center' });

  doc.fillColor(SOFT).font('Helvetica').fontSize(h * 0.024)
    .text(`Owner's number stays private  ·  ${brand}`, x, y + h - h * 0.06, { width: w, align: 'center' });
};

const SHORT_LINES = {
  vehicle: 'Blocking or damaged? Scan to alert the owner.',
  person: 'Found me? Scan to alert my family.',
  self: 'Emergency? Scan to alert my family.',
  item: 'Found this? Scan to alert the owner.',
};

/** Landscape tag: QR on the left, words on the right. Small tags and wallet cards. */
const drawLandscape = (doc, { x, y, w, h, qr, code, type, brand }) => {
  const r = Math.min(w, h) * 0.08;
  doc.save().lineWidth(1.2).roundedRect(x, y, w, h, r).fillAndStroke('#FFFFFF', INK).restore();

  const pad = h * 0.08;
  const qrSize = Math.min(h - pad * 2, w * 0.46);
  doc.image(qr, x + pad, y + (h - qrSize) / 2, { width: qrSize, height: qrSize });

  // Every font below is capped by the text column width as well as the height,
  // so nothing wraps or overlaps at any tag size.
  const tx = x + pad * 1.6 + qrSize;
  const tw = x + w - pad - tx;
  const bandH = h * 0.2;
  doc.save().roundedRect(tx, y + pad, tw, bandH, h * 0.04).fill(INK).restore();
  const bandFont = Math.min(h * 0.085, tw * 0.1);
  doc.fillColor(GOLD).font('Helvetica-Bold').fontSize(bandFont)
    .text('SCAN TO ALERT', tx, y + pad + (bandH - bandFont) / 2 + bandFont * 0.1, { width: tw, align: 'center', lineBreak: false });

  doc.fillColor(INK).font('Helvetica').fontSize(Math.min(h * 0.072, tw * 0.088))
    .text(SHORT_LINES[type] || SHORT_LINES.item, tx, y + pad + bandH + h * 0.06, {
      width: tw, height: h * 0.3, ellipsis: true, lineGap: 1,
    });

  doc.fillColor(INK).font('Courier-Bold').fontSize(Math.min(h * 0.075, tw * 0.082))
    .text(formatTagCode(code), tx, y + h - pad - h * 0.19, { width: tw, lineBreak: false });
  doc.fillColor(SOFT).font('Helvetica').fontSize(Math.min(h * 0.05, tw * 0.06))
    .text(brand, tx, y + h - pad - h * 0.07, { width: tw, lineBreak: false, ellipsis: true });
};

const header = (doc, title, subtitle) => {
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(16).text(title, 40, 36);
  doc.fillColor(SOFT).font('Helvetica').fontSize(9.5).text(subtitle, 40, 58, { width: 515 });
};

/**
 * @returns {Promise<Buffer>}
 */
export const renderSticker = async ({ tag, asset, layout = 'vehicle' }) => {
  const settings = await getSettings();
  const brand = settings.publicPage?.brandName || `${brandName()} QR Security`;
  const qr = await QRCode.toBuffer(tagUrl(tag.code), {
    errorCorrectionLevel: 'Q',
    margin: 1,
    width: 900,
    color: { dark: INK, light: '#FFFFFF' },
  });
  const base = { qr, code: tag.code, type: asset.type, brand };

  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `QR tag ${formatTagCode(tag.code)}`, Author: brand } });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const pageW = doc.page.width;

  if (layout === 'vehicle') {
    header(doc, 'Vehicle QR sticker', 'Print on waterproof sticker paper or laminate it. Stick it inside the windscreen, bottom corner on the passenger side, so it can be scanned from outside.');
    const w = 95 * MM;
    const h = 125 * MM;
    const x = (pageW - w) / 2;
    const y = 95;
    cutBox(doc, x - 6, y - 6, w + 12, h + 12);
    drawPortrait(doc, { ...base, x, y, w, h });

    // A smaller spare for the rear window or bike.
    const sw = 85.6 * MM;
    const sh = 54 * MM;
    const sx = (pageW - sw) / 2;
    const sy = y + h + 40;
    doc.fillColor(SOFT).font('Helvetica').fontSize(9).text('Spare for the rear window or a two-wheeler', 40, sy - 18, { width: pageW - 80, align: 'center' });
    cutBox(doc, sx - 5, sy - 5, sw + 10, sh + 10);
    drawLandscape(doc, { ...base, x: sx, y: sy, w: sw, h: sh });
  } else if (layout === 'card') {
    header(doc, 'Wallet / ID card tags', 'Card size (85.6 × 54 mm). Cut out, laminate, and keep in a wallet, school bag ID holder or lanyard.');
    const w = 85.6 * MM;
    const h = 54 * MM;
    const gap = 14 * MM;
    const x = (pageW - (w * 2 + gap)) / 2;
    [0, 1, 2].forEach((row) => {
      [0, 1].forEach((col) => {
        const cx = x + col * (w + gap);
        const cy = 100 + row * (h + 16 * MM);
        cutBox(doc, cx - 5, cy - 5, w + 10, h + 10);
        drawLandscape(doc, { ...base, x: cx, y: cy, w, h });
      });
    });
  } else {
    header(doc, 'Small tags', 'Eight copies of the same tag for bags, keys, a pet collar, luggage or gadgets. Every copy alerts the same owner.');
    const w = 80 * MM;
    const h = 46 * MM;
    const gapX = 12 * MM;
    const gapY = 10 * MM;
    const x = (pageW - (w * 2 + gapX)) / 2;
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const cx = x + col * (w + gapX);
        const cy = 95 + row * (h + gapY);
        cutBox(doc, cx - 4, cy - 4, w + 8, h + 8);
        drawLandscape(doc, { ...base, x: cx, y: cy, w, h });
      }
    }
  }

  doc.end();
  return done;
};
