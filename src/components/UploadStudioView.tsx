import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Images,
  Loader2,
  Sparkles,
  Tag,
  AlertCircle,
} from 'lucide-react';
import type { ApiHealthStatus, ClosetItem, EmailPurchaseCandidate } from '../types';
import { fileToOptimizedDataUrl, uploadGarmentPhoto } from '../lib/api';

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
  pendingEmails: EmailPurchaseCandidate[];
  onItemCreated: (item: ClosetItem, health: ApiHealthStatus) => void;
  onOpenItem: (item: ClosetItem) => void;
}

export const UploadStudioView: React.FC<UploadStudioViewProps> = ({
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

  const batchInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const pairGarmentRef = useRef<HTMLInputElement>(null);
  const pairLabelRef = useRef<HTMLInputElement>(null);

  const enqueueBatchFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/') || /\.(heic|heif|jpg|jpeg|png|webp)$/i.test(f.name));
    if (files.length === 0) return;

    const newJobs: UploadJob[] = files.map((f, idx) => ({
      id: `job-${Date.now()}-${idx}`,
      fileName: f.name,
      previewUrl: URL.createObjectURL(f),
      status: 'queued',
      stepLabel: 'Queued for studio white-background processing...',
    }));

    setJobs((prev) => [...newJobs, ...prev]);

    // Process up to 2 garments concurrently so 100+ mobile uploads progress smoothly without choking bandwidth!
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
          const { item, health } = await uploadGarmentPhoto({ photoDataUrl: dataUrl });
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
      <div className="hero-band">
        <div className="hero-band__copy">
          <span className="eyebrow">
            <Sparkles size={13} />
            100+ Photo Batch Studio
          </span>
          <h1 id="upload-studio-heading" className="hero-band__title">
            Snap or batch-upload your clothes.
          </h1>
          <p className="hero-band__lede">
            Select up to 100+ photos straight from your iPhone Camera Roll or shoot live. Each piece is automatically isolated onto pure <code>#FFFFFF</code> studio white, pressed smooth, and tagged with color, type, pattern, designer, size, and material.
          </p>
        </div>
      </div>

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
          Batch Phone &amp; Desktop Upload
        </h2>
        <p style={{ color: 'var(--ink-2)', maxWidth: 540, margin: '0 auto' }}>
          Lay clothes on a bed, floor, or hanger—our studio pipeline removes the background, softens fold shadows onto pure white, and categorizes every item automatically.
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
            Select Photos (100+ Batch)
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
