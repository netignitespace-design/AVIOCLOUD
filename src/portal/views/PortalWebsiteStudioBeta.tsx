import React, { Suspense, lazy, useState } from 'react';
import { ArrowLeft, Cloud, Save, UploadCloud } from 'lucide-react';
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
    <section className="avio-website-studio" aria-label="AVIO Website Studio">
      <header className="avio-studio-toolbar">
        <div className="avio-studio-heading">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            onClick={() => navigate('/portal/website/platform')}
          >
            Exit editor
          </Button>
          <span className="avio-studio-brand-mark" aria-hidden="true">A</span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1>Website Studio</h1>
              <Badge tone="warning" size="sm">Beta</Badge>
            </div>
            <p>Visual website editor</p>
          </div>
        </div>

        <div className="avio-studio-actions">
          <span className="avio-studio-save-state" aria-live="polite">
            <Cloud className="h-3.5 w-3.5" />
            {hasChanges ? 'Unsaved changes · local only' : 'All changes are local'}
          </span>
          <Button variant="secondary" size="sm" disabled title="Draft storage is not connected yet">
            <Save className="mr-1.5 h-3.5 w-3.5" />
            Save
          </Button>
          <Button variant="primary" size="sm" disabled title="Publishing will be enabled after the publishing workflow is ready">
            <UploadCloud className="mr-1.5 h-3.5 w-3.5" />
            Publish
          </Button>
        </div>
      </header>

      <div className="avio-studio-editor-frame">
        <Suspense fallback={<div className="avio-studio-loading"><PortalLoadingScreen label="Loading Website Studio..." fullScreen={false} /></div>}>
          <PuckEditor
            config={websitePuckConfig}
            data={initialWebsiteData}
            onChange={() => setHasChanges(true)}
            headerTitle=" "
            height="100%"
          />
        </Suspense>
      </div>
    </section>
  );
}
