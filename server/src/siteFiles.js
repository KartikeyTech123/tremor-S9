// The built website (client/dist): compressed copies and how long browsers may keep each file.
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';

const YEAR = 'public, max-age=31536000, immutable';
const DAY = 'public, max-age=86400';
const SMALL = /^\/assets\/[A-Za-z0-9._-]+\.(js|css)$/;
const TYPES = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' };
const ENCODINGS = [['br', '.br'], ['gzip', '.gz']];

export function siteFiles(dist) {
  const files = express.static(dist, {
    index: false,
    setHeaders: (res, file) => {
      // Kept for a year: built files (the name changes with the content) and pictures / videos asked
      // for with their fingerprint, ?v=... (client/vite.config.js). Everything else: one day.
      const fixed = file.includes(`${path.sep}assets${path.sep}`) || /^[0-9a-f]{8}$/.test(String(res.req.query.v || ''));
      res.setHeader('Cache-Control', fixed ? YEAR : DAY);
    }
  });

  return async (req, res, next) => {
    const hit = ['GET', 'HEAD'].includes(req.method) && SMALL.exec(req.path);
    if (!hit) return files(req, res, next);
    res.vary('Accept-Encoding');
    for (const [encoding, ext] of ENCODINGS) {
      if (!req.acceptsEncodings(encoding)) continue;
      const file = path.join(dist, `${req.path}${ext}`);
      try { await fs.access(file); } catch { continue; } // no compressed copy: try the next, or the plain file
      res.setHeader('Content-Encoding', encoding);
      res.setHeader('Content-Type', TYPES[hit[1]]);
      res.setHeader('Cache-Control', YEAR);
      return res.sendFile(file, { cacheControl: false }, (err) => {
        if (!err || res.headersSent) return;
        res.removeHeader('Content-Encoding');
        res.removeHeader('Content-Type');
        next(err);
      });
    }
    return files(req, res, next);
  };
}
