import React, { useState, useRef } from 'react';
import { UploadCloud, File, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '../../../components/common/Button';
import { formatBytes } from '../../../utils/formatters';

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/csv',
  'image/png',
  'image/jpeg',
];

const MAX_BYTES = 52428800; // 50 MiB

export function AttachmentDropzone({ onUpload, isUploading = false }) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  const processFile = (file) => {
    setError(null);

    if (!file) return;

    // Check file size (DEC-04)
    if (file.size > MAX_BYTES) {
      setError(`File size (${formatBytes(file.size)}) exceeds the maximum allowed 50 MiB limit.`);
      return;
    }

    // Check MIME type
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setError(`File type "${file.type || 'unknown'}" is not supported. Supported: PDF, Word (DOC/DOCX), Text, CSV, PNG, JPEG.`);
      return;
    }

    // Read as Base64
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const result = reader.result;
        // Strip data URL prefix: "data:application/pdf;base64,..."
        const base64Data = result.split(',')[1];

        onUpload({
          filename: file.name,
          mimeType: file.type,
          fileSize: file.size,
          fileData: base64Data,
        });
      } catch (err) {
        setError('Failed to process file binary data for upload.');
      }
    };
    reader.onerror = () => {
      setError('An error occurred while reading the file.');
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  return (
    <div className="space-y-3">
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => !isUploading && fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-card p-6 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 ${
          isDragOver
            ? 'border-brand-accent bg-dark-accent-subtle/50 scale-[0.99]'
            : 'border-light-border dark:border-dark-border hover:border-brand-accent/50 bg-light-surface-1 dark:bg-dark-surface-1'
        } ${isUploading ? 'opacity-50 pointer-events-none' : ''}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept=".pdf,.doc,.docx,.txt,.csv,.png,.jpg,.jpeg"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              processFile(e.target.files[0]);
              e.target.value = ''; // Reset input
            }
          }}
        />

        <div className="p-3 rounded-full bg-light-surface-2 dark:bg-dark-surface-2 text-brand-accent">
          {isUploading ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : (
            <UploadCloud className="w-6 h-6" />
          )}
        </div>

        <div>
          <p className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
            {isUploading ? 'Encoding & Uploading File...' : 'Click to select or drag & drop evidence file'}
          </p>
          <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted mt-0.5">
            PDF, DOCX, TXT, CSV, PNG, JPG &bull; Maximum size: 50 MiB
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-btn border border-slate-600 bg-slate-900/30 flex items-center gap-2 text-xs text-light-text-primary dark:text-dark-text-primary">
          <AlertCircle className="w-4 h-4 text-brand-accent shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
