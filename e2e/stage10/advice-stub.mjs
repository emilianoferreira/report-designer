// Synthetic HTTPS provider for the isolated Compose project only.
import {createServer} from 'node:https';
import {readFileSync} from 'node:fs';

createServer({key:readFileSync('/tls/key'), cert:readFileSync('/tls/cert')}, async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const data = JSON.parse(body);
  if (req.method !== 'POST' || req.url !== '/v1/responses' ||
      req.headers.authorization !== 'Bearer synthetic-only' || data.store !== false ||
      data.model !== 'test-model' || !data.input.startsWith('Regla PAP-01.')) {
    res.writeHead(400).end();
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({status:'completed', output:[
    {type:'message', content:[{type:'output_text', text:'Synthetic advice'}]}
  ]}));
}).listen(443);
