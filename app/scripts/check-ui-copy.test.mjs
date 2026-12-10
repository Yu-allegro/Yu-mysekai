import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanDirectory, scanSource } from './check-ui-copy.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appSrcDir = path.resolve(__dirname, '..', 'src');

test('scans real app/src with zero violations', () => {
  const violations = scanDirectory(appSrcDir);
  assert.deepEqual(violations, []);
});

test('catches jargon, literal backticks, internal files, and backend enums in JSX/attributes/notices', () => {
  const sample = `
import React from 'react';
export function Demo({ ok, name }: { ok: boolean; name: string }) {
  const setImportNotice = (msg: string) => msg;
  const onSync = () => {
    setImportNotice('读取 server.json 或 assets_http 失败');
  };
  return (
    <div title={\`检查 SHA-256 与 OTA 更新\`}>
      <input placeholder="不要输入 \`config.json\`" aria-label="查看对比蒸馏卡" />
      <span>{ok ? '当前处于 spawned 状态' : \`同步 \${name} 到 web_auth\`}</span>
      <p>不支持 wall_appearance 或 mysekai-state.json 壳层提示</p>
    </div>
  );
}
`;
  const violations = scanSource(sample, 'Demo.tsx');
  const byToken = new Map(violations.map((v) => [`${v.token}|${v.rule}`, v.line]));

  assert.equal(byToken.get('server.json|internal_file'), 6);
  assert.equal(byToken.get('assets_http|backend_enum'), 6);
  assert.equal(byToken.get('SHA-256|en_jargon'), 9);
  assert.equal(byToken.get('OTA|en_jargon'), 9);
  assert.equal(byToken.get('`|backtick'), 10);
  assert.equal(byToken.get('config.json|internal_file'), 10);
  assert.equal(byToken.get('对比蒸馏卡|zh_jargon'), 10);
  assert.equal(byToken.get('spawned|backend_enum'), 11);
  assert.equal(byToken.get('web_auth|backend_enum'), 11);
  assert.equal(byToken.get('wall_appearance|backend_enum'), 12);
  assert.equal(byToken.get('mysekai-state.json|internal_file'), 12);
  assert.equal(byToken.get('壳层|zh_jargon'), 12);
});

test('ignores non-UI code, template syntax backticks, className, object keys, and honors inline allow', () => {
  const sample = `
import React, { useState } from 'react';
const STATUS_LABELS = {
  spawned: '可采集',
  wall_appearance: '墙纸外观',
};
export function Clean({ t }: { t: string }) {
  const [state, setState] = useState('pending');
  const setCfgNotice = (msg: string) => msg;
  const internalUrl = '/data/mysekai-state.json';
  return (
    <div className={\`px-2 \${state}\`} data-key="userMysekaiFixtures">
      <span>{\`同步于 \${t}\`}</span>
      <button onClick={() => setState('spawned')}>同步数据</button>
      <button onClick={() => setCfgNotice('已填入连接信息')}>导入</button>
      <span>{STATUS_LABELS.spawned}</span>
      <span>允许 \`特例\`</span> {/* ui-copy: ok */}
      <input placeholder="特例 OTA 提示" /> // ui-copy: ok
    </div>
  );
}
`;
  const violations = scanSource(sample, 'Clean.tsx');
  assert.deepEqual(violations, []);
});
