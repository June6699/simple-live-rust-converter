#!/usr/bin/env node
// 用法：
// node convert-cli.js 输入.json [输出.json] [--history|--keywords]
const fs = require('node:fs');
const path = require('node:path');
const { convertText } = require('./converter');

const args = process.argv.slice(2);
const history = args.includes('--history');
const keywords = args.includes('--keywords') || args.includes('--shield');
const positional = args.filter((arg) => !arg.startsWith('--'));
const [inputPath, outputArg] = positional;

if (!inputPath) {
  console.error('用法: node convert-cli.js <输入.json> [输出.json] [--history|--keywords]');
  process.exit(1);
}

const kind = keywords ? 'keywords' : history ? 'history' : 'favorites';
const outputPath = outputArg || inputPath.replace(/\.json$/i, '') + `-rust-${kind}.json`;
const text = fs.readFileSync(inputPath, 'utf8');
const result = convertText(text, { kind });

fs.writeFileSync(outputPath, result.json, 'utf8');

console.log(JSON.stringify({
  output: path.resolve(outputPath),
  total: result.total,
  accepted: result.accepted,
  skipped: result.skipped,
  reasons: result.reasons,
  fixedId: result.fixedId,
  omittedTime: result.omittedTime,
  multiTagUsers: result.multiTagUsers,
  regexConverted: result.regexConverted,
  truncated: result.truncated,
  excludedUsers: result.excludedUsers,
  excludedPresets: result.excludedPresets,
  bytes: result.bytes,
  tooLarge: result.tooLarge,
}, null, 2));

if (result.tooLarge) process.exitCode = 2;
