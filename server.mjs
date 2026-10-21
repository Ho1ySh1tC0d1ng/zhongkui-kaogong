import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml'};
const allowed = new Set(['index.html','styles.css','app.js','domain.js','content.js','memory-ui.js']);
http.createServer(async (req,res) => {
  const name = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html';
  if (!allowed.has(name)) { res.writeHead(404); res.end('Not found'); return; }
  try {
    const body = await readFile(path.join(root,name));
    res.writeHead(200,{'Content-Type':types[path.extname(name)],'Cache-Control':'no-store'});
    res.end(body);
  } catch { res.writeHead(500); res.end('Unable to load file'); }
}).listen(Number(process.env.PORT || 8770),'127.0.0.1',() => {
  console.log('钟馗考公：http://127.0.0.1:' + (process.env.PORT || 8770));
});
