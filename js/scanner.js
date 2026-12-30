/* =========================================================
   scanner.js — Camera & Image ISBN Barcode Scanner
   ========================================================= */
import { normalizeIsbn, isbnVariants } from './search-engine.js';

/**
 * Validates and normalizes a raw barcode, OCR, or decoder string into a canonical ISBN.
 * Prefers ISBN-13 when a paired ISBN-10/13 variant exists; returns '' if invalid.
 */
export function extractValidIsbn(rawCode) {
  const clean = normalizeIsbn(rawCode);
  if (!clean) return '';

  const variants = isbnVariants(clean);
  if (variants.length === 0) return '';

  return variants.find((v) => v.length === 13) || variants[0];
}

/**
 * Wraps scanner / image-decode callbacks so partial reads, non-book EANs,
 * and rapid duplicate camera frames never trigger bad lookups.
 */
export function createGuardedIsbnCallback(onDetected, { debounceMs = 1200, onRejected = null } = {}) {
  let lastCode = '';
  let lastTime = 0;

  return (rawCode) => {
    const validIsbn = extractValidIsbn(rawCode);
    if (!validIsbn) {
      onRejected?.(rawCode);
      return;
    }

    const now = Date.now();
    if (validIsbn === lastCode && now - lastTime < debounceMs) {
      return;
    }

    lastCode = validIsbn;
    lastTime = now;
    onDetected(validIsbn);
  };
}

/**
 * Normalizes raw decoder outputs from BarcodeDetector, ZXing, or plain strings.
 */
export function readScannerText(result) {
  if (!result) return '';
  if (typeof result === 'string') return result;
  if (typeof result.rawValue === 'string') return result.rawValue;
  if (typeof result.getText === 'function') return result.getText();
  if (typeof result.text === 'string') return result.text;
  return '';
}

function getBarcodeDetectorConstructor() {
  if (typeof window !== 'undefined' && typeof window.BarcodeDetector === 'function') {
    return window.BarcodeDetector;
  }
  return null;
}

function getZxingReader() {
  if (typeof window === 'undefined' || !window.ZXing) return null;
  const ZXing = window.ZXing;
  if (typeof ZXing.BrowserMultiFormatReader === 'function') {
    return new ZXing.BrowserMultiFormatReader();
  }
  return null;
}

export class IsbnScanner {
  constructor() {
    this.stream = null;
    this.videoEl = null;
    this.rafId = null;
    this.zxingReader = null;
    this.active = false;
  }

  static isSupported() {
    return Boolean(
      navigator?.mediaDevices?.getUserMedia ||
      getBarcodeDetectorConstructor() ||
      getZxingReader()
    );
  }

  async start(viewport, onDetected, onStatus) {
    this.stop();

    if (!viewport) {
      throw new Error('Scanner viewport element was not found.');
    }
    if (!navigator?.mediaDevices?.getUserMedia) {
      throw new Error('Camera access is not supported in this browser.');
    }

    this.active = true;
    onStatus?.('Requesting camera permission…', 'info');

    const guardedOnDetected = createGuardedIsbnCallback(
      (isbn) => {
        this.stop();
        onDetected(isbn);
      },
      {
        debounceMs: 1200,
        onRejected: (raw) => {
          const text = readScannerText(raw).trim();
          if (text) {
            onStatus?.(`Ignored non-ISBN code (${text}). Point at book barcode.`, 'info');
          }
        }
      }
    );

    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      },
      audio: false
    });

    if (!this.active) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    this.stream = stream;

    const video = document.createElement('video');
    video.setAttribute('playsinline', 'true');
    video.muted = true;
    video.autoplay = true;
    video.srcObject = stream;
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'cover';

    viewport.innerHTML = '';
    viewport.appendChild(video);
    this.videoEl = video;

    await video.play();
    onStatus?.('Point camera at ISBN-10 or ISBN-13 barcode…', 'info');

    const BarcodeDetectorCtor = getBarcodeDetectorConstructor();
    if (BarcodeDetectorCtor) {
      let detector = null;
      try {
        detector = new BarcodeDetectorCtor({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39']
        });
      } catch {
        detector = new BarcodeDetectorCtor();
      }

      const tick = async () => {
        if (!this.active || !this.videoEl) return;
        try {
          if (this.videoEl.readyState >= 2) {
            const barcodes = await detector.detect(this.videoEl);
            for (const barcode of barcodes || []) {
              guardedOnDetected(readScannerText(barcode));
              if (!this.active) return;
            }
          }
        } catch {
          // Transient frame decode errors are expected while focusing
        }
        if (this.active) {
          this.rafId = requestAnimationFrame(tick);
        }
      };

      this.rafId = requestAnimationFrame(tick);
      return;
    }

    const zxing = getZxingReader();
    if (zxing && typeof zxing.decodeFromVideoElementContinuously === 'function') {
      this.zxingReader = zxing;
      zxing.decodeFromVideoElementContinuously(video, (result, err) => {
        if (!this.active) return;
        if (result) {
          guardedOnDetected(readScannerText(result));
        } else if (err && err.name !== 'NotFoundException') {
          // Ignore per-frame NotFoundException noise
        }
      });
      return;
    }

    onStatus?.('Live barcode decoder unavailable here. Upload a barcode photo below.', 'error');
  }

  async scanImageFile(file) {
    if (!file) {
      throw new Error('Please choose an image file containing an ISBN barcode.');
    }

    let rawText = '';

    // 1. Native BarcodeDetector path
    const BarcodeDetectorCtor = getBarcodeDetectorConstructor();
    if (BarcodeDetectorCtor && typeof createImageBitmap === 'function') {
      let bitmap = null;
      try {
        bitmap = await createImageBitmap(file);
        let detector = null;
        try {
          detector = new BarcodeDetectorCtor({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39']
          });
        } catch {
          detector = new BarcodeDetectorCtor();
        }
        const barcodes = await detector.detect(bitmap);
        for (const barcode of barcodes || []) {
          const candidate = readScannerText(barcode);
          if (extractValidIsbn(candidate)) {
            rawText = candidate;
            break;
          }
          if (!rawText && candidate) rawText = candidate;
        }
      } catch {
        // Fall through to ZXing if available
      } finally {
        bitmap?.close?.();
      }
    }

    // 2. Optional ZXing fallback path
    if (!extractValidIsbn(rawText)) {
      const zxing = getZxingReader();
      if (zxing && typeof zxing.decodeFromImageUrl === 'function') {
        const objectUrl = URL.createObjectURL(file);
        try {
          const zxingResult = await zxing.decodeFromImageUrl(objectUrl);
          const candidate = readScannerText(zxingResult);
          if (candidate) rawText = candidate;
        } catch {
          // Ignore decode failure; validated below
        } finally {
          URL.revokeObjectURL(objectUrl);
          try {
            zxing.reset?.();
          } catch {
            // ignore
          }
        }
      }
    }

    const validIsbn = extractValidIsbn(rawText);
    if (!validIsbn) {
      throw new Error('Could not detect a valid ISBN-10 or ISBN-13 barcode in that image.');
    }
    return validIsbn;
  }

  stop() {
    this.active = false;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (this.zxingReader) {
      try {
        this.zxingReader.reset?.();
      } catch {
        // ignore
      }
      this.zxingReader = null;
    }

    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }

    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
  }
}
