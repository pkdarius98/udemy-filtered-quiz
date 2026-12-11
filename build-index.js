#!/usr/bin/env node
/**
 * Sinh file chỉ mục `<cert>/index.json` từ `config.json` và các file đề gốc.
 * Cách dùng:
 *   node build-index.js          # Tạo index.json cho tất cả chứng chỉ trong certs.json
 *   node build-index.js <cert>   # Tạo index.json cho một chứng chỉ cụ thể
 */
const fs = require('fs');
const path = require('path');

const root = __dirname;
const args = process.argv.slice(2);
const certs = args.length
  ? args
  : JSON.parse(fs.readFileSync(path.join(root, 'certs.json'), 'utf8'));

for (const cert of certs) {
  const dir = path.join(root, cert);
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
  const index = {};
  let total = 0;

  for (const file of cfg.files || []) {
    const stem = file.replace(/\.[^.]+$/, '');
    const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const ids = (data.results || []).map(q => q.id);
    index[stem] = ids;
    total += ids.length;
  }

  const outPath = path.join(dir, 'index.json');
  fs.writeFileSync(outPath, JSON.stringify(index) + '\n');
  console.log(`${cert}/index.json: ${Object.keys(index).length} đề, ${total} câu (${fs.statSync(outPath).size} bytes)`);
}
