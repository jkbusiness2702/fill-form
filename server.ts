import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT || 3000;

// Enable JSON parser with 50mb limit for larger payloads
app.use(express.json({ limit: '50mb' }));

// Enable CORS for all assets and endpoints so HTML-to-image and Canvas exports never taint
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

const DB_FILE = path.join(__dirname, 'db.json');

// Initialize database with default empty structure
function loadDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('Failed to read database file, initializing fresh', err);
  }
  return {
    templates: null,
    records: null,
    aliases: null,
    settings: null,
    auditLogs: null
  };
}

function saveDb(data: any) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to write database file', err);
  }
}

// REST API Endpoints for cloud synchronization
app.get('/api/sync-data', (req, res) => {
  const data = loadDb();
  res.json(data);
});

app.post('/api/sync-data', (req, res) => {
  try {
    const incoming = req.body;
    const current = loadDb();

    // Smart merge incoming properties to avoid blanking out fields if partial updates are sent
    const updated = {
      templates: incoming.templates !== undefined ? incoming.templates : current.templates,
      records: incoming.records !== undefined ? incoming.records : current.records,
      aliases: incoming.aliases !== undefined ? incoming.aliases : current.aliases,
      settings: incoming.settings !== undefined ? incoming.settings : current.settings,
      auditLogs: incoming.auditLogs !== undefined ? incoming.auditLogs : current.auditLogs,
      lastSyncTime: new Date().toISOString()
    };

    saveDb(updated);
    res.json({ success: true, message: 'Data saved successfully to server database' });
  } catch (error: any) {
    console.error('Failed to process sync-data POST request', error);
    res.status(500).json({ error: 'Failed to write sync-data', details: error.message });
  }
});

// Serve frontend application
if (process.env.NODE_ENV === 'production') {
  // In production, serve the built files directly
  const distPath = path.join(__dirname, 'dist');
  app.use(express.static(distPath));
  
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
} else {
  // In development, dynamically mount Vite middlewares
  console.log('Starting server in development mode...');
  const { createServer } = await import('vite');
  const vite = await createServer({
    server: { 
      middlewareMode: true,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : { ignored: ['**/db.json'] }
    },
    appType: 'spa'
  });
  app.use(vite.middlewares);
}

app.listen(port, () => {
  console.log(`SmartForm applet server running on port ${port}`);
});
export default app;
