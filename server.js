const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;

const BLOCKED_PATHS = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
]);

app.disable('x-powered-by');

// Preserve accurate relay detection: return 404 instead of SPA fallback HTML
app.all(['/__ping', '/relay', '/relay/*'], (_req, res) => {
  res.status(404).end();
});

// Prevent serving server/project metadata or node_modules as static files
app.use((req, res, next) => {
  if (
    BLOCKED_PATHS.has(req.path) ||
    req.path.startsWith('/node_modules') ||
    req.path.startsWith('/.playwright-cli')
  ) {
    return res.status(404).end();
  }
  return next();
});

app.use(
  express.static(ROOT_DIR, {
    index: 'index.html',
    dotfiles: 'ignore',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('sw.js')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);

app.get('*', (req, res, next) => {
  if (path.extname(req.path)) {
    return res.status(404).end();
  }
  return res.sendFile(path.join(ROOT_DIR, 'index.html'), next);
});

app.listen(PORT, HOST, () => {
  console.log(`Radar do Estudante server running at http://${HOST}:${PORT}`);
});
