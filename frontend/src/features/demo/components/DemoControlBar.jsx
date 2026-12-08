import React, { useState, useRef, useEffect } from 'react';
import {
  ShieldCheck,
  History,
  User,
  RotateCcw,
  LogOut,
  HelpCircle,
  Check,
  X,
} from 'lucide-react';
import { useDemo } from '../DemoContext';
import { DEMO_PERSONAS } from '../demoMockData';
import { cn } from '../../../utils/cn';

const ROLES = [
  { key: 'ADMIN', label: 'Admin', icon: ShieldCheck },
  { key: 'AUDITOR', label: 'Auditor', icon: History },
  { key: 'USER', label: 'User', icon: User },
];

export function DemoControlBar() {
  const { demoRole, setDemoRole, resetDemo, exitDemo } = useDemo();
  const [showRoleInfo, setShowRoleInfo] = useState(false);
  const popoverRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setShowRoleInfo(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <div className="relative z-40 h-11 shrink-0 w-full bg-brand-midnight text-dark-text-primary border-b border-dark-border px-3 sm:px-5 flex items-center justify-between gap-2 select-none">
      {/* Left: Demo Indicator */}
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-badge bg-brand-accent/20 border border-brand-accent/40 text-[10px] font-mono font-semibold tracking-wider text-blue-300 uppercase shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          Demo Mode
        </span>
        <span className="hidden lg:inline text-[11px] text-dark-text-muted truncate">
          Interactive sandbox · Switch roles to test RBAC
        </span>
      </div>

      {/* Center: 3-Way Role Switcher */}
      <div
        role="group"
        aria-label="Switch demo role"
        className="flex items-center p-0.5 rounded-btn bg-dark-surface-2 border border-dark-border"
      >
        {ROLES.map(({ key, label, icon: Icon }) => {
          const isActive = demoRole === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setDemoRole(key)}
              aria-pressed={isActive}
              className={cn(
                'flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-[5px] text-xs font-medium transition-all cursor-pointer',
                isActive
                  ? 'bg-brand-accent text-white shadow-sm'
                  : 'text-dark-text-secondary hover:text-dark-text-primary hover:bg-dark-surface-3/60'
              )}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Right: Role Info, Reset, Exit */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setShowRoleInfo((v) => !v)}
            title="Compare role permissions"
            aria-label="Compare role permissions"
            className={cn(
              'p-1.5 rounded-btn text-dark-text-secondary hover:text-dark-text-primary hover:bg-dark-surface-2 transition-colors',
              showRoleInfo && 'bg-dark-surface-2 text-dark-text-primary'
            )}
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {showRoleInfo && (
            <div className="absolute right-0 mt-2 w-80 rounded-card border border-dark-border bg-dark-surface-1 shadow-dark-elevation-2 p-3.5 z-50 text-xs space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-dark-border">
                <span className="font-semibold text-dark-text-primary">Role Capabilities</span>
                <button
                  type="button"
                  onClick={() => setShowRoleInfo(false)}
                  className="text-dark-text-muted hover:text-dark-text-primary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {Object.entries(DEMO_PERSONAS).map(([roleKey, persona]) => (
                <button
                  key={roleKey}
                  type="button"
                  onClick={() => {
                    setDemoRole(roleKey);
                    setShowRoleInfo(false);
                  }}
                  className={cn(
                    'w-full text-left p-2 rounded-btn border transition-colors',
                    demoRole === roleKey
                      ? 'border-brand-accent/60 bg-brand-accent/10'
                      : 'border-dark-border/60 hover:bg-dark-surface-2'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-dark-text-primary font-mono text-[11px]">
                      {roleKey} · {persona.displayName}
                    </span>
                    {demoRole === roleKey && <Check className="w-3.5 h-3.5 text-brand-accent" />}
                  </div>
                  <p className="text-[11px] text-dark-text-secondary mt-0.5 leading-relaxed">
                    {persona.summary}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={resetDemo}
          title="Reset demo data"
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-btn text-[11px] font-medium text-dark-text-secondary hover:text-dark-text-primary hover:bg-dark-surface-2 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>

        <button
          type="button"
          onClick={exitDemo}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-btn text-[11px] font-medium bg-dark-surface-2 hover:bg-dark-surface-3 text-dark-text-primary border border-dark-border transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Exit Demo</span>
        </button>
      </div>
    </div>
  );
}
