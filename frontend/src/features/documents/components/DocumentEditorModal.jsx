import React, { useState, useEffect } from 'react';
import { Dialog, DialogFooter } from '../../../components/common/Dialog';
import { Button } from '../../../components/common/Button';
import { Input, Textarea, Select } from '../../../components/common/Input';
import { Badge } from '../../../components/common/Badge';
import { FileText, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';

export function DocumentEditorModal({
  isOpen,
  onClose,
  initialData = null, // null for create, object for edit
  onSubmit,
  isLoading = false,
}) {
  const { role } = useAuth();
  const isEditing = Boolean(initialData?.id);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [status, setStatus] = useState('DRAFT');
  const [changeSummary, setChangeSummary] = useState('');
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (initialData) {
      setTitle(initialData.title || '');
      setContent(initialData.content || '');
      setStatus(initialData.status || 'DRAFT');
      setChangeSummary('');
    } else {
      setTitle('');
      setContent('');
      setStatus('DRAFT');
      setChangeSummary('');
    }
    setErrors({});
  }, [initialData, isOpen]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const newErrors = {};

    if (!title.trim()) {
      newErrors.title = 'Title is required';
    }

    if (isEditing && !changeSummary.trim()) {
      newErrors.changeSummary = 'Please provide a brief summary of what changed for the audit trail';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    const payload = {
      title: title.trim(),
      content: content.trim(),
      status,
    };

    if (isEditing) {
      payload.changeSummary = changeSummary.trim();
    }

    onSubmit(payload);
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? `Edit Document Revision` : `Create New Document`}
      description={
        isEditing
          ? `Updates to this document are atomically recorded into revision history and audit logs.`
          : `Create a document. Document creation is automatically audited.`
      }
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* DEC-05 Auditor Notice Banner */}
        {role === 'AUDITOR' && (
          <div className="p-3 rounded-card bg-brand-midnight text-brand-neutral border border-brand-accent/40 flex items-start gap-2.5 text-xs">
            <ShieldAlert className="w-4 h-4 text-brand-accent shrink-0 mt-0.5" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-white">Auditor Working Paper Mode</span>
                <Badge variant="working-paper">AUDIT WORKING PAPER</Badge>
              </div>
              <p className="text-[11px] text-brand-neutral/80 mt-1">
                Under approved governance policy (DEC-05), documents authored by an Auditor are classified as compliance Audit Working Papers.
              </p>
            </div>
          </div>
        )}

        {/* Title */}
        <Input
          label="Document Title"
          required
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (errors.title) setErrors((prev) => ({ ...prev, title: null }));
          }}
          placeholder="e.g. Quarterly System Security Audit"
          error={errors.title}
        />

        {/* Status */}
        <Select
          label="Lifecycle Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="DRAFT">Draft</option>
          <option value="IN_REVIEW">In Review</option>
          <option value="PUBLISHED">Published</option>
          <option value="ARCHIVED">Archived</option>
        </Select>

        {/* Content */}
        <Textarea
          label="Document Body Content"
          rows={6}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write or paste document contents..."
        />

        {/* Change Summary (Required on Edit for Audit Trail) */}
        {isEditing && (
          <Input
            label="Change Summary (Audit Reason)"
            required
            value={changeSummary}
            onChange={(e) => {
              setChangeSummary(e.target.value);
              if (errors.changeSummary) setErrors((prev) => ({ ...prev, changeSummary: null }));
            }}
            placeholder="e.g. Corrected section 3.2 data retention policy compliance metrics"
            error={errors.changeSummary}
            helperText="This explanation will be attached to the version history and immutable audit log."
          />
        )}

        <DialogFooter className="-mx-4 -mb-4 sm:-mx-6 sm:-mb-6 mt-6">
          <Button variant="ghost" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" isLoading={isLoading}>
            {isEditing ? 'Save Revision' : 'Create'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
