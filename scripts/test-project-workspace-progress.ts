import assert from 'node:assert/strict';
import { mapProject } from '../server/projectWorkspaceRoutes.js';

const baseProject = {
  id: 'project-1',
  client_id: 'client-1',
  title: 'Visibility test',
  stage: 'Development',
  project_milestones: [
    { id: 'internal-done', title: 'Internal planning', status: 'completed', weight: 90, client_visible: false, sort_order: 1 },
    { id: 'visible-open', title: 'Client deliverable', status: 'in_progress', weight: 10, client_visible: true, sort_order: 2 },
  ],
};

const clientView = mapProject(baseProject, false);
assert.equal(clientView.milestones.length, 1);
assert.equal(clientView.milestones[0].id, 'visible-open');
assert.equal(clientView.progressConfigured, true);
assert.equal(clientView.progressPercent, 0,
  'Client progress must be calculated only from client-visible milestones.');

const adminView = mapProject(baseProject, true);
assert.equal(adminView.milestones.length, 2);
assert.equal(adminView.progressConfigured, true);
assert.equal(adminView.progressPercent, 90,
  'Admin progress retains the complete milestone calculation.');

const internalOnlyClientView = mapProject({
  ...baseProject,
  project_milestones: [baseProject.project_milestones[0]],
}, false);
assert.equal(internalOnlyClientView.milestones.length, 0);
assert.equal(internalOnlyClientView.progressConfigured, false);
assert.equal(internalOnlyClientView.progressPercent, null,
  'Internal-only milestones must not reveal that hidden work exists.');

console.log('PROJECT WORKSPACE VISIBILITY: ALL TESTS PASSED');
