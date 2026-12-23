import { createExpressApp } from '../server/app.js';

const app = createExpressApp();

// Website Studio publishing performs bounded provider I/O and is limited to
// Vercel Hobby's supported five-minute maximum duration.
export const config = { maxDuration: 300 };

export default app;
