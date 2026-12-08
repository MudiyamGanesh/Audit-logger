import React from 'react';
import { AppLayout } from '../../layouts/AppLayout';
import { DemoControlBar } from './components/DemoControlBar';

export function DemoLayout() {
  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden">
      <DemoControlBar />
      <AppLayout className="flex-1 min-h-0 h-full" />
    </div>
  );
}
