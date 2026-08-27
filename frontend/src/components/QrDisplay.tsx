import { useEffect, useState } from 'react';
import { Download, Copy, Check } from 'lucide-react';
import { downloadQr, toDataUrl, copyToClipboard } from '../utils/qrcode';
import { Button } from './Button';
import { Spinner } from './Feedback';
import { useT } from '../i18n';

/** Renders a QR payload as an image, with download / copy affordances. */
export function QrDisplay({
  payload,
  filename = 'laobank-qr',
  size = 300,
  caption,
  actions = true,
}: {
  payload: string;
  filename?: string;
  size?: number;
  caption?: React.ReactNode;
  actions?: boolean;
}) {
  const t = useT();
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setDataUrl(null);
    void toDataUrl(payload, size).then((url) => {
      if (active) setDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [payload, size]);

  const copy = async () => {
    if (await copyToClipboard(payload)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="flex flex-col items-center">
      <div
        className="grid place-items-center rounded-3xl border-2 border-brand-100 bg-white p-4 shadow-card"
        style={{ width: size + 32, height: size + 32 }}
      >
        {dataUrl ? (
          <img src={dataUrl} alt="Payment QR code" width={size} height={size} className="rounded-lg" />
        ) : (
          <Spinner className="h-6 w-6" />
        )}
      </div>

      {caption ? <div className="mt-4 text-center">{caption}</div> : null}

      {actions ? (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            icon={<Download className="h-4 w-4" />}
            onClick={() => void downloadQr(payload, filename)}
          >
            {t('qr.downloadPng')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            onClick={copy}
          >
            {copied ? t('common.copied') : t('qr.copyPayload')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
