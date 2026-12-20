import assert from 'node:assert/strict';
import http from 'node:http';
import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';

async function main() {
  const app = createExpressApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
  const baseUrl = 'http://127.0.0.1:' + address.port;

  try {
    const email = 'website-form-' + Date.now() + '@example.test';
    const form = new URLSearchParams({
      fullName: 'Website Form Test',
      email,
      phone: '+27 11 555 0101',
      businessName: 'Example Property Group',
      requestedService: 'Website enquiry',
      preferredContactMethod: 'Email',
      sourcePage: '/contact',
      location: 'Johannesburg',
      propertyType: 'Residential rentals',
      numberOfUnits: '12',
      message: 'Please contact us about managing our rental portfolio.',
      website: '',
    });
    const response = await fetch(baseUrl + '/api/website-enquiries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'text/html',
      },
      body: form,
    });
    const html = await response.text();
    assert.equal(response.status, 200, 'Valid published website enquiry must be accepted.');
    assert.match(response.headers.get('content-type') || '', /text\/html/i, 'Browser form submissions must receive an HTML confirmation page.');
    assert.match(html, /Thank you/, 'Successful form submission must show a clear confirmation.');

    const lead = dbManager.getAllManagementLeads({ limit: 100 }).leads.find((item) => item.normalizedEmail === email);
    assert.ok(lead, 'Published website enquiry must create a CRM lead.');
    assert.match(lead!.requirements, /Property Type: Residential rentals/, 'Industry-specific fields must be retained in CRM requirements.');
    assert.match(lead!.requirements, /Number Of Units: 12/, 'Additional form fields must be retained in CRM requirements.');
    assert.match(lead!.requirements, /Please contact us about managing our rental portfolio/, 'The message field must be retained in CRM requirements.');
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }

  console.log('Published website enquiry form submission checks passed.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
