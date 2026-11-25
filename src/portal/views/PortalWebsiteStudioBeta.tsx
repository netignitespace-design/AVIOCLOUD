import React, { Suspense, lazy, useState } from 'react';
import { ArrowLeft, Cloud, Save, UploadCloud, Monitor, Smartphone, Tablet } from 'lucide-react';
import { useRouter } from '../../router/RouterContext';
import { Badge, Button, PortalLoadingScreen } from '../../components/portal-ui';
import { initialWebsiteData, websitePuckConfig } from '../website-builder/websitePuckConfig';
import './website-studio.css';

const PuckEditor = lazy(async () => {
  const module = await import('@puckeditor/core');
  return { default: module.Puck };
});

export function PortalWebsiteStudioBeta() {
  const { navigate } = useRouter();
  const [hasChanges, setHasChanges] = useState(false);

  return (
    <section className="avio-website-studio">
      <div className="avio-studio-toolbar">
        <div className="avio-studio-heading">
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
              <h1 className="text-sm font-semibold text-[var(--portal-text)]">Website Studio</h1>
              <Badge tone="warning" size="sm">Beta</Badge>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--portal-text-muted)]">
              Design and preview your website in one workspace.
            </p>
          </div>
        </div>

        <div className="avio-studio-actions">
          <span className="avio-studio-save-state" aria-live="polite">
            <Cloud className="h-3.5 w-3.5" />
            {hasChanges ? 'Unsaved local changes' : 'All changes are local'}
          </span>
          <Button variant="secondary" size="sm" disabled title="Draft storage is not connected yet">
            <Save className="mr-1.5 h-3.5 w-3.5" />
            Save draft
          </Button>
          <Button variant="primary" size="sm" disabled title="Publishing will be enabled after the publishing workflow is ready">
            <UploadCloud className="mr-1.5 h-3.5 w-3.5" />
            Publish
          </Button>
        </div>
      </div>

      <div className="avio-studio-editor-frame">
        <Suspense fallback={<div className="avio-studio-loading"><PortalLoadingScreen label="Loading Website Studio..." fullScreen={false} /></div>}>
          <PuckEditor
            config={websitePuckConfig}
            data={initialWebsiteData}
            onChange={() => setHasChanges(true)}
            headerTitle="AVIO CLOUD  /  Website Studio"
            height="100%"
            renderHeaderActions={() => (
              <div className="avio-puck-header-status">
                <span className="avio-puck-status-dot" />
                <span>{hasChanges ? 'Unsaved changes' : 'Preview mode'}</span>
              </div>
            )}
          />
        </Suspense>
      </div>

      <div className="avio-studio-footnote">
        <span>Website editor beta</span>
        <span>Draft recovery and publishing are not connected yet</span>
      </div>
    </section>
  );
}
