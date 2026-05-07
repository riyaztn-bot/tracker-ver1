const http = require('http');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const PORT = process.env.PORT || 3000;
const PASSWORD = process.env.FM_PASSWORD || 'fm-secure-2026';   // 🔑 Set on Render
const DATA_DIR = process.env.DATA_DIR || '/data';
const EXCEL_FILE = path.join(DATA_DIR, 'FM_Shared_Backup.xlsx');

// Ensure data directory exists (for persistent disk)
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

// ── Read Excel → JSON ──
function readData() {
    try {
        if (fs.existsSync(EXCEL_FILE)) {
            const workbook = XLSX.readFile(EXCEL_FILE);
            const sheet = workbook.Sheets[workbook.SheetNames[0]];
            return XLSX.utils.sheet_to_json(sheet);
        }
    } catch (e) {
        console.error('Error reading Excel:', e);
    }
    return [];
}

// ── Write JSON → Excel ──
function writeData(workOrders) {
    const ws = XLSX.utils.json_to_sheet(workOrders);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Work Orders');
    XLSX.writeFile(wb, EXCEL_FILE);
}

// ── Authentication check ──
function isAuthenticated(req) {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return false;
    const token = authHeader.split(' ')[1];
    return token === PASSWORD;
}

// ── HTTP Server ──
const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
    }

    if (!isAuthenticated(req)) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
    }

    if (req.method === 'GET' && req.url === '/data') {
        const data = readData();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
        return;
    }

    if (req.method === 'POST' && req.url === '/update') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            try {
                const workOrders = JSON.parse(body);
                writeData(workOrders);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true }));
            } catch (e) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: e.message }));
            }
        });
        return;
    }

    res.writeHead(404);
    res.end('Not found');
});

server.listen(PORT, () => {
    console.log(`✅ FM cloud server running on port ${PORT}`);
    console.log(`🔐 Password protection enabled`);
    console.log(`📁 Data file: ${EXCEL_FILE}`);
    if (!fs.existsSync(EXCEL_FILE)) {
        writeData([]);
        console.log('📁 Created empty backup file.');
    }
});