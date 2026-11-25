import React, { useState } from 'react';
import { Puck } from '@puckeditor/core';
import '@puckeditor/core/puck.css';
import { ArrowLeft, Cloud, Save, UploadCloud } from 'lucide-react';
import { useRouter } from '../../router/RouterContext';
import { Badge, Button } from '../../components/portal-ui';
import { initialWebsiteData, websitePuckConfig } from '../website-builder/websitePuckConfig';

export function PortalWebsiteStudioBeta() {
  const { navigate } = useRouter();
  const [hasChanges, setHasChanges] = useState(false);

  return (
    <div className="flex min-h-[78vh] flex-col gap-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            onClick={() => navigate('/portal/website/platform')}
          >
            Back
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--portal-text)]">Website Studio</h2>
              <Badge tone="info" size="sm">Puck editor</Badge>
              <Badge tone="warning" size="sm">Draft only</Badge>
            </div>
            <p className="mt-1 text-[11px] text-[var(--portal-text-muted)]">
              Arrange AVIO-approved sections, edit content and preview responsive layouts.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden text-[11px] text-[var(--portal-text-muted)] md:inline">
            <Cloud className="mr-1 inline h-3.5 w-3.5" />
            {hasChanges ? 'Unsaved editor changes' : 'Local editing session'}
          </span>
          <Button variant="secondary" size="sm" disabled title="Draft storage is being connected next">
            <Save className="mr-1.5 h-3.5 w-3.5" />
            Save draft
          </Button>
          <Button variant="primary" size="sm" disabled title="Publishing is not connected yet">
            <UploadCloud className="mr-1.5 h-3.5 w-3.5" />
            Publish
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--portal-border)] bg-white shadow-sm">
        <Puck
          config={websitePuckConfig}
          data={initialWebsiteData}
          onChange={() => setHasChanges(true)}
          headerTitle="AVIO Website Studio"
          height="min(780px, calc(100vh - 250px))"
          renderHeaderActions={() => (
            <div className="flex items-center gap-2 px-2">
              <span className="hidden text-xs text-slate-500 sm:inline">
                {hasChanges ? 'Unsaved local changes' : 'Editing sample website'}
              </span>
              <span className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-400">
                Save unavailable
              </span>
            </div>
          )}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--portal-text-muted)]">
        <span>Editor foundation · Changes remain in this browser session only</span>
        <span>Draft storage and publishing will be enabled after the persistence and deployment stages</span>
      </div>
    </div>
  );
}
