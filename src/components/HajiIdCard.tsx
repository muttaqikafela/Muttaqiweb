import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Printer,
  Download,
  ImageDown,
  Save,
  RotateCcw,
  Upload,
  SlidersHorizontal,
  Check,
  User,
  QrCode,
  Sparkles,
  Loader2,
  ExternalLink
} from 'lucide-react';
import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import type { HajiIdCardData, InquiryItem } from '../types';

const ID_CARD_DEFAULTS_STORAGE_KEY = 'muttaqi_haji_id_card_defaults_v2';
const V3_HEADER_URL = '/assets/id-card/v3-header-base.png';
const V3_FOOTER_BASE_URL = '/assets/id-card/v3-footer-base.png';
const V2_WATERMARK_URL = '/assets/id-card/v2-watermark-emblem.png';
const SAUDI_EMBLEM_URL = '/assets/id-card/saudi-emblem.png';

// Shared upright portrait frame geometry (195x196) with signature rounded bottom-right notch
const PORTRAIT_X = 142;
const PORTRAIT_Y = 122;
const PORTRAIT_W = 195;
const PORTRAIT_H = 196;
const NOTCHED_PORTRAIT_SVG_PATH =
  'M 12 1.5 L 183 1.5 A 10.5 10.5 0 0 1 193.5 12 L 193.5 142 A 12 12 0 0 1 181.5 154 L 168 154 A 14 14 0 0 0 154 168 L 154 182.5 A 12 12 0 0 1 142 194.5 L 12 194.5 A 10.5 10.5 0 0 1 1.5 184 L 1.5 12 A 10.5 10.5 0 0 1 12 1.5 Z';

function drawNotchedPortraitPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
) {
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 1.5);
  ctx.lineTo(x + 183, y + 1.5);
  ctx.arcTo(x + 193.5, y + 1.5, x + 193.5, y + 12, 10.5);
  ctx.lineTo(x + 193.5, y + 142);
  ctx.arcTo(x + 193.5, y + 154, x + 181.5, y + 154, 12);
  ctx.lineTo(x + 168, y + 154);
  ctx.arcTo(x + 154, y + 154, x + 154, y + 168, 14);
  ctx.lineTo(x + 154, y + 182.5);
  ctx.arcTo(x + 154, y + 194.5, x + 142, y + 194.5, 12);
  ctx.lineTo(x + 12, y + 194.5);
  ctx.arcTo(x + 1.5, y + 194.5, x + 1.5, y + 184, 10.5);
  ctx.lineTo(x + 1.5, y + 12);
  ctx.arcTo(x + 1.5, y + 1.5, x + 12, y + 1.5, 10.5);
  ctx.closePath();
}

interface SharedGuideDefaults {
  guideName: string;
  saudiContact: string;
  bdContact: string;
  pilgrimLabel: string;
  nationality: string;
}

const BASE_SHARED_DEFAULTS: SharedGuideDefaults = {
  guideName: 'MD. RAJU MIA (মোঃ রাজু মিয়া)',
  saudiContact: '+966 56 521 3812',
  bdContact: '+880 1746 900 513',
  pilgrimLabel: 'PILGRIM OF\nBANGLADESH',
  nationality: 'Bangladeshi'
};

function readSharedDefaults(): SharedGuideDefaults {
  try {
    const raw =
      localStorage.getItem(ID_CARD_DEFAULTS_STORAGE_KEY) ||
      localStorage.getItem('muttaqi_haji_id_card_defaults_v1');
    if (!raw) return BASE_SHARED_DEFAULTS;
    const parsed = JSON.parse(raw);
    return {
      guideName: parsed.guideName || BASE_SHARED_DEFAULTS.guideName,
      saudiContact: parsed.saudiContact || BASE_SHARED_DEFAULTS.saudiContact,
      bdContact: parsed.bdContact || BASE_SHARED_DEFAULTS.bdContact,
      pilgrimLabel: parsed.pilgrimLabel || BASE_SHARED_DEFAULTS.pilgrimLabel,
      nationality: parsed.nationality || BASE_SHARED_DEFAULTS.nationality
    };
  } catch {
    return BASE_SHARED_DEFAULTS;
  }
}

interface HajiIdCardProps {
  haji: InquiryItem;
  hajiType?: 'hajj' | 'umrah';
  onSave?: (hajiId: string, data: HajiIdCardData) => void;
  onClose: () => void;
  headlessExportJpg?: boolean;
  onHeadlessExportDone?: (success: boolean, fileName?: string) => void;
}

interface EditableCardState {
  userId: string;
  pilgrimLabel: string;
  fullName: string;
  nationality: string;
  passportNo: string;
  visaNo: string;
  visaQrUrl: string;
  visaQrImageUrl: string;
  travelPurpose: string;
  visaBannerTitle: string;
  visaBannerSubtitle: string;
  guideTitle: string;
  guideName: string;
  saudiContact: string;
  bdContact: string;
  photoUrl: string;
  photoSource?: 'passport' | 'id_card' | 'manual';
  photoZoom: number;
  photoPositionY: number;
}

function buildInitialCardState(
  haji: InquiryItem,
  hajiType: 'hajj' | 'umrah',
  sharedDefaults: SharedGuideDefaults
): EditableCardState {
  const saved = haji.idCardData || {};
  const isUmrah = hajiType === 'umrah';
  const rawName =
    saved.fullName ||
    haji.nameEn ||
    haji.englishName ||
    haji.name ||
    haji.nameBn ||
    '';

  const profileUserId = (haji.hajiUserId || '').trim();
  const rawUserId =
    profileUserId ||
    (saved.userId || '').trim() ||
    (haji.registrationRef || '').trim() ||
    '';

  return {
    userId: String(rawUserId).trim().toUpperCase(),
    pilgrimLabel: saved.pilgrimLabel || sharedDefaults.pilgrimLabel,
    fullName: rawName.trim().toUpperCase(),
    nationality: saved.nationality || sharedDefaults.nationality,
    passportNo: saved.passportNo ?? haji.passportNo ?? haji.passportOrNid ?? '',
    visaNo: saved.visaNo ?? haji.visaNo ?? '',
    visaQrUrl: (saved.visaQrUrl || '').trim(),
    visaQrImageUrl: (saved.visaQrImageUrl || '').trim(),
    travelPurpose: saved.travelPurpose || (isUmrah ? 'UMRAH' : 'HAJJ'),
    visaBannerTitle: saved.visaBannerTitle || 'For VISA Inquiry',
    visaBannerSubtitle: saved.visaBannerSubtitle || 'Scan the QR Code',
    guideTitle: saved.guideTitle || (isUmrah ? 'UMRAH GUIDE:' : 'HAJJ GUIDE:'),
    guideName: saved.guideName || sharedDefaults.guideName,
    saudiContact: saved.saudiContact || sharedDefaults.saudiContact,
    bdContact: saved.bdContact || sharedDefaults.bdContact,
    photoUrl:
      saved.photoSource === 'id_card' && saved.photoUrl?.trim()
        ? saved.photoUrl.trim()
        : haji.photoUrl?.trim() || haji.pilgrimPhoto?.trim() || saved.photoUrl?.trim() || '',
    photoSource: saved.photoSource,
    photoZoom: typeof saved.photoZoom === 'number' ? saved.photoZoom : 100,
    photoPositionY: typeof saved.photoPositionY === 'number' ? saved.photoPositionY : 50
  };
}

async function generateVisaQrDataUrl(rawUrl: string): Promise<string | null> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    return await QRCode.toDataURL(trimmed, {
      width: 420,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#ffffff'
      }
    });
  } catch (err) {
    console.error('VISA QR generation failed:', err);
    return null;
  }
}

function isValidHttpUrl(rawUrl: string): boolean {
  return /^https?:\/\//i.test((rawUrl || '').trim());
}

/**
 * Computes upright vertical translation (in unscaled card pixels) for the pilgrim portrait
 * inside the notched portrait frame so "উপর-নিচ" ALWAYS moves the photo smoothly for square,
 * landscape, and portrait photos alike (matching DOM preview and Canvas export identically).
 */
function getPhotoOffsetY(photoPositionY?: number): number {
  const clamped = Math.max(
    0,
    Math.min(100, typeof photoPositionY === 'number' && Number.isFinite(photoPositionY) ? photoPositionY : 50)
  );
  // 0% => +65px (moves image down to show top/head), 50% => 0px (centered), 100% => -65px (moves image up)
  return ((50 - clamped) / 50) * 65;
}

function getNameFontSize(name: string): number {
  const clean = name.trim();
  const lines = clean.split('\n').filter(Boolean);
  const longestLine = lines.reduce((m, l) => Math.max(m, l.length), 0);
  if (lines.length === 1) {
    if (clean.length <= 18) return 26;
    if (clean.length <= 24) return 23;
    if (clean.length <= 30) return 20;
    if (clean.length <= 36) return 17.5;
    return 15.5;
  }
  if (longestLine <= 22) return 22;
  if (longestLine <= 28) return 19;
  return 16.5;
}

function getTravelPurposeBadge(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return 'UMRAH';
  if (/^travel\s+purposes?\s+holy\s+umrah$/i.test(clean)) return 'UMRAH';
  if (/^travel\s+purposes?\s+holy\s+hajj$/i.test(clean)) return 'HAJJ';
  if (clean.length > 14 && /umrah/i.test(clean)) return 'UMRAH';
  if (clean.length > 14 && /hajj/i.test(clean)) return 'HAJJ';
  return clean.toUpperCase();
}

