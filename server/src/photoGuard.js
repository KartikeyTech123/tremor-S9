// server/src/photoGuard.js
// Makes the site's photos and videos hard to copy, while they still show on the pages.
// A file under /images, /uploads, /videos or /tremor-bg answers "not found" when it is asked for:
//   1. by a website copier or a script (HTTrack, WebCopy, SiteSucker, wget, curl, Python, ...), or with no browser name
//   2. on its own in a browser tab (the address typed in, or "Open image in new tab")
//   3. by another website showing our photo on its own page
// Pages of this site load them as usual. Browsers say which of these a request is (Sec-Fetch-* headers);
// an older browser that doesn't say is let through, so nobody's page breaks.
// Nothing here can stop a screenshot: anything a browser shows can be saved in the end.
// PDFs (the brochure) may open in their own tab. The share picture and the site icon stay open, so link previews (WhatsApp, Instagram, Google) keep working.

const GUARDED = /^\/(images|uploads|videos|tremor-bg)\//;
const OPEN = new Set(['/images/og-image.jpg', '/images/favicon.png']);

// Website copiers, download managers and scripting tools (matched anywhere in the browser name, any case)
const COPIERS = new RegExp([
  'httrack', 'webcopy', 'cyotek', 'sitesucker', 'offline ?explorer', 'teleport', 'webzip', 'webreaper', 'webstripper',
  'webwhacker', 'website ?(copier|extractor|downloader|ripper)', 'web ?downloader', 'sitesnagger', 'blackwidow',
  'pavuk', 'grabber', 'getright', 'flashget', 'download ?(demon|master|accelerator)', 'mass ?downloader', 'xaldon',
  'wget', 'curl', 'libcurl', 'python', 'aiohttp', 'scrapy', 'go-http-client', 'java/', 'libwww', 'okhttp', 'axios',
  'node-fetch', 'undici', 'got \\(', 'php/', 'ruby', 'perl', 'powershell', 'winhttp', 'httpclient', 'headlesschrome',
  'phantomjs', 'puppeteer', 'playwright', 'selenium'
].join('|'), 'i');

export function photoGuard(req, res, next) {
  if (!GUARDED.test(req.path) || OPEN.has(req.path) || !['GET', 'HEAD'].includes(req.method)) return next();
  const ua = String(req.get('user-agent') || '');
  const site = req.get('sec-fetch-site'); // same-origin, same-site, cross-site, none
  const dest = req.get('sec-fetch-dest'); // image, video, document, empty, ...

  const copier = !ua || COPIERS.test(ua);
  // a PDF (the brochure) is meant to open in its own tab, so only copiers are turned away from it
  const onItsOwn = (dest === 'document' || dest === 'iframe') && !/\.pdf$/i.test(req.path);
  const otherSite = site === 'cross-site';
  if (copier || onItsOwn || otherSite) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).type('text/plain').send('Not found');
  }
  return next();
}
