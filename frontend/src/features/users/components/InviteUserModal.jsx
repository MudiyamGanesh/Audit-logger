import React, { useState } from 'react';
import { Dialog, DialogFooter } from '../../../components/common/Dialog';
import { Button } from '../../../components/common/Button';
import { Input, Select } from '../../../components/common/Input';
import { Shield, UserPlus, Info } from 'lucide-react';

export function InviteUserModal({
  isOpen,
  onClose,
  onSubmit,
  isLoading = false,
}) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('USER');
  const [displayName, setDisplayName] = useState('');
  const [errors, setErrors] = useState({});

  const handleSubmit = (e) => {
    e.preventDefault();
    const newErrors = {};

    if (!email.trim() || !/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = 'A valid email address is required';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    onSubmit({
      email: email.trim().toLowerCase(),
      role,
      displayName: displayName.trim() || undefined,
    });
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Invite New Operator"
      description="Send an invitation email to onboard a new operator. Direct public sign-up is disabled."
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Security Notice */}
        <div className="p-3 rounded-card bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border flex items-start gap-2.5 text-xs">
          <Info className="w-4 h-4 text-brand-accent shrink-0 mt-0.5" />
          <p className="text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
            In compliance with SEC-P2B-002, only <strong className="text-light-text-primary dark:text-dark-text-primary">USER</strong> and <strong className="text-light-text-primary dark:text-dark-text-primary">AUDITOR</strong> roles can be provisioned via invitation. The account will remain in <code className="font-mono bg-light-surface-3 dark:bg-dark-surface-3 px-1 py-0.5 rounded">INVITED</code> state until the operator activates it.
          </p>
        </div>

        {/* Email */}
        <Input
          label="Operator Email"
          type="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((prev) => ({ ...prev, email: null }));
          }}
          placeholder="operator@organization.com"
          error={errors.email}
        />

        {/* Display Name */}
        <Input
          label="Display Name (Optional)"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="e.g. Alex Rivera"
        />

        {/* Role Select */}
        <Select
          label="Assigned Role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          helperText="AUDITOR: Author-scoped working papers, full audit log access. USER: Standard document authoring."
        >
          <option value="USER">USER — Standard Operator</option>
          <option value="AUDITOR">AUDITOR — Compliance Working Papers & Audit Logs</option>
        </Select>

        <DialogFooter className="-mx-4 -mb-4 sm:-mx-6 sm:-mb-6 mt-6">
          <Button variant="ghost" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" isLoading={isLoading}>
            Dispatch Invitation
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
