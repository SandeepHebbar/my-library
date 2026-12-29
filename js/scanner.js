/* =========================================================
   scanner.js — ISBN Barcode Scanner
   Supports native BarcodeDetector API, dynamic html5-qrcode
   fallback (when available online), and image-file scanning.
   ========================================================= */

let html5QrPromise = null;

function loadHtml5Qrcode() {
  if (window.Html5Qrcode) return Promise.resolve(window.Html5Qrcode);
  if (html5QrPromise) return html5QrPromise;
  html5QrPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
    script.async = true;
    script.onload = () => {
      if (window.Html5Qrcode) resolve(window.Html5Qrcode);
      else reject(new Error('Barcode library failed to initialize.'));
    };
    script.onerror = () => {
      html5QrPromise = null;
      reject(new Error('Could not load barcode scanner library (check internet connection).'));
    };
    document.head.appendChild(script);
  });
  return html5QrPromise;
}

export class IsbnScanner {
  constructor() {
    this.stream = null;
    this.rafId = null;
    this.active = false;
    this.html5Scanner = null;
    this.videoEl = null;
  }

  async start(viewportEl, onDetected, onStatus) {
    this.stop();
    this.active = true;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.active = false;
      throw new Error(
        'Camera access is unavailable in this browser or context (requires HTTPS or localhost). You can upload a barcode photo or type the ISBN instead.'
      );
    }

    // Prefer native BarcodeDetector when available
    if ('BarcodeDetector' in window) {
      try {
        const formats = await window.BarcodeDetector.getSupportedFormats();
        const want = ['ean_13', 'ean_8', 'upc_a', 'code_128'].filter((f) => formats.includes(f));
        if (want.length > 0) {
          onStatus?.('Starting camera…');
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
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
          video.srcObject = stream;
          this.videoEl = video;

          viewportEl.innerHTML = '';
          viewportEl.appendChild(video);
          const reticle = document.createElement('div');
          reticle.className = 'scanner-reticle';
          reticle.innerHTML = '<div class="scanner-laser"></div>';
          viewportEl.appendChild(reticle);

          await video.play();
          onStatus?.('Point the camera at the ISBN barcode on the back cover.');

          const detector = new window.BarcodeDetector({ formats: want });
          const scanLoop = async () => {
            if (!this.active || !this.videoEl) return;
            try {
              if (this.videoEl.readyState >= 2) {
                const codes = await detector.detect(this.videoEl);
                for (const code of codes) {
                  const raw = String(code.rawValue || '').replace(/[^0-9Xx]/g, '');
                  if (raw.length === 13 || raw.length === 10) {
                    this.stop();
                    onDetected(raw);
                    return;
                  }
                }
              }
            } catch {
              // ignore transient frame errors
            }
            this.rafId = requestAnimationFrame(scanLoop);
          };
          this.rafId = requestAnimationFrame(scanLoop);
          return;
        }
      } catch (err) {
        if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
          this.active = false;
          throw new Error('Camera permission was denied. Please allow camera access or type the ISBN.');
        }
        // Otherwise fall through to html5-qrcode fallback
      }
    }

    // Fallback: html5-qrcode library
    onStatus?.('Loading barcode scanner…');
    const Html5Qrcode = await loadHtml5Qrcode();
    if (!this.active) return;

    const containerId = `qr-reader-${Date.now()}`;
    viewportEl.innerHTML = `<div id="${containerId}" style="width:100%;"></div>`;
    const scanner = new Html5Qrcode(containerId);
    this.html5Scanner = scanner;

    onStatus?.('Point the camera at the ISBN barcode.');
    try {
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 110 } },
        (decodedText) => {
          const clean = String(decodedText || '').replace(/[^0-9Xx]/g, '');
          if (clean.length === 13 || clean.length === 10) {
            this.stop();
            onDetected(clean);
          }
        },
        () => {}
      );
    } catch (err) {
      this.stop();
      throw new Error(
        err?.name === 'NotAllowedError'
          ? 'Camera permission was denied. Please allow camera access or type the ISBN.'
          : 'Could not start the camera scanner. Try uploading a barcode photo or entering the ISBN.'
      );
    }
  }

  async scanImageFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      throw new Error('Please choose a valid image file.');
    }

    if ('BarcodeDetector' in window) {
      try {
        const bitmap = await createImageBitmap(file);
        const formats = await window.BarcodeDetector.getSupportedFormats();
        const want = ['ean_13', 'ean_8', 'upc_a', 'code_128'].filter((f) => formats.includes(f));
        if (want.length > 0) {
          const detector = new window.BarcodeDetector({ formats: want });
          const codes = await detector.detect(bitmap);
          bitmap.close?.();
          for (const c of codes) {
            const clean = String(c.rawValue || '').replace(/[^0-9Xx]/g, '');
            if (clean.length === 13 || clean.length === 10) return clean;
          }
        }
      } catch {
        // Fallback to html5-qrcode
      }
    }

    const Html5Qrcode = await loadHtml5Qrcode();
    const tempId = `qr-file-temp-${Date.now()}`;
    const hidden = document.createElement('div');
    hidden.id = tempId;
    hidden.style.display = 'none';
    document.body.appendChild(hidden);
    try {
      const scanner = new Html5Qrcode(tempId);
      const result = await scanner.scanFile(file, false);
      const clean = String(result || '').replace(/[^0-9Xx]/g, '');
      if (clean.length === 13 || clean.length === 10) return clean;
      throw new Error('Detected code does not look like a 10 or 13 digit ISBN.');
    } catch {
      throw new Error('No readable ISBN barcode was found in that photo. Try a clearer close-up or type the ISBN.');
    } finally {
      hidden.remove();
    }
  }

  stop() {
    this.active = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
    if (this.html5Scanner) {
      const s = this.html5Scanner;
      this.html5Scanner = null;
      try {
        s.stop().then(() => s.clear?.()).catch(() => {});
      } catch {
        // ignore
      }
    }
  }
}
