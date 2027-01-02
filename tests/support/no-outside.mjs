// No automated browser may reach anybody outside this computer: what is not here goes to a proxy that refuses it. Given at launch,
// it holds for every context and every new spec by itself. (A real analytics service was once sent test records: DEC-187.)
const bypass = '127.0.0.1,localhost';
/** Playwright suites: the stand-in refuses, and remembers what was asked (`refused` in its state). */
export const noOutside = { server: 'http://127.0.0.1:54329', bypass };
/** Suites with their own stack: nobody listens there. */
export const nobody = { server: 'http://127.0.0.1:9', bypass };
/** Settings of a real analytics service on this computer, or in its .env files, are not the tests' to use. Empty counts as set. */
export const noAnalytics = { COCONENNE_ANALYTICS_TRACKING: '', UMAMI_WEBSITE_ID: '', UMAMI_SCRIPT_URL: '', UMAMI_HOST_URL: '', UMAMI_DASHBOARD_URL: '', UMAMI_API_URL: '', UMAMI_API_KEY: '' };