function formatGuideTitle(raw: string): string {
  const clean = (raw || 'UMRAH GUIDE:').trim().toUpperCase();
  return clean.endsWith(':') ? clean : `${clean}:`;
}

function splitGuideName(raw: string): { main: string; sub: string } {
  const clean = (raw || '').trim();
  const idx = clean.indexOf('(');
  if (idx > 0) {
    return {
      main: clean.slice(0, idx).trim().toUpperCase(),
      sub: clean.slice(idx).trim()
    };
  }
  return { main: clean.toUpperCase(), sub: '' };
}

const ID_CARD_FONT = "'Poppins', 'Hind Siliguri', Arial, sans-serif";

function loadCanvasImage(
  src: string,
  cache?: Map<string, HTMLImageElement | null>
): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  if (cache && cache.has(src)) {
    return Promise.resolve(cache.get(src) ?? null);
  }
  return new Promise((resolve) => {
    const img = new Image();
    const isInline = src.startsWith('data:') || src.startsWith('blob:');
    if (!isInline) {
      img.crossOrigin = 'anonymous';
    }
    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      if (cache && !isInline) {
        cache.set(src, result);
      }
      resolve(result);
    };
    const timeout = window.setTimeout(() => finish(null), 6000);
    img.onload = () => {
      window.clearTimeout(timeout);
      finish(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      finish(null);
    };
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawImageContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.min(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawTruncatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
) {
  if (!text) return;
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }
  const ellipsis = '…';
  let end = text.length;
  while (end > 0 && ctx.measureText(text.slice(0, end) + ellipsis).width > maxWidth) {
    end--;
  }
  ctx.fillText(text.slice(0, end) + ellipsis, x, y);
}

function wrapCardLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

async function renderIdCardToCanvas(
  form: EditableCardState,
  scale = 2.2,
  assetCache?: Map<string, HTMLImageElement | null>
): Promise<HTMLCanvasElement> {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness rejection
    }
  }

  const uploadedQrSrc = form.visaQrImageUrl.trim();
  const dynamicQrDataUrl = !uploadedQrSrc && form.visaQrUrl.trim()
    ? await generateVisaQrDataUrl(form.visaQrUrl)
    : null;
  const resolvedQrSrc = uploadedQrSrc || dynamicQrDataUrl || '';

  const [headerImg, watermarkImg, footerImg, qrImg, saudiImg, photoImg] =
    await Promise.all([
      loadCanvasImage(V3_HEADER_URL, assetCache),
      loadCanvasImage(V2_WATERMARK_URL, assetCache),
      loadCanvasImage(V3_FOOTER_BASE_URL, assetCache),
      resolvedQrSrc ? loadCanvasImage(resolvedQrSrc) : Promise.resolve(null),
      loadCanvasImage(SAUDI_EMBLEM_URL, assetCache),
      form.photoUrl ? loadCanvasImage(form.photoUrl) : Promise.resolve(null)
    ]);

  const W = 550;
  const H = 800;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }

  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Clean white card background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // 2. Top gold swept banner + charcoal top-right wedge + MUTTAQI wordmark
  if (headerImg) {
    ctx.drawImage(headerImg, 0, 0, W, 108);
  }

  // 3. Top-right PILGRIM OF BANGLADESH label + rounded Bangladesh flag
  const flagX = 454;
  const flagY = 49;
  const flagW = 64;
  const flagH = 39;
  ctx.save();
  drawRoundedRectPath(ctx, flagX, flagY, flagW, flagH, 6);
  ctx.fillStyle = '#086C4D';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#E72948';
  ctx.beginPath();
  ctx.arc(flagX + flagW * 0.445, flagY + flagH / 2, 12.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#2E2E2E';
  ctx.font = `700 13.8px ${ID_CARD_FONT}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const pLines = (form.pilgrimLabel || 'PILGRIM OF\nBANGLADESH')
    .toUpperCase()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const pLineH = 16.5;
  const pStartY = flagY + flagH / 2 - ((pLines.length - 1) * pLineH) / 2;
  pLines.forEach((line, idx) => {
    ctx.fillText(line, flagX - 10, pStartY + idx * pLineH);
  });

  // 4. Subtle translucent center Kaaba + plane watermark behind name & details
  if (watermarkImg) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    drawImageContain(ctx, watermarkImg, 118, 270, 314, 260);
    ctx.restore();
  }

  // 5. Upright notched green-bordered pilgrim portrait frame
  const pCx = PORTRAIT_X + PORTRAIT_W / 2;
  const pCy = PORTRAIT_Y + PORTRAIT_H / 2;

  ctx.save();
  drawNotchedPortraitPath(ctx, PORTRAIT_X, PORTRAIT_Y);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.clip();

  if (photoImg) {
    const iw = photoImg.naturalWidth || photoImg.width;
    const ih = photoImg.naturalHeight || photoImg.height;
    const baseScale = Math.max(PORTRAIT_W / iw, PORTRAIT_H / ih);
    const dw = iw * baseScale;
    const dh = ih * baseScale;
    const offsetY = getPhotoOffsetY(form.photoPositionY);
    const zoom = Math.max(0.3, (form.photoZoom ?? 100) / 100);
    ctx.save();
    ctx.translate(pCx, pCy + offsetY);
    ctx.scale(zoom, zoom);
    ctx.drawImage(photoImg, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(pCx, pCy);
    ctx.strokeStyle = 'rgba(130, 140, 138, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -18, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 32, 30, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = '#7c8280';
    ctx.font = `600 11px ${ID_CARD_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('Pilgrim Photo', 0, 28);
    ctx.restore();
  }
  ctx.restore();

  // Crisp emerald green notched border on top of clipped portrait
  ctx.save();
  drawNotchedPortraitPath(ctx, PORTRAIT_X, PORTRAIT_Y);
  ctx.strokeStyle = '#2F7D4E';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // 6. Pilgrim User ID tucked neatly beside the bottom-right cutout notch
  const displayUserId = form.userId.trim().toUpperCase();
  if (displayUserId) {
    const idX = 307;
    const idY = 298;
    const idMaxW = 220;
    let idFont = 22;
    ctx.save();
    ctx.fillStyle = '#2F7D4E';
    ctx.font = `700 ${idFont}px ${ID_CARD_FONT}`;
    while (ctx.measureText(displayUserId).width > idMaxW && idFont > 12) {
      idFont -= 1;
      ctx.font = `700 ${idFont}px ${ID_CARD_FONT}`;
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    drawTruncatedText(ctx, displayUserId, idX, idY, idMaxW);
    ctx.restore();
  }

  // 7. Pilgrim Full Name (centered bold dark charcoal uppercase)
  const displayFullName = (form.fullName.trim() || 'PILGRIM FULL NAME').toUpperCase();
  let nameFontSize = Math.min(28, getNameFontSize(displayFullName) + 2);
  const nameMaxW = 502;
  ctx.font = `700 ${nameFontSize}px ${ID_CARD_FONT}`;
  let nameLines = wrapCardLines(ctx, displayFullName, nameMaxW);
  while (nameLines.length > 2 && nameFontSize > 14) {
    nameFontSize -= 1;
    ctx.font = `700 ${nameFontSize}px ${ID_CARD_FONT}`;
    nameLines = wrapCardLines(ctx, displayFullName, nameMaxW);
  }
  if (nameLines.length > 2) {
    nameLines = [nameLines[0], nameLines.slice(1).join(' ')];
  }
  ctx.fillStyle = '#2F2E2E';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const nameLineH = nameFontSize * 1.15;
  const nameCenterY = 358;
  const nameStartY = nameCenterY - ((nameLines.length - 1) * nameLineH) / 2;
  nameLines.forEach((line, idx) => {
    drawTruncatedText(ctx, line, W / 2, nameStartY + idx * nameLineH, nameMaxW);
  });

  // 8. 3 Detail rows: Passport No.: / Visa No.: / Nationality:
  const detailRows: Array<[string, string]> = [
    ['Passport No.:', form.passportNo || '—'],
    ['Visa No.:', form.visaNo || '—'],
    ['Nationality:', form.nationality || 'Bangladeshi']
  ];
  ctx.fillStyle = '#333333';
  ctx.font = `400 20.5px ${ID_CARD_FONT}`;
  ctx.textBaseline = 'middle';
  detailRows.forEach(([label, value], idx) => {
    const ry = 406 + idx * 36.5;
    ctx.textAlign = 'right';
    ctx.fillText(label, 260, ry);
    ctx.textAlign = 'left';
    drawTruncatedText(ctx, value, 286, ry, 236);
  });

  // 9. Center Visa Inquiry QR Code box (rounded tall white box with warm gold border)
  const qx = 200;
  const qy = 492;
  const qw = 152;
  const qh = 162;
  ctx.save();
  drawRoundedRectPath(ctx, qx, qy, qw, qh, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  const qrBorderGrad = ctx.createLinearGradient(qx, qy, qx, qy + qh);
  qrBorderGrad.addColorStop(0, '#DFB968');
  qrBorderGrad.addColorStop(1, '#BC924C');
  ctx.strokeStyle = qrBorderGrad;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();
  if (qrImg) {
    drawImageContain(ctx, qrImg, qx + 10, qy + 10, qw - 20, qh - 20);
  }

  // Left of QR: For VISA Inquiry / Scan the QR Code
  ctx.fillStyle = '#333333';
  ctx.font = `400 14px ${ID_CARD_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTruncatedText(ctx, form.visaBannerTitle || 'For VISA Inquiry', 110, 566, 158);
  drawTruncatedText(ctx, form.visaBannerSubtitle || 'Scan the QR Code', 110, 588, 158);

  // Right of QR: Travel Purpose + green rounded pill (UMRAH / HAJJ)
  ctx.fillStyle = '#333333';
  ctx.font = `400 14.5px ${ID_CARD_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Travel Purpose', 443, 558);

  const purposeText = getTravelPurposeBadge(form.travelPurpose);
  const bW = Math.max(84, Math.min(130, ctx.measureText(purposeText).width + 36));
  const bH = 22.5;
  const bX = 443 - bW / 2;
  const bY = 574;
  ctx.save();
  drawRoundedRectPath(ctx, bX, bY, bW, bH, bH / 2);
  const badgeGrad = ctx.createLinearGradient(bX, bY, bX + bW, bY);
  badgeGrad.addColorStop(0, '#309A49');
  badgeGrad.addColorStop(1, '#4AB659');
  ctx.fillStyle = badgeGrad;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `500 11.5px ${ID_CARD_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTruncatedText(ctx, purposeText, 443, bY + bH / 2 + 0.5, bW - 14);
  ctx.restore();

  // 10. Bottom footer base (left agency logo + socials + green notice + gold bar + right charcoal + website QR)
  if (footerImg) {
    ctx.drawImage(footerImg, 0, 701.5, W, 98.5);
  }

  // 11. Editable Guide Block inside dark charcoal footer
  const guideBadgeText = formatGuideTitle(form.guideTitle);
  ctx.font = `700 8px ${ID_CARD_FONT}`;
  const gPadX = 11;
  const gTextW = ctx.measureText(guideBadgeText).width;
  const gW = Math.max(74, Math.min(150, gTextW + gPadX * 2));
  const gH = 14.5;
  const gX = 225;
  const gY = 711.5;
  ctx.save();
  drawRoundedRectPath(ctx, gX, gY, gW, gH, gH / 2);
  const gGrad = ctx.createLinearGradient(gX, gY, gX + gW, gY);
  gGrad.addColorStop(0, '#C49A56');
  gGrad.addColorStop(1, '#E6C274');
  ctx.fillStyle = gGrad;
  ctx.fill();
  ctx.fillStyle = '#2B2C2B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTruncatedText(ctx, guideBadgeText, gX + gW / 2, gY + gH / 2 + 0.3, gW - 10);
  ctx.restore();

  // Guide Name (English bold + optional Bengali parenthetical)
  const { main: guideMain, sub: guideSub } = splitGuideName(form.guideName);
  const guideAreaLeft = 240;
  const guideAreaMaxW = 208;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const guideNameY = 738.5;
  if (guideSub) {
    let mainSz = 14.5;
    let subSz = 12;
    const measurePair = () => {
      ctx.font = `700 ${mainSz}px ${ID_CARD_FONT}`;
      const mw = ctx.measureText(guideMain).width;
      ctx.font = `400 ${subSz}px ${ID_CARD_FONT}`;
      const sw = ctx.measureText(` ${guideSub}`).width;
      return { mw, sw, total: mw + sw };
    };
    let dims = measurePair();
    while (dims.total > guideAreaMaxW && mainSz > 9.5) {
      mainSz -= 0.5;
      subSz = Math.max(8.5, mainSz - 2);
      dims = measurePair();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${mainSz}px ${ID_CARD_FONT}`;
    ctx.fillText(guideMain, guideAreaLeft, guideNameY);
    ctx.font = `400 ${subSz}px ${ID_CARD_FONT}`;
    ctx.fillStyle = '#f1f1f1';
    drawTruncatedText(
      ctx,
      ` ${guideSub}`,
      guideAreaLeft + dims.mw,
      guideNameY,
      guideAreaMaxW - dims.mw
    );
  } else {
    let mainSz = 15;
    ctx.font = `700 ${mainSz}px ${ID_CARD_FONT}`;
    while (ctx.measureText(guideMain).width > guideAreaMaxW && mainSz > 10) {
      mainSz -= 0.5;
      ctx.font = `700 ${mainSz}px ${ID_CARD_FONT}`;
    }
    ctx.fillStyle = '#ffffff';
    drawTruncatedText(ctx, guideMain, guideAreaLeft, guideNameY, guideAreaMaxW);
  }

  // Contact rows (support both Saudi & BD numbers; if only BD exists, show it on row 1 cleanly)
  const saudiText = (form.saudiContact || '').trim();
  const bdText = (form.bdContact || '').trim();
  const drawWaIcon = (x: number, cy: number) => {
    ctx.fillStyle = '#25D366';
    ctx.beginPath();
    ctx.arc(x + 5.5, cy, 5.8, 0, Math.PI * 2);
    ctx.fill();
    if (typeof Path2D !== 'undefined') {
      ctx.save();
      ctx.translate(x + 1.1, cy - 4.4);
      ctx.scale(8.8 / 32, 8.8 / 32);
      const outerWa = new Path2D(
        'M16 3.2C8.93 3.2 3.2 8.93 3.2 16c0 2.38.65 4.61 1.78 6.52L3.3 28.7l6.36-1.64A12.74 12.74 0 0 0 16 28.8c7.07 0 12.8-5.73 12.8-12.8S23.07 3.2 16 3.2Z'
      );
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.stroke(outerWa);
      const innerWa = new Path2D(
        'M12.35 10.6c-.28-.62-.58-.64-.85-.65h-.73c-.25 0-.66.1-1 .47-.35.38-1.32 1.29-1.32 3.14 0 1.86 1.35 3.65 1.54 3.9.19.25 2.61 4.18 6.45 5.7 3.19 1.26 3.84 1.01 4.53.94.69-.06 2.23-.91 2.55-1.79.31-.88.31-1.64.22-1.79-.1-.16-.35-.25-.73-.44-.38-.19-2.23-1.1-2.58-1.23-.35-.13-.6-.19-.85.19-.25.38-.97 1.23-1.19 1.48-.22.25-.44.28-.82.09-.38-.19-1.59-.59-3.03-1.87-1.12-1-1.88-2.23-2.1-2.61-.22-.38-.02-.58.17-.77.17-.17.38-.44.57-.66.19-.22.25-.38.38-.63.13-.25.06-.47-.03-.66-.1-.19-.83-2.06-1.16-2.81Z'
      );
      ctx.fillStyle = '#ffffff';
      ctx.fill(innerWa);
      ctx.restore();
    }
  };
  const drawBdBadge = (x: number, cy: number) => {
    ctx.fillStyle = '#086C4D';
    ctx.beginPath();
    ctx.arc(x + 5.5, cy, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E72948';
    ctx.beginPath();
    ctx.arc(x + 5.1, cy, 2.8, 0, Math.PI * 2);
    ctx.fill();
  };

  const c1Y = saudiText && bdText ? 758 : 762;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 11.5px ${ID_CARD_FONT}`;
  ctx.fillStyle = '#39B54A';
  const cLabel = 'Contact:';
  ctx.fillText(cLabel, guideAreaLeft, c1Y);
  const cLabelW = ctx.measureText(cLabel).width;
  const numStartX = guideAreaLeft + cLabelW + 5;

  if (saudiText) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 11.5px ${ID_CARD_FONT}`;
    drawTruncatedText(ctx, saudiText, numStartX, c1Y, 138);
    const saudiTextW = Math.min(ctx.measureText(saudiText).width, 138);
    const saudiBadgeX = numStartX + saudiTextW + 7;
    ctx.fillStyle = '#0D8A4E';
    ctx.beginPath();
    ctx.arc(saudiBadgeX + 5.5, c1Y, 6, 0, Math.PI * 2);
    ctx.fill();
    if (saudiImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(saudiBadgeX + 5.5, c1Y, 5.2, 0, Math.PI * 2);
      ctx.clip();
      drawImageContain(ctx, saudiImg, saudiBadgeX + 1.2, c1Y - 4.3, 8.6, 8.6);
      ctx.restore();
    }
  } else if (bdText) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 11.5px ${ID_CARD_FONT}`;
    drawTruncatedText(ctx, bdText, numStartX, c1Y, 128);
    const bdTextW = Math.min(ctx.measureText(bdText).width, 128);
    const bdBadgeX = numStartX + bdTextW + 7;
    drawBdBadge(bdBadgeX, c1Y);
    drawWaIcon(bdBadgeX + 14.5, c1Y);
  }

  if (saudiText && bdText) {
    const c2Y = 774;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 11.5px ${ID_CARD_FONT}`;
    drawTruncatedText(ctx, bdText, numStartX, c2Y, 128);
    const bdTextW = Math.min(ctx.measureText(bdText).width, 128);
    const bdBadgeX = numStartX + bdTextW + 7;
    drawBdBadge(bdBadgeX, c2Y);
    drawWaIcon(bdBadgeX + 14.5, c2Y);
  }

  return canvas;
}

function CanonicalIdCardInner({
  form,
  qrImageSrc
}: {
  form: EditableCardState;
  qrImageSrc?: string;
}) {
  const clipId = React.useId().replace(/:/g, '');
  const displayFullName = (form.fullName.trim() || 'PILGRIM FULL NAME').toUpperCase();
  const nameFontSize = Math.min(28, getNameFontSize(displayFullName) + 2);
  const displayUserId = form.userId.trim().toUpperCase();
  const purposeBadge = getTravelPurposeBadge(form.travelPurpose);
  const guideBadgeText = formatGuideTitle(form.guideTitle);
  const { main: guideMain, sub: guideSub } = splitGuideName(form.guideName);
  const saudiText = (form.saudiContact || '').trim();
  const bdText = (form.bdContact || '').trim();

  const renderBdAndWaBadges = () => (
    <>
      <svg viewBox="0 0 16 16" className="w-[11.5px] h-[11.5px] shrink-0 block" aria-label="BD">
        <circle cx="8" cy="8" r="7.5" fill="#086C4D" />
        <circle cx="7.4" cy="8" r="3.6" fill="#E72948" />
      </svg>
      <span className="w-[11.5px] h-[11.5px] rounded-full bg-[#25D366] inline-flex items-center justify-center shrink-0">
        <svg viewBox="0 0 32 32" className="w-[8px] h-[8px] block" fill="none" aria-label="WhatsApp">
          <path
            d="M16 3.2C8.93 3.2 3.2 8.93 3.2 16c0 2.38.65 4.61 1.78 6.52L3.3 28.7l6.36-1.64A12.74 12.74 0 0 0 16 28.8c7.07 0 12.8-5.73 12.8-12.8S23.07 3.2 16 3.2Z"
            stroke="#ffffff"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path
            d="M12.35 10.6c-.28-.62-.58-.64-.85-.65h-.73c-.25 0-.66.1-1 .47-.35.38-1.32 1.29-1.32 3.14 0 1.86 1.35 3.65 1.54 3.9.19.25 2.61 4.18 6.45 5.7 3.19 1.26 3.84 1.01 4.53.94.69-.06 2.23-.91 2.55-1.79.31-.88.31-1.64.22-1.79-.1-.16-.35-.25-.73-.44-.38-.19-2.23-1.1-2.58-1.23-.35-.13-.6-.19-.85.19-.25.38-.97 1.23-1.19 1.48-.22.25-.44.28-.82.09-.38-.19-1.59-.59-3.03-1.87-1.12-1-1.88-2.23-2.1-2.61-.22-.38-.02-.58.17-.77.17-.17.38-.44.57-.66.19-.22.25-.38.38-.63.13-.25.06-.47-.03-.66-.1-.19-.83-2.06-1.16-2.81Z"
            fill="#ffffff"
          />
        </svg>
      </span>
    </>
  );

  return (
    <>
      {/* 1. Top swept gold banner + dark charcoal wedge + MUTTAQI wordmark */}
      <img
        src={V3_HEADER_URL}
        alt="Muttaqi Hajj & Consultancy"
        crossOrigin="anonymous"
        className="absolute top-0 left-0 w-[550px] h-[108px] block pointer-events-none select-none z-0"
      />

      {/* 2. Top-right PILGRIM OF BANGLADESH label + rounded Bangladesh flag */}
      <div className="absolute right-[106px] top-[48px] h-[41px] flex items-center z-10">
        <div className="text-right text-[13.8px] font-bold leading-[1.2] text-[#2E2E2E] uppercase whitespace-pre-line">
          {form.pilgrimLabel}
        </div>
      </div>
      <div className="absolute left-[454px] top-[49px] w-[64px] h-[39px] rounded-[6px] overflow-hidden z-10">
        <svg viewBox="0 0 64 39" className="w-full h-full block" aria-label="Bangladesh Flag">
          <rect width="64" height="39" fill="#086C4D" />
          <circle cx="28.5" cy="19.5" r="12.2" fill="#E72948" />
        </svg>
      </div>

      {/* 3. Subtle center translucent Kaaba & airplane watermark */}
      <img
        src={V2_WATERMARK_URL}
        alt=""
        crossOrigin="anonymous"
        className="absolute left-[118px] top-[270px] w-[314px] h-[260px] object-contain opacity-[0.24] block pointer-events-none select-none z-[1]"
      />

      {/* 4. Upright notched green-bordered pilgrim portrait frame */}
      <div
        className="absolute z-20"
        style={{
          left: `${PORTRAIT_X}px`,
          top: `${PORTRAIT_Y}px`,
          width: `${PORTRAIT_W}px`,
          height: `${PORTRAIT_H}px`
        }}
      >
        <svg
          width="0"
          height="0"
          className="absolute pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <clipPath id={`portrait-clip-${clipId}`} clipPathUnits="userSpaceOnUse">
              <path d={NOTCHED_PORTRAIT_SVG_PATH} />
            </clipPath>
          </defs>
        </svg>

        <div
          className="w-full h-full bg-[#ffffff] overflow-hidden relative flex items-center justify-center"
          style={{ clipPath: `url(#portrait-clip-${clipId})` }}
        >
          {form.photoUrl ? (
            <img
              src={form.photoUrl}
              alt={displayFullName}
              crossOrigin="anonymous"
              className="object-cover block w-full h-full"
              style={{
                objectPosition: '50% 50%',
                transform: `translateY(${getPhotoOffsetY(form.photoPositionY)}px) scale(${Math.max(0.3, (form.photoZoom ?? 100) / 100)})`,
                transformOrigin: 'center center'
              }}
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-[#7c8280] text-center">
              <User className="w-12 h-12 mb-1 opacity-60" />
              <span className="text-[11px] font-semibold leading-tight">Pilgrim Photo</span>
            </div>
          )}
        </div>

        <svg
          viewBox={`0 0 ${PORTRAIT_W} ${PORTRAIT_H}`}
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
          aria-hidden="true"
        >
          <path
            d={NOTCHED_PORTRAIT_SVG_PATH}
            fill="none"
            stroke="#2F7D4E"
            strokeWidth="3"
          />
        </svg>
      </div>

      {/* 5. Pilgrim User ID tucked neatly beside bottom-right cutout notch */}
      {displayUserId && (
        <div className="absolute left-[307px] top-[282px] h-[32px] max-w-[220px] flex items-center z-20">
          <span
            className="font-bold text-[#2F7D4E] uppercase tracking-[0.01em] leading-none truncate tabular-nums"
            style={{ fontSize: displayUserId.length > 12 ? '16px' : displayUserId.length > 10 ? '19px' : '22px' }}
          >
            {displayUserId}
          </span>
        </div>
      )}

      {/* 6. Pilgrim Full Name */}
      <div className="absolute left-[24px] right-[24px] top-[332px] h-[52px] flex items-center justify-center text-center z-10">
        <div
          className="text-[#2F2E2E] font-bold uppercase leading-[1.15] tracking-[0.01em] whitespace-pre-line break-words w-full"
          style={{ fontSize: `${nameFontSize}px` }}
        >
          {displayFullName}
        </div>
      </div>

      {/* 7. Details Grid: Passport No.: / Visa No.: / Nationality: */}
      <div className="absolute left-[36px] right-[28px] top-[392px] z-10 grid grid-cols-[224px_26px_1fr] gap-y-[9px] items-center text-[#333333] text-[20.5px] font-normal leading-[1.34]">
        <span className="text-right">Passport No.:</span>
        <span />
        <span className="text-left tabular-nums truncate">{form.passportNo || '—'}</span>

        <span className="text-right">Visa No.:</span>
        <span />
        <span className="text-left tabular-nums truncate">{form.visaNo || '—'}</span>

        <span className="text-right">Nationality:</span>
        <span />
        <span className="text-left truncate">{form.nationality || 'Bangladeshi'}</span>
      </div>

      {/* 8. Left of QR: For VISA Inquiry / Scan the QR Code */}
      <div className="absolute left-[26px] top-[556px] w-[168px] text-center text-[#333333] text-[14px] font-normal leading-[1.52] z-10">
        <div className="truncate">{form.visaBannerTitle || 'For VISA Inquiry'}</div>
        <div className="truncate">{form.visaBannerSubtitle || 'Scan the QR Code'}</div>
      </div>

      {/* 9. Center Visa Inquiry QR Code Box (blank until link or image is provided) */}
      <div className="absolute left-[200px] top-[492px] w-[152px] h-[162px] rounded-[14px] bg-[#ffffff] border-[2.6px] border-[#C8A159] p-[10px] flex items-center justify-center z-10">
        {qrImageSrc ? (
          <img
            src={qrImageSrc}
            alt="Visa Inquiry QR Code"
            crossOrigin="anonymous"
            className="w-full h-full object-contain block"
          />
        ) : null}
      </div>

      {/* 10. Right of QR: Travel Purpose + Green Pill */}
      <div className="absolute left-[366px] top-[549px] w-[154px] flex flex-col items-center gap-[6px] z-10">
        <span className="text-[14.5px] font-normal text-[#333333] leading-tight">
          Travel Purpose
        </span>
        <span
          className="inline-flex items-center justify-center min-w-[84px] max-w-[132px] h-[22.5px] px-[16px] rounded-full text-[#ffffff] text-[11.5px] font-medium uppercase tracking-[0.03em] leading-none truncate"
          style={{ background: 'linear-gradient(90deg, #309A49 0%, #4AB659 100%)' }}
        >
          {purposeBadge}
        </span>
      </div>

      {/* 11. Bottom Footer Base Artwork */}
      <img
        src={V3_FOOTER_BASE_URL}
        alt=""
        crossOrigin="anonymous"
        className="absolute left-0 top-[701.5px] w-[550px] h-[98.5px] block pointer-events-none select-none z-10"
      />

      {/* 12. Editable Guide Block on dark charcoal footer */}
      <div
        className="absolute left-[225px] top-[711.5px] h-[14.5px] min-w-[74px] max-w-[150px] px-[11px] rounded-full inline-flex items-center justify-center z-20"
        style={{ background: 'linear-gradient(90deg, #C49A56 0%, #E6C274 100%)' }}
      >
        <span className="text-[8px] font-bold text-[#2B2C2B] uppercase tracking-[0.02em] leading-none truncate">
          {guideBadgeText}
        </span>
      </div>

      <div className="absolute left-[240px] top-[729px] w-[208px] text-[#ffffff] leading-tight truncate z-20">
        <span className="text-[14px] font-bold uppercase tracking-[0.01em]">{guideMain}</span>
        {guideSub && (
          <span className="text-[11.5px] font-normal text-[#f1f1f1] ml-[4px]">{guideSub}</span>
        )}
      </div>

      <div
        className="absolute left-[240px] w-[208px] flex items-center gap-[5px] text-[11.5px] font-bold leading-none z-20"
        style={{ top: saudiText && bdText ? '750px' : '755px' }}
      >
        <span className="text-[#39B54A] shrink-0">Contact:</span>
        {saudiText ? (
          <>
            <span className="text-[#ffffff] tabular-nums truncate">{saudiText}</span>
            <span className="w-[12px] h-[12px] rounded-full bg-[#0D8A4E] inline-flex items-center justify-center shrink-0 overflow-hidden p-[1.5px]">
              <img
                src={SAUDI_EMBLEM_URL}
                alt="Saudi"
                crossOrigin="anonymous"
                className="w-full h-full object-contain block"
              />
            </span>
          </>
        ) : bdText ? (
          <>
            <span className="text-[#ffffff] tabular-nums truncate">{bdText}</span>
            {renderBdAndWaBadges()}
          </>
        ) : null}
      </div>

      {saudiText && bdText && (
        <div className="absolute left-[292px] top-[767px] w-[156px] flex items-center gap-[5px] text-[11.5px] font-bold leading-none z-20">
          <span className="text-[#ffffff] tabular-nums truncate">{bdText}</span>
          {renderBdAndWaBadges()}
        </div>
      )}
    </>
  );
}

export const HajiIdCard: React.FC<HajiIdCardProps> = ({
  haji,
  hajiType = 'umrah',
  onSave,
  onClose,
  headlessExportJpg = false,
  onHeadlessExportDone
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const qrImageInputRef = useRef<HTMLInputElement>(null);
  const headlessTriggeredRef = useRef<string | null>(null);

  const [form, setForm] = useState<EditableCardState>(() =>
    buildInitialCardState(haji, hajiType, readSharedDefaults())
  );
  const [showEditor, setShowEditor] = useState<boolean>(true);
  const [printSize, setPrintSize] = useState<'standard' | 'large'>('standard');
  const [previewScale, setPreviewScale] = useState<number>(0.76);
  const [isExporting, setIsExporting] = useState<'jpg' | 'png' | 'pdf' | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [generatedQrUrl, setGeneratedQrUrl] = useState<string>('');

  // Sync state if user opens another pilgrim or profile User ID changes while modal is mounted
  useEffect(() => {
    setForm(buildInitialCardState(haji, hajiType, readSharedDefaults()));
  }, [haji.id, hajiType, haji.hajiUserId]);

  // Dynamically generate scannable VISA check QR code whenever the URL changes
  useEffect(() => {
    let cancelled = false;
    const raw = form.visaQrUrl.trim();
    if (!raw) {
      setGeneratedQrUrl('');
      return;
    }
    void generateVisaQrDataUrl(raw).then((dataUrl) => {
      if (!cancelled) {
        setGeneratedQrUrl(dataUrl || '');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [form.visaQrUrl]);

  // Toggle isolated print class on document.body (only for visible modal, not headless export)
  useEffect(() => {
    if (headlessExportJpg || typeof document === 'undefined') return;
    document.body.classList.add('has-haji-id-card-print');
    return () => {
      document.body.classList.remove('has-haji-id-card-print');
    };
  }, [headlessExportJpg]);

  // Keep the 550x800 ID card master proportionally scaled inside the preview pane
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateScale = () => {
      const availW = Math.max(260, el.clientWidth - 24);
      const maxCardW = showEditor ? 425 : 470;
      const targetW = Math.min(availW, maxCardW);
      setPreviewScale(Math.min(0.86, Math.max(0.48, targetW / 550)));
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showEditor]);

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice(null), 2600);
  };

  const updateField = <K extends keyof EditableCardState>(key: K, value: EditableCardState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const buildCardPayload = (state: EditableCardState): HajiIdCardData => ({
    userId: state.userId,
    pilgrimLabel: state.pilgrimLabel,
    fullName: state.fullName,
    nationality: state.nationality,
    passportNo: state.passportNo,
    visaNo: state.visaNo,
    visaQrUrl: state.visaQrUrl.trim(),
    visaQrImageUrl: state.visaQrImageUrl.trim(),
    travelPurpose: state.travelPurpose,
    visaBannerTitle: state.visaBannerTitle,
    visaBannerSubtitle: state.visaBannerSubtitle,
    guideTitle: state.guideTitle,
    guideName: state.guideName,
    saudiContact: state.saudiContact,
    bdContact: state.bdContact,
    photoUrl: state.photoUrl,
    photoSource: state.photoSource,
    photoZoom: state.photoZoom,
    photoPositionY: state.photoPositionY
  });

  const formRef = useRef<EditableCardState>(form);
  formRef.current = form;

  // Immediately persist photo/QR changes so they survive closing the modal or refreshing
  const persistCardPatch = (patch: Partial<EditableCardState>, notice: string) => {
    const next = { ...formRef.current, ...patch };
    formRef.current = next;
    setForm(next);
    onSave?.(haji.id, buildCardPayload(next));
    flashNotice(notice);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      const saveCardPhoto = (photoDataUrl: string) => {
        persistCardPatch(
          { photoUrl: photoDataUrl, photoSource: 'id_card' },
          'নতুন ছবি প্রোফাইল ফটো হিসেবে স্থায়ীভাবে সংরক্ষিত হয়েছে'
        );
      };
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 420;
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            saveCardPhoto(rawDataUrl);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          saveCardPhoto(canvas.toDataURL('image/jpeg', 0.78));
        } catch {
          saveCardPhoto(rawDataUrl);
        }
      };
      img.onerror = () => saveCardPhoto(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      const saveQrPhoto = (qrDataUrl: string) => {
        persistCardPatch(
          { visaQrImageUrl: qrDataUrl },
          'QR কোড ছবি স্থায়ীভাবে সংরক্ষিত হয়েছে'
        );
      };
      // Preserve SVGs and already-compact images untouched so QR modules stay razor-sharp
      if (file.type === 'image/svg+xml' || rawDataUrl.length <= 90000) {
        saveQrPhoto(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 480;
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            saveQrPhoto(rawDataUrl);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const pngUrl = canvas.toDataURL('image/png');
          // Keep whichever is smaller while staying crisp and scannable
          saveQrPhoto(pngUrl.length <= 115000 ? pngUrl : canvas.toDataURL('image/jpeg', 0.9));
        } catch {
          saveQrPhoto(rawDataUrl);
        }
      };
      img.onerror = () => saveQrPhoto(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCard = () => {
    onSave?.(haji.id, buildCardPayload(form));
    flashNotice('আইডি কার্ডের পরিবর্তন সংরক্ষিত হয়েছে');
  };

  const handleSaveSharedDefaults = () => {
    try {
      const nextDefaults: SharedGuideDefaults = {
        guideName: form.guideName.trim() || BASE_SHARED_DEFAULTS.guideName,
        saudiContact: form.saudiContact.trim() || BASE_SHARED_DEFAULTS.saudiContact,
        bdContact: form.bdContact.trim() || BASE_SHARED_DEFAULTS.bdContact,
        pilgrimLabel: form.pilgrimLabel.trim() || BASE_SHARED_DEFAULTS.pilgrimLabel,
        nationality: form.nationality.trim() || BASE_SHARED_DEFAULTS.nationality
      };
      localStorage.setItem(ID_CARD_DEFAULTS_STORAGE_KEY, JSON.stringify(nextDefaults));
      flashNotice('গাইড ও যোগাযোগ নম্বর সকল নতুন কার্ডের ডিফল্ট হিসেবে সেট হয়েছে');
    } catch {
      flashNotice('ডিফল্ট সংরক্ষণ করা যায়নি');
    }
  };

  const handleResetToOriginal = () => {
    const isUmrah = hajiType === 'umrah';
    const rawName = haji.nameEn || haji.englishName || haji.name || haji.nameBn || '';
    setForm({
      userId: String(haji.hajiUserId || haji.registrationRef || '').trim().toUpperCase(),
      pilgrimLabel: BASE_SHARED_DEFAULTS.pilgrimLabel,
      fullName: rawName.trim().toUpperCase(),
      nationality: BASE_SHARED_DEFAULTS.nationality,
      passportNo: haji.passportNo || haji.passportOrNid || '',
      visaNo: haji.visaNo || '',
      visaQrUrl: '',
      visaQrImageUrl: '',
      travelPurpose: isUmrah ? 'UMRAH' : 'HAJJ',
      visaBannerTitle: 'For VISA Inquiry',
      visaBannerSubtitle: 'Scan the QR Code',
      guideTitle: isUmrah ? 'UMRAH GUIDE:' : 'HAJJ GUIDE:',
      guideName: BASE_SHARED_DEFAULTS.guideName,
      saudiContact: BASE_SHARED_DEFAULTS.saudiContact,
      bdContact: BASE_SHARED_DEFAULTS.bdContact,
      photoUrl: haji.photoUrl || haji.pilgrimPhoto || '',
      photoZoom: 100,
      photoPositionY: 50
    });
    flashNotice('মূল হাজীর তথ্য ও ডিফল্ট ফরম্যাটে রিসেট হয়েছে');
  };

  const captureCardCanvas = async (): Promise<HTMLCanvasElement | null> => {
    return renderIdCardToCanvas(form, 3);
  };

  const getSafeFileSlug = () => {
    const raw = (form.fullName || haji.registrationRef || haji.id || 'pilgrim')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return raw || haji.id;
  };

  const triggerCanvasFileDownload = async (
    canvas: HTMLCanvasElement,
    mimeType: 'image/jpeg' | 'image/png',
    fileName: string,
    quality = 0.96
  ) => {
    const blob = await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((b) => resolve(b), mimeType, quality);
      } catch {
        resolve(null);
      }
    });

    const link = document.createElement('a');
    link.download = fileName;
    if (blob) {
      const objectUrl = URL.createObjectURL(blob);
      link.href = objectUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } else {
      link.href = canvas.toDataURL(mimeType, quality);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const handleDownloadJpg = async (): Promise<{ ok: boolean; fileName?: string }> => {
    setIsExporting('jpg');
    try {
      const captured = await captureCardCanvas();
      if (!captured) return { ok: false };

      // Composite onto an opaque solid-white canvas so JPEG has zero transparency artifacts
      const jpgCanvas = document.createElement('canvas');
      jpgCanvas.width = captured.width;
      jpgCanvas.height = captured.height;
      const ctx = jpgCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, jpgCanvas.width, jpgCanvas.height);
        ctx.drawImage(captured, 0, 0);
      }

      const fileName = `muttaqi-id-card-${getSafeFileSlug()}.jpg`;
      await triggerCanvasFileDownload(ctx ? jpgCanvas : captured, 'image/jpeg', fileName, 0.96);
      if (!headlessExportJpg) {
        flashNotice('আইডি কার্ডটি JPG আকারে ডাউনলোড হয়েছে');
      }
      return { ok: true, fileName };
    } catch (err) {
      console.error('Haji ID Card JPG export error:', err);
      if (!headlessExportJpg) {
        flashNotice('JPG ডাউনলোড করতে সমস্যা হয়েছে — আবার চেষ্টা করুন');
      }
      return { ok: false };
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadPng = async () => {
    setIsExporting('png');
    try {
      const canvas = await captureCardCanvas();
      if (!canvas) return;
      const fileName = `muttaqi-id-card-${getSafeFileSlug()}.png`;
      await triggerCanvasFileDownload(canvas, 'image/png', fileName, 1.0);
      flashNotice('আইডি কার্ডটি PNG আকারে ডাউনলোড হয়েছে');
    } catch (err) {
      console.error('Haji ID Card PNG export error:', err);
      flashNotice('PNG ডাউনলোড করতে সমস্যা হয়েছে — আবার চেষ্টা করুন');
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadPdf = async () => {
    setIsExporting('pdf');
    try {
      const canvas = await captureCardCanvas();
      if (!canvas) return;
      const imgData = canvas.toDataURL('image/png', 1.0);
      if (printSize === 'standard') {
        // Standard physical Hajj/Umrah lanyard ID card: 95mm x 138.18mm centered on A4
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const cardW = 95;
        const cardH = (800 / 550) * cardW; // 138.18mm
        const x = (210 - cardW) / 2;
        const y = 25.4; // 1 inch top margin
        pdf.addImage(imgData, 'PNG', x, y, cardW, cardH, undefined, 'FAST');
        pdf.save(`muttaqi-id-card-${getSafeFileSlug()}.pdf`);
      } else {
        // Large A4 presentation print with 1-inch margin
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const cardW = 148;
        const cardH = (800 / 550) * cardW; // 215.27mm
        const x = (210 - cardW) / 2;
        const y = (297 - cardH) / 2;
        pdf.addImage(imgData, 'PNG', x, y, cardW, cardH, undefined, 'FAST');
        pdf.save(`muttaqi-id-card-a4-${getSafeFileSlug()}.pdf`);
      }
      flashNotice('আইডি কার্ডটি PDF আকারে ডাউনলোড হয়েছে');
    } catch (err) {
      console.error('Haji ID Card PDF export error:', err);
      flashNotice('PDF ডাউনলোড করতে সমস্যা হয়েছে — আবার চেষ্টা করুন');
    } finally {
      setIsExporting(null);
    }
  };

  // Automatic 1-click headless JPG download when invoked directly from the Haji List
  useEffect(() => {
    if (!headlessExportJpg) return;
    if (headlessTriggeredRef.current === haji.id) return;
    headlessTriggeredRef.current = haji.id;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      const result = await handleDownloadJpg();
      if (!cancelled) {
        onHeadlessExportDone?.(result.ok, result.fileName);
        onClose();
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [headlessExportJpg, haji.id]);

  const handlePrint = () => {
    window.print();
  };

  const scaledWidth = Math.round(550 * previewScale);
  const scaledHeight = Math.round(800 * previewScale);

  const modalContent = (
    <div
      className={`haji-id-card-print-overlay fixed inset-0 z-[80] flex items-center justify-center bg-black/75 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto ${
        printSize === 'standard' ? 'haji-id-card-print-standard' : 'haji-id-card-print-large'
      }`}
    >
      <div className="haji-id-card-modal-shell bg-white rounded-2xl w-full max-w-6xl max-h-[95vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden">
        {/* Modal Header (Hidden in Print) */}
        <div className="print:hidden px-4 sm:px-6 py-3.5 bg-[#0f2922] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-[#DCB473] leading-tight">
              হাজী আইডি কার্ড তৈরি ও সম্পাদনা
            </h3>
            <p className="text-xs text-emerald-100/80 truncate mt-0.5">
              {haji.nameBn || haji.name} · {hajiType === 'umrah' ? 'ওমরাহ্ হজ' : 'মূল হজ'} · রেফারেন্স: {haji.registrationRef || haji.id}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowEditor((prev) => !prev)}
              className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showEditor
                  ? 'bg-[#DCB473] text-[#0f2922]'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{showEditor ? 'এডিট প্যানেল লুকান' : 'এডিট করুন'}</span>
            </button>

            {onSave && (
              <button
                type="button"
                onClick={handleSaveCard}
                className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>সংরক্ষণ করুন</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                void handleDownloadJpg();
              }}
              disabled={isExporting !== null}
              className="px-3.5 py-2 bg-[#DCB473]/20 hover:bg-[#DCB473]/35 border border-[#DCB473]/70 disabled:opacity-60 text-[#F0D59E] rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="উচ্চমানের JPG ছবি হিসেবে ডাউনলোড করুন"
            >
              <ImageDown className="w-3.5 h-3.5 text-[#DCB473]" />
              <span>{isExporting === 'jpg' ? 'JPG তৈরি হচ্ছে...' : 'JPG ডাউনলোড'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={isExporting !== null}
              className="px-3 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-60 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ImageDown className="w-3.5 h-3.5 text-[#DCB473]" />
              <span>{isExporting === 'png' ? 'তৈরি হচ্ছে...' : 'PNG'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExporting !== null}
              className="px-3 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-60 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#DCB473]" />
              <span>{isExporting === 'pdf' ? 'তৈরি হচ্ছে...' : 'PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 bg-[#DCB473] hover:bg-[#e7c488] text-[#0f2922] rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>প্রিন্ট করুন</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-emerald-100/75 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Save confirmation banner */}
        {savedNotice && (
          <div className="print:hidden px-5 py-2 bg-emerald-50 border-b border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2 shrink-0">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        {/* Workspace Body: Left Live ID Card Preview + Right Editor Controls */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* LEFT: LIVE ID CARD PREVIEW STAGE */}
          <div
            ref={previewContainerRef}
            className="haji-id-card-preview-stage flex-1 bg-stone-100/90 p-4 sm:p-6 overflow-y-auto flex flex-col items-center justify-start gap-4"
          >
            {/* Print Size Segmented Control */}
            <div className="print:hidden flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-stone-500 font-medium">প্রিন্ট / PDF সাইজ:</span>
              <div className="inline-flex items-center gap-1 p-1 bg-white border border-stone-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPrintSize('standard')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    printSize === 'standard'
                      ? 'bg-[#0f2922] text-[#DCB473]'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  স্ট্যান্ডার্ড আইডি (৯.৫ × ১৩.৮ সে.মি.)
                </button>
                <button
                  type="button"
                  onClick={() => setPrintSize('large')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    printSize === 'large'
                      ? 'bg-[#0f2922] text-[#DCB473]'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  বড় A4 প্রিন্ট
                </button>
              </div>
            </div>

            {/* Exact-Ratio Scaled Frame Holding the Canonical 550x800 ID Card */}
            <div
              className="haji-id-card-scale-frame relative shrink-0 shadow-[0_18px_45px_rgba(15,41,34,0.22)] bg-[#ffffff]"
              style={{
                width: `${scaledWidth}px`,
                height: `${scaledHeight}px`
              }}
            >
              {/* CANONICAL 550 x 800 ID CARD CANVAS (Exact 1:2 Replica of 1100 x 1600 Reference) */}
              <div
                ref={cardRef}
                data-haji-id-canvas="true"
                className="haji-id-card-canvas font-id-card relative bg-[#ffffff] overflow-hidden select-none"
                style={{
                  width: '550px',
                  height: '800px',
                  transform: `scale(${previewScale})`,
                  transformOrigin: 'top left'
                }}
              >
                <CanonicalIdCardInner
                  form={form}
                  qrImageSrc={form.visaQrImageUrl.trim() || generatedQrUrl || ''}
                />
              </div>
            </div>

            <p className="print:hidden text-[11px] text-stone-500 text-center max-w-md">
              ডানপাশে ভিসা চেক QR লিংক অথবা QR কোডের ছবি আপলোড করলেই কার্ডে QR কোড দেখাবে। কোনো লিংক বা ছবি না দিলে QR কোডের জায়গা ফাঁকা থাকবে।
            </p>
          </div>

          {/* RIGHT: LIVE EDITOR SIDEBAR (Hidden in Print) */}
          {showEditor && (
            <aside className="print:hidden w-full lg:w-[370px] xl:w-[395px] border-t lg:border-t-0 lg:border-l border-stone-200 bg-white overflow-y-auto p-4 sm:p-5 space-y-5 shrink-0">
              {/* Section 1: Photo & Name */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#0f2922]">১. হাজীর ছবি ও নাম</h4>
                  <button
                    type="button"
                    onClick={handleResetToOriginal}
                    className="text-[11px] font-semibold text-stone-500 hover:text-stone-800 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>ডিফল্ট রিসেট</span>
                  </button>
                </div>

                {/* Photo upload & positioning */}
                <div className="flex items-center gap-3 p-2.5 bg-stone-50 border border-stone-200 rounded-xl">
                  <div className="w-12 h-16 rounded-lg border border-stone-300 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                    {form.photoUrl ? (
                      <img
                        src={form.photoUrl}
                        alt="Preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-5 h-5 text-stone-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="w-full px-3 py-1.5 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg text-xs font-bold text-stone-800 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#0f2922]" />
                      <span>{form.photoUrl ? 'ছবি পরিবর্তন করুন' : 'হাজীর ছবি আপলোড করুন'}</span>
                    </button>
                    {form.photoUrl && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <div className="block">
                          <div className="flex items-center justify-between text-[10px] text-stone-600 font-semibold mb-1">
                            <span>জুম ({form.photoZoom}%)</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => updateField('photoZoom', Math.max(40, form.photoZoom - 5))}
                                className="w-5 h-5 rounded bg-white border border-stone-300 hover:bg-stone-100 text-stone-700 font-bold leading-none flex items-center justify-center cursor-pointer"
                                aria-label="জুম কমান"
                              >
                                −
                              </button>
                              <button
                                type="button"
                                onClick={() => updateField('photoZoom', Math.min(180, form.photoZoom + 5))}
                                className="w-5 h-5 rounded bg-white border border-stone-300 hover:bg-stone-100 text-stone-700 font-bold leading-none flex items-center justify-center cursor-pointer"
                                aria-label="জুম বাড়ান"
                              >
                                +
                              </button>
                            </div>
                          </div>
                          <input
                            type="range"
                            min={40}
                            max={180}
                            step={1}
                            value={form.photoZoom}
                            onChange={(e) => updateField('photoZoom', Number(e.target.value))}
                            className="w-full accent-[#0f2922] h-6 cursor-pointer touch-none"
                          />
                        </div>
                        <div className="block">
                          <div className="flex items-center justify-between text-[10px] text-stone-600 font-semibold mb-1">
                            <span>উপর-নিচ ({form.photoPositionY}%)</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => updateField('photoPositionY', Math.max(0, form.photoPositionY - 5))}
                                className="w-5 h-5 rounded bg-white border border-stone-300 hover:bg-stone-100 text-stone-700 font-bold leading-none flex items-center justify-center cursor-pointer"
                                aria-label="ছবি নিচে নামান"
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                onClick={() => updateField('photoPositionY', Math.min(100, form.photoPositionY + 5))}
                                className="w-5 h-5 rounded bg-white border border-stone-300 hover:bg-stone-100 text-stone-700 font-bold leading-none flex items-center justify-center cursor-pointer"
                                aria-label="ছবি উপরে তুলুন"
                              >
                                ↑
                              </button>
                            </div>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={form.photoPositionY}
                            onChange={(e) => updateField('photoPositionY', Number(e.target.value))}
                            className="w-full accent-[#0f2922] h-6 cursor-pointer touch-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">
                    হাজীর নাম (ইংরেজি — ২ লাইন করতে Enter চাপুন)
                  </label>
                  <textarea
                    rows={2}
                    value={form.fullName}
                    onChange={(e) => updateField('fullName', e.target.value.toUpperCase())}
                    placeholder="MD SAHADAT HOSSAIN KHANDAKAR"
                    className="w-full px-3 py-2 text-xs font-semibold uppercase rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65] resize-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">
                    হাজী আইডি / কোড (যেমন: MUP261201)
                  </label>
                  <input
                    type="text"
                    value={form.userId}
                    onChange={(e) => updateField('userId', e.target.value.toUpperCase())}
                    placeholder="MUP261201"
                    className="w-full px-3 py-1.5 text-xs font-mono font-bold uppercase rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#b88e4a]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">
                    পতাকার পাশের লেখা
                  </label>
                  <textarea
                    rows={2}
                    value={form.pilgrimLabel}
                    onChange={(e) => updateField('pilgrimLabel', e.target.value.toUpperCase())}
                    className="w-full px-3 py-1.5 text-xs font-semibold uppercase rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#b88e4a] resize-none"
                  />
                </div>
              </div>

              {/* Section 2: Passport & Visa Info */}
              <div className="pt-4 border-t border-stone-100 space-y-3">
                <h4 className="text-xs font-bold text-[#0f2922]">২. পাসপোর্ট ও ভিসা তথ্য</h4>

                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      Nationality (জাতীয়তা)
                    </label>
                    <input
                      type="text"
                      value={form.nationality}
                      onChange={(e) => updateField('nationality', e.target.value)}
                      placeholder="Bangladeshi"
                      className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">
                        Passport No
                      </label>
                      <input
                        type="text"
                        value={form.passportNo}
                        onChange={(e) => updateField('passportNo', e.target.value.toUpperCase())}
                        placeholder="A12345678"
                        className="w-full px-3 py-2 text-xs font-mono font-semibold rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">
                        Visa No
                      </label>
                      <input
                        type="text"
                        value={form.visaNo}
                        onChange={(e) => updateField('visaNo', e.target.value)}
                        placeholder="123456789"
                        className="w-full px-3 py-2 text-xs font-mono font-semibold rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65]"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-stone-600">
                        ভিসা চেক QR লিংক (VISA Check URL)
                      </label>
                      {isValidHttpUrl(form.visaQrUrl) && (
                        <a
                          href={form.visaQrUrl.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] font-bold text-[#1d6e65] hover:text-[#0f2922] inline-flex items-center gap-1"
                        >
                          <span>লিংক দেখুন</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <QrCode className="w-3.5 h-3.5 text-[#1d6e65] absolute left-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={form.visaQrUrl}
                        onChange={(e) => updateField('visaQrUrl', e.target.value)}
                        placeholder="https://visa.mofa.gov.sa/..."
                        className={`w-full pl-8 py-2 text-xs font-medium rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65] ${
                          form.visaQrUrl ? 'pr-8' : 'pr-3'
                        }`}
                      />
                      {form.visaQrUrl && (
                        <button
                          type="button"
                          onClick={() => updateField('visaQrUrl', '')}
                          className="p-1 text-stone-400 hover:text-stone-700 absolute right-1.5 cursor-pointer"
                          aria-label="QR লিংক মুছুন"
                          title="QR লিংক মুছুন"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="mt-2 space-y-2">
                      <input
                        ref={qrImageInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleQrImageUpload}
                        className="hidden"
                      />
                      {form.visaQrImageUrl ? (
                        <div className="flex items-center gap-2.5 p-2 bg-emerald-50/70 border border-emerald-200 rounded-lg">
                          <div className="w-10 h-10 rounded-md bg-white border border-emerald-200 p-1 shrink-0 flex items-center justify-center overflow-hidden">
                            <img
                              src={form.visaQrImageUrl}
                              alt="Uploaded QR"
                              className="w-full h-full object-contain block"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-bold text-emerald-950 leading-tight">
                              আপলোডকৃত QR ছবি যুক্ত আছে
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <button
                                type="button"
                                onClick={() => qrImageInputRef.current?.click()}
                                className="text-[10px] font-bold text-[#1d6e65] hover:text-[#0f2922] cursor-pointer"
                              >
                                পরিবর্তন করুন
                              </button>
                              <span className="text-stone-300">·</span>
                              <button
                                type="button"
                                onClick={() => persistCardPatch({ visaQrImageUrl: '' }, 'QR কোড ছবি সরানো হয়েছে')}
                                className="text-[10px] font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
                              >
                                ছবি মুছুন
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => qrImageInputRef.current?.click()}
                          className="w-full px-3 py-2 bg-stone-50 hover:bg-stone-100 border border-dashed border-stone-300 rounded-lg text-[11px] font-bold text-[#0f2922] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-[#1d6e65]" />
                          <span>অথবা QR কোড ছবি আপলোড করুন</span>
                        </button>
                      )}
                      <p className="text-[10px] text-stone-500">
                        {form.visaQrImageUrl
                          ? 'কার্ডে আপলোডকৃত QR ছবি প্রদর্শিত হচ্ছে। ছবি মুছে দিলে লিংকের QR দেখাবে।'
                          : 'লিংক অথবা QR ছবি না দেওয়া পর্যন্ত কার্ডে QR কোডের জায়গা ফাঁকা থাকবে।'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Travel Purpose & Visa QR */}
              <div className="pt-4 border-t border-stone-100 space-y-2.5">
                <h4 className="text-xs font-bold text-[#0f2922]">৩. ভ্রমণের উদ্দেশ্য ও ভিসা ব্যানার</h4>

                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">
                    Travel Purpose
                  </label>
                  <input
                    type="text"
                    value={form.travelPurpose}
                    onChange={(e) => updateField('travelPurpose', e.target.value)}
                    placeholder="Travel Purposes Holy Umrah"
                    className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      ব্যানার শিরোনাম
                    </label>
                    <input
                      type="text"
                      value={form.visaBannerTitle}
                      onChange={(e) => updateField('visaBannerTitle', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      ব্যানার সাব-টেক্সট
                    </label>
                    <input
                      type="text"
                      value={form.visaBannerSubtitle}
                      onChange={(e) => updateField('visaBannerSubtitle', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65]"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2.5 p-2.5 bg-emerald-50/70 border border-emerald-200/80 rounded-lg text-[11px] text-emerald-950">
                  <QrCode className="w-4 h-4 text-[#1e7265] shrink-0" />
                  <span>
                    {form.visaQrImageUrl.trim()
                      ? 'আপলোডকৃত ভিসা QR ছবিটি এই হাজীর আইডি কার্ডে যুক্ত হয়েছে।'
                      : form.visaQrUrl.trim()
                      ? 'প্রদত্ত ভিসা চেক লিংক থেকে এই হাজীর জন্য স্ক্যানযোগ্য QR কোড যুক্ত হয়েছে।'
                      : 'কোনো ভিসা চেক QR লিংক বা ছবি দেওয়া হয়নি — তাই কার্ডে QR কোডের জায়গাটি ফাঁকা থাকবে।'}
                  </span>
                </div>
              </div>

              {/* Section 4: Guide & Contact */}
              <div className="pt-4 border-t border-stone-100 space-y-2.5">
                <h4 className="text-xs font-bold text-[#0f2922]">৪. গাইড ও যোগাযোগ নম্বর</h4>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      গাইড শিরোনাম (লাল)
                    </label>
                    <input
                      type="text"
                      value={form.guideTitle}
                      onChange={(e) => updateField('guideTitle', e.target.value)}
                      placeholder="Umrah Guide"
                      className="w-full px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      গাইডের নাম
                    </label>
                    <input
                      type="text"
                      value={form.guideName}
                      onChange={(e) => updateField('guideName', e.target.value.toUpperCase())}
                      placeholder="MD RAJU MIA"
                      className="w-full px-2.5 py-1.5 text-xs font-semibold uppercase rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      সৌদি নম্বর (Contact)
                    </label>
                    <input
                      type="text"
                      value={form.saudiContact}
                      onChange={(e) => updateField('saudiContact', e.target.value)}
                      placeholder="+966 56 521 3812"
                      className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      বাংলাদেশ WhatsApp নম্বর
                    </label>
                    <input
                      type="text"
                      value={form.bdContact}
                      onChange={(e) => updateField('bdContact', e.target.value)}
                      placeholder="+88 01746 900 513"
                      className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-[#1d6e65]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSaveSharedDefaults}
                  className="w-full mt-1 px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-lg text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#b88e44]" />
                  <span>এই গাইড ও নম্বর সকল নতুন কার্ডের ডিফল্ট করুন</span>
                </button>
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;

  if (headlessExportJpg) {
    return createPortal(
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-9999px',
          top: '0px',
          width: '550px',
          height: '800px',
          overflow: 'hidden',
          pointerEvents: 'none',
          backgroundColor: '#ffffff',
          zIndex: -1
        }}
      >
        <div
          ref={cardRef}
          data-haji-id-canvas="true"
          className="haji-id-card-canvas font-id-card relative bg-[#ffffff] overflow-hidden select-none"
          style={{ width: '550px', height: '800px' }}
        >
          <CanonicalIdCardInner
            form={form}
            qrImageSrc={form.visaQrImageUrl.trim() || generatedQrUrl || ''}
          />
        </div>
      </div>,
      document.body
    );
  }

  return createPortal(modalContent, document.body);
};

export interface BulkHajiIdCardA4Item {
  haji: InquiryItem;
  hajiType: 'hajj' | 'umrah';
}

interface BulkHajiIdCardA4ExporterProps {
  items: BulkHajiIdCardA4Item[];
  titleLabel?: string;
  fileSlug?: string;
  onDone: (result: { ok: boolean; cancelled?: boolean; count: number; pages: number; fileName?: string }) => void;
}

export const BulkHajiIdCardA4Exporter: React.FC<BulkHajiIdCardA4ExporterProps> = ({
  items,
  titleLabel,
  fileSlug = 'all-hajis',
  onDone
}) => {
  const cancelledRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const [currentIndex, setCurrentIndex] = useState(0);

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / 4));
  const currentItem = items[Math.min(currentIndex, Math.max(0, total - 1))] || null;

  useEffect(() => {
    if (total === 0) {
      onDoneRef.current({ ok: false, count: 0, pages: 0 });
      return;
    }

    let unmounted = false;
    cancelledRef.current = false;

    const runExport = async () => {
      try {
        const sharedDefaults = readSharedDefaults();
        const assetCache = new Map<string, HTMLImageElement | null>();
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

        // 2x2 grid on A4 Portrait (210mm x 297mm) with balanced margins & cutting borders
        const cardW = 92;
        const cardH = (800 / 550) * cardW; // 133.82mm
        const gapX = 8;
        const gapY = 8;
        const marginX = (210 - (cardW * 2 + gapX)) / 2; // 9mm
        const marginY = (297 - (cardH * 2 + gapY)) / 2; // 10.68mm

        for (let i = 0; i < total; i++) {
          if (unmounted || cancelledRef.current) return;
          setCurrentIndex(i);
          // Yield to paint progress bar smoothly
          await new Promise((r) => window.setTimeout(r, 15));
          if (unmounted || cancelledRef.current) return;

          const item = items[i];
          const form = buildInitialCardState(item.haji, item.hajiType, sharedDefaults);
          const cardCanvas = await renderIdCardToCanvas(form, 2.2, assetCache);
          if (unmounted || cancelledRef.current) return;

          const imgData = cardCanvas.toDataURL('image/jpeg', 0.92);

          const slotOnPage = i % 4;
          if (i > 0 && slotOnPage === 0) {
            pdf.addPage('a4', 'portrait');
          }

          const col = slotOnPage % 2;
          const row = Math.floor(slotOnPage / 2);
          const x = marginX + col * (cardW + gapX);
          const y = marginY + row * (cardH + gapY);

          pdf.addImage(imgData, 'JPEG', x, y, cardW, cardH, undefined, 'FAST');
          pdf.setDrawColor(195, 202, 200);
          pdf.setLineWidth(0.2);
          pdf.rect(x, y, cardW, cardH);
        }

        if (unmounted || cancelledRef.current) return;

        const safeSlug =
          fileSlug
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'hajis';
        const dateTag = new Date().toISOString().slice(0, 10);
        const fileName = `muttaqi-id-cards-a4-${safeSlug}-${dateTag}.pdf`;
        pdf.save(fileName);
        onDoneRef.current({ ok: true, count: total, pages: totalPages, fileName });
      } catch (err) {
        console.error('Bulk A4 ID Card export error:', err);
        if (!unmounted && !cancelledRef.current) {
          onDoneRef.current({ ok: false, count: currentIndex, pages: totalPages });
        }
      }
    };

    runExport();

    return () => {
      unmounted = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, fileSlug, total, totalPages]);

  const handleCancel = () => {
    cancelledRef.current = true;
    onDoneRef.current({ ok: false, cancelled: true, count: currentIndex, pages: totalPages });
  };

  if (typeof document === 'undefined' || !currentItem) return null;

  const progressPct = Math.round(((currentIndex + 1) / Math.max(1, total)) * 100);
  const currentName =
    currentItem.haji.nameBn || currentItem.haji.nameEn || currentItem.haji.name || '';

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border-2 border-[#DCB473]/60 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#0f2922] text-[#DCB473] flex items-center justify-center shrink-0">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
          <div className="min-w-0">
            <h4 className="text-base font-extrabold text-[#0f2922]">
              A4 আইডি কার্ড PDF তৈরি হচ্ছে...
            </h4>
            <p className="text-xs text-stone-500 truncate">
              {titleLabel ? `${titleLabel} · ` : ''}প্রতি A4 পেজে ৪টি কার্ড (মোট {totalPages} পেজ)
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-[#0f2922]">
            <span className="truncate pr-2">{currentName}</span>
            <span className="tabular-nums shrink-0">
              {currentIndex + 1} / {total} ({progressPct}%)
            </span>
          </div>
          <div className="w-full h-2.5 bg-stone-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#0f2922] to-[#1d6e65] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={handleCancel}
            className="px-4 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold transition-colors cursor-pointer"
          >
            বাতিল করুন
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
