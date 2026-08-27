import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, Upload } from 'lucide-react';
import { Button } from './Button';
import { useT } from '../i18n';

/**
 * Camera + image-upload QR scanner.
 *
 * html5-qrcode owns a DOM node directly, so the instance lives in a ref and is
 * torn down on unmount - otherwise the camera stream stays on after navigation.
 */
export function QrScanner({
  onDecoded,
  onError,
}: {
  onDecoded: (text: string) => void;
  onError?: (message: string) => void;
}) {
  const t = useT();
  const regionId = `qr-region-${useId().replace(/[:]/g, '')}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const runningRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const ensureInstance = () => {
    if (!scannerRef.current) {
      scannerRef.current = new Html5Qrcode(regionId, { verbose: false });
    }
    return scannerRef.current;
  };

  const stop = async () => {
    const scanner = scannerRef.current;
    if (!scanner || !runningRef.current) return;
    try {
      await scanner.stop();
      scanner.clear();
    } catch {
      // Already stopped - nothing to unwind.
    }
    runningRef.current = false;
    setActive(false);
  };

  const start = async () => {
    setMessage(null);
    setBusy(true);
    try {
      const scanner = ensureInstance();
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          // Stop immediately so one QR cannot fire the pay flow twice.
          void stop();
          onDecoded(decodedText);
        },
        () => undefined, // per-frame "not found" noise: ignored on purpose
      );
      runningRef.current = true;
      setActive(true);
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error);
      const friendly = /permission|denied|NotAllowed/i.test(raw)
        ? t('scan.cameraDenied')
        : /NotFound|no camera/i.test(raw)
          ? t('scan.noCamera')
          : raw;
      setMessage(friendly);
      onError?.(friendly);
    } finally {
      setBusy(false);
    }
  };

  const scanFile = async (file: File) => {
    setMessage(null);
    setBusy(true);
    try {
      await stop();
      const scanner = ensureInstance();
      const decoded = await scanner.scanFile(file, true);
      onDecoded(decoded);
    } catch {
      const friendly = t('scan.invalidQr');
      setMessage(friendly);
      onError?.(friendly);
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  useEffect(
    () => () => {
      // Unmount: release the camera even mid-scan.
      const scanner = scannerRef.current;
      if (scanner && runningRef.current) {
        scanner
          .stop()
          .then(() => scanner.clear())
          .catch(() => undefined);
      }
      runningRef.current = false;
    },
    [],
  );

  return (
    <div>
      <div
        id={regionId}
        className={[
          'overflow-hidden rounded-3xl bg-ink-900',
          active ? 'aspect-square w-full' : 'hidden',
        ].join(' ')}
      />

      {!active ? (
        <div className="grid aspect-square w-full place-items-center rounded-3xl border-2 border-dashed border-brand-200 bg-brand-50/50">
          <div className="px-6 text-center">
            <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-white text-brand-600 shadow-card">
              <Camera className="h-7 w-7" />
            </span>
            <p className="text-sm text-ink-500">{t('scan.title')}</p>
          </div>
        </div>
      ) : null}

      {message ? <p className="mt-3 text-sm font-medium text-red-600">{message}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {active ? (
          <Button variant="secondary" icon={<CameraOff className="h-4 w-4" />} onClick={() => void stop()}>
            {t('scan.stopCamera')}
          </Button>
        ) : (
          <Button loading={busy} icon={<Camera className="h-4 w-4" />} onClick={() => void start()}>
            {t('scan.startCamera')}
          </Button>
        )}

        <Button
          variant="secondary"
          icon={<Upload className="h-4 w-4" />}
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
        >
          {t('scan.uploadImage')}
        </Button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void scanFile(file);
          }}
        />
      </div>
    </div>
  );
}
