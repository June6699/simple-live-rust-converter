const fs = require('node:fs');
const path = require('node:path');

const dir = __dirname;
let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(dir, 'converter.js'), 'utf8');
const tag = '<script src="./converter.js"></script>';

if (!html.includes(tag)) {
  throw new Error('未找到 converter.js 引用标签');
}

html = html.replace(tag, `<script>\n${js}\n</script>`);
const output = path.join(dir, 'SimpleLive-Rust转换器.html');
fs.writeFileSync(output, html, 'utf8');
console.log(output, Buffer.byteLength(html), 'bytes');
