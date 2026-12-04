import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Images,
  Link2,
  Loader2,
  Mail,
  Sparkles,
  Tag,
  AlertCircle,
} from 'lucide-react';
import type { ApiHealthStatus, ClosetItem, EmailPurchaseCandidate, OwnerId } from '../types';
import { fileToOptimizedDataUrl, uploadGarmentPhoto } from '../lib/api';
import { uploadGarmentFromUrlClientSide } from '../lib/live-gemini';

interface UploadJob {
  id: string;
  fileName: string;
  previewUrl: string;
  status: 'queued' | 'processing' | 'done' | 'error';
  stepLabel: string;
  resultItem?: ClosetItem;
  errorMsg?: string;
}

interface UploadStudioViewProps {
  owner?: OwnerId;
  pendingEmails: EmailPurchaseCandidate[];
  onItemCreated: (item: ClosetItem, health: ApiHealthStatus) => void;
  onOpenItem: (item: ClosetItem) => void;
}

const ROBBIE_CLOSET_EMAIL = 'robbiebrown07+closet@gmail.com';
const BRIAR_CLOSET_EMAIL = 'robbiebrown07+briar@gmail.com';

export const UploadStudioView: React.FC<UploadStudioViewProps> = ({
  owner = 'robbie',
  pendingEmails,
  onItemCreated,
  onOpenItem,
}) => {
  const [dragOver, setDragOver] = useState(false);
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [pairGarmentFile, setPairGarmentFile] = useState<File | null>(null);
  const [pairLabelFile, setPairLabelFile] = useState<File | null>(null);
  const [linkedEmailId, setLinkedEmailId] = useState<string>('');
  const [pairBusy, setPairBusy] = useState(false);

  const [linkInput, setLinkInput] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);

  const batchInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const pairGarmentRef = useRef<HTMLInputElement>(null);
  const pairLabelRef = useRef<HTMLInputElement>(null);

  const activeDropEmail = owner === 'briar' ? BRIAR_CLOSET_EMAIL : ROBBIE_CLOSET_EMAIL;

  const handleCopyEmail = (addr: string) => {
    void navigator.clipboard?.writeText(addr);
    setCopiedAddr(addr);
    window.setTimeout(() => setCopiedAddr((c) => (c === addr ? null : c)), 2000);
  };

  const handleAddFromLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = linkInput.trim();
    if (!clean || linkBusy) return;
    setLinkBusy(true);
    setLinkError(null);
    try {
      const item = await uploadGarmentFromUrlClientSide({
        owner,
        productUrlOrText: clean,
      });
      onItemCreated(item, {
        ok: true,
        version: '1.0.0-pwa',
        hasGeminiKey: true,
        geminiVisionModel: 'gemini-3.5-flash-lite',
        geminiImageAvailable: 'ready',
        studioCutoutReady: true,
        gmailConnected: false,
      });
      setJobs((prev) => [
        {
          id: `job-link-${Date.now()}`,
          fileName: item.name,
          previewUrl: item.flatLayUrl || '',
          status: 'done',
          stepLabel: `${item.category} · ${item.color} · ${item.designer}`,
          resultItem: item,
        },
        ...prev,
      ]);
      setLinkInput('');
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Could not add from link');
    } finally {
      setLinkBusy(false);
    }
  };

  const enqueueBatchFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || /\.(heic|heif|jpg|jpeg|png|webp)$/i.test(f.name),
    );
    if (files.length === 0) return;

    const newJobs: UploadJob[] = files.map((f, idx) => ({
      id: `job-${Date.now()}-${idx}`,
      fileName: f.name,
      previewUrl: URL.createObjectURL(f),
      status: 'queued',
      stepLabel: 'Queued for studio white-background processing...',
    }));

    setJobs((prev) => [...newJobs, ...prev]);

    let cursor = 0;
    const worker = async () => {
      while (cursor < files.length) {
        const myIdx = cursor++;
        const file = files[myIdx];
        const jobId = newJobs[myIdx].id;

        setJobs((prev) =>
          prev.map((j) =>
            j.id === jobId
              ? {
                  ...j,
                  status: 'processing',
                  stepLabel: 'Isolating garment on #FFFFFF & extracting color/type/brand...',
                }
              : j,
          ),
        );

        try {
          const dataUrl = await fileToOptimizedDataUrl(file);
          const { item, health } = await uploadGarmentPhoto({ owner, photoDataUrl: dataUrl });
          onItemCreated(item, health);
          setJobs((prev) =>
            prev.map((j) =>
              j.id === jobId
                ? {
                    ...j,
                    status: 'done',
                    previewUrl: item.flatLayUrl || j.previewUrl,
                    stepLabel: `${item.category} · ${item.color} · ${item.designer}`,
                    resultItem: item,
                  }
                : j,
            ),
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Upload failed';
          setJobs((prev) =>
            prev.map((j) =>
              j.id === jobId ? { ...j, status: 'error', stepLabel: msg, errorMsg: msg } : j,
            ),
          );
        }
      }
    };

    await Promise.all([worker(), worker()]);
  };

  const handleUploadPairedItem = async () => {
    if (!pairGarmentFile) return;
    setPairBusy(true);
    try {
      const photoDataUrl = await fileToOptimizedDataUrl(pairGarmentFile);
      const labelPhotoDataUrl = pairLabelFile
        ? await fileToOptimizedDataUrl(pairLabelFile)
        : undefined;
      const { item, health } = await uploadGarmentPhoto({
        owner,
        photoDataUrl,
        labelPhotoDataUrl,
        linkedEmailId: linkedEmailId || undefined,
      });
      onItemCreated(item, health);
      setJobs((prev) => [
        {
          id: `job-pair-${Date.now()}`,
          fileName: pairGarmentFile.name,
          previewUrl: item.flatLayUrl || photoDataUrl,
          status: 'done',
          stepLabel: `${item.category} · ${item.color} · ${item.designer} (${item.size})`,
          resultItem: item,
        },
        ...prev,
      ]);
      setPairGarmentFile(null);
      setPairLabelFile(null);
      setLinkedEmailId('');
    } finally {
      setPairBusy(false);
    }
  };

  const doneCount = jobs.filter((j) => j.status === 'done').length;
  const activeCount = jobs.filter((j) => j.status === 'queued' || j.status === 'processing').length;

  return (
    <section aria-labelledby="upload-studio-heading">
      <div className="hero-band" style={{ paddingBottom: 18 }}>
        <div className="hero-band__copy">
          <span className="eyebrow">
            <Sparkles size={13} />
            Add Clothes — Email, Link, or Photo
          </span>
          <h1 id="upload-studio-heading" className="hero-band__title">
            Email a photo or link, or upload right here.
          </h1>
          <p className="hero-band__lede">
            Forward an order receipt, email a quick photo or store URL, paste a link, or drop photos below. Every item is isolated onto pure <code>#FFFFFF</code> studio white and added to {owner === 'briar' ? "Briar's" : "Robbie's"} closet.
          </p>
        </div>
      </div>

      {/* 1. Email-to-Closet Card */}
      <div
        style={{
          marginBottom: 18,
          padding: '18px 20px',
          borderRadius: 'var(--radius)',
          border: '1px solid #aecbfa',
          background: 'var(--accent-soft)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Mail size={17} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <strong style={{ fontSize: 15.5, color: 'var(--ink)' }}>
            Email a Photo, Order Receipt, or Product Link
          </strong>
        </div>
        <p style={{ fontSize: 13.5, color: 'var(--ink-2)', margin: 0 }}>
          Send or forward any photo, screenshot, or store link to add it automatically in the background:
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {[
            { label: 'Robbie Closet', email: ROBBIE_CLOSET_EMAIL },
            { label: 'Briar Closet', email: BRIAR_CLOSET_EMAIL },
          ].map(({ label, email }) => (
            <div
              key={email}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 10px 7px 12px',
                borderRadius: 999,
                background: 'var(--surface)',
                border: email === activeDropEmail ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                fontSize: 12.5,
                maxWidth: '100%',
              }}
            >
              <span style={{ fontWeight: 600, color: 'var(--ink-2)' }}>{label}:</span>
              <a
                href={`mailto:${email}?subject=${encodeURIComponent('Add to Virtual Closet')}`}
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  color: 'var(--accent)',
                  textDecoration: 'none',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {email}
              </a>
              <button
                type="button"
                className="btn btn--sm"
                style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                onClick={() => handleCopyEmail(email)}
              >
                {copiedAddr === email ? <Check size={12} /> : <Copy size={12} />}
                <span>{copiedAddr === email ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Paste Product Link or Order Text */}
      <form
        onSubmit={(e) => void handleAddFromLink(e)}
        style={{
          marginBottom: 18,
          padding: '16px 20px',
          borderRadius: 'var(--radius)',
          border: '1px solid var(--line)',
          background: 'var(--surface)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <Link2 size={17} style={{ color: 'var(--accent)', flexShrink: 0 }} />
        <input
          type="text"
          value={linkInput}
          onChange={(e) => setLinkInput(e.target.value)}
          placeholder={`Paste a product link or order description for ${owner === 'briar' ? 'Briar' : 'Robbie'}...`}
          style={{
            flex: '1 1 240px',
            minWidth: 0,
            height: 40,
            padding: '0 14px',
            borderRadius: 999,
            border: '1px solid var(--line)',
            background: 'var(--bg)',
            color: 'var(--ink)',
            fontSize: 13.5,
          }}
        />
        <button
          type="submit"
          className="btn btn--primary"
          disabled={!linkInput.trim() || linkBusy}
          style={{ height: 40 }}
        >
          {linkBusy ? <Loader2 size={15} /> : <Sparkles size={15} />}
          <span>{linkBusy ? 'Adding Item...' : 'Add from Link'}</span>
        </button>
        {linkError && (
          <div style={{ width: '100%', fontSize: 12.5, color: 'var(--g-red-600)' }}>{linkError}</div>
        )}
      </form>

      <div
        className={`upload-dropzone ${dragOver ? 'is-dragover' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            void enqueueBatchFiles(e.dataTransfer.files);
          }
        }}
      >
        <Images size={34} style={{ color: 'var(--accent)', marginBottom: 10 }} />
        <h2 style={{ fontSize: 22, marginBottom: 6 }}>
          Photo &amp; Screenshot Upload
        </h2>
        <p style={{ color: 'var(--ink-2)', maxWidth: 540, margin: '0 auto' }}>
          Upload garment photos, order confirmation screenshots, or product screenshots—Gemini removes the background onto pure <code>#FFFFFF</code> white and saves straight to {owner === 'briar' ? "Briar's" : "Robbie's"} closet.
        </p>

        <input
          ref={batchInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) {
              void enqueueBatchFiles(e.target.files);
            }
            e.currentTarget.value = '';
          }}
        />

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => {
            if (e.target.files?.length) {
              void enqueueBatchFiles(e.target.files);
            }
            e.currentTarget.value = '';
          }}
        />

        <div className="upload-dropzone__actions">
          <button
            id="btn-select-batch-photos"
            type="button"
            className="btn btn--primary"
            onClick={() => batchInputRef.current?.click()}
          >
            <Images size={16} />
            Select Photos or Screenshots
          </button>

          <button
            id="btn-take-camera-photo"
            type="button"
            className="btn"
            onClick={() => cameraInputRef.current?.click()}
          >
            <Camera size={16} />
            Shoot with Phone Camera
          </button>
        </div>
      </div>

      {/* Optional Single Item + Neck/Care-Tag Pairer */}
      <div
        style={{
          marginTop: 22,
          padding: '20px 22px',
          borderRadius: 'var(--radius)',
          border: '1px solid var(--line)',
          background: 'var(--surface)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <Tag size={16} style={{ color: 'var(--accent)' }} />
          <strong style={{ fontSize: 16 }}>
            Optional: Garment + Neck/Care-Tag Pairer
          </strong>
        </div>
        <p style={{ fontSize: 13.5, color: 'var(--ink-2)', marginBottom: 14 }}>
          Want exact designer, size, and fabric composition from an un-emailed piece? Pair the full garment photo with a close-up of its collar or care tag.
        </p>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            ref={pairGarmentRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => setPairGarmentFile(e.target.files?.[0] ?? null)}
          />
          <button type="button" className="btn btn--sm" onClick={() => pairGarmentRef.current?.click()}>
            <Camera size={14} />
            {pairGarmentFile ? `Garment: ${pairGarmentFile.name.slice(0, 20)}` : '1. Choose Garment Photo'}
          </button>

          <input
            ref={pairLabelRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => setPairLabelFile(e.target.files?.[0] ?? null)}
          />
          <button type="button" className="btn btn--sm" onClick={() => pairLabelRef.current?.click()}>
            <Tag size={14} />
            {pairLabelFile ? `Tag: ${pairLabelFile.name.slice(0, 20)}` : '2. Choose Label/Tag Photo'}
          </button>

          {pendingEmails.length > 0 && (
            <select
              className="filter-bar__select"
              style={{ height: 36, fontSize: 13 }}
              value={linkedEmailId}
              onChange={(e) => setLinkedEmailId(e.target.value)}
              aria-label="Optionally link to a pending Gmail purchase"
            >
              <option value="">Optional: Match to Gmail Receipt...</option>
              {pendingEmails.map((em) => (
                <option key={em.id} value={em.id}>
                  {em.designer} — {em.name} ({em.size})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            className="btn btn--sm btn--primary"
            disabled={!pairGarmentFile || pairBusy}
            onClick={() => void handleUploadPairedItem()}
          >
            {pairBusy ? <Loader2 size={14} /> : <Sparkles size={14} />}
            {pairBusy ? 'Processing Studio Flat-Lay...' : 'Generate & Save Item'}
          </button>
        </div>
      </div>

      {/* Live Processing Queue */}
      {jobs.length > 0 && (
        <div className="queue-list" aria-live="polite">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: 17 }}>
              Studio Processing Queue ({doneCount}/{jobs.length} complete
              {activeCount > 0 ? ` · ${activeCount} active` : ''})
            </h3>
            {activeCount === 0 && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => setJobs([])}
              >
                Clear Completed
              </button>
            )}
          </div>

          {jobs.map((job) => (
            <div key={job.id} className="queue-row">
              <img src={job.previewUrl} alt={job.fileName} className="queue-row__thumb" />
              <div className="queue-row__info">
                <div style={{ fontWeight: 600, fontSize: 14.5 }}>
                  {job.resultItem ? job.resultItem.name : job.fileName}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>{job.stepLabel}</div>
              </div>
              <div>
                {job.status === 'processing' || job.status === 'queued' ? (
                  <span style={{ fontSize: 12.5, color: 'var(--accent)', fontWeight: 600 }}>
                    Working...
                  </span>
                ) : job.status === 'done' && job.resultItem ? (
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => onOpenItem(job.resultItem!)}
                  >
                    <CheckCircle2 size={14} style={{ color: 'var(--g-green-600)' }} />
                    Inspect
                  </button>
                ) : (
                  <span style={{ fontSize: 12.5, color: 'var(--g-red-600)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <AlertCircle size={14} />
                    Failed
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
