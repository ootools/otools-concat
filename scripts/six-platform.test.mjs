import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { macOSRuntimeTarget, portableRuntimeTarget, requireNativeTarget } from './runtime-targets.mjs';
import { ffmpegMakeTargets, parseDependencies } from './portable-runtime.mjs';
import { validateRuntimeMetadata } from './runtime-metadata.mjs';

test('macOS settings retain deployment policy while selecting actual Intel or Apple CPU', () => {
  assert.deepEqual(macOSRuntimeTarget('x64'), {suffix:'macos-intel',architecture:'x64',clangArch:'x86_64',host:'x86_64-apple-darwin',ffmpegArch:'x86_64'});
  assert.equal(macOSRuntimeTarget('arm64').suffix,'macos');
  assert.equal(macOSRuntimeTarget('arm64').clangArch,'arm64');
  assert.throws(()=>macOSRuntimeTarget('ia32'),/Unsupported/);
});
test('portable runtime settings identify four actual native targets', () => {
  assert.equal(portableRuntimeTarget('linux-arm').arch,'arm64');
  assert.equal(portableRuntimeTarget('linux-arm').ffmpegArch,'aarch64');
  assert.equal(portableRuntimeTarget('windows-arm','/opt/llvm-mingw').prefix,path.join('/opt/llvm-mingw','bin','aarch64-w64-mingw32-'));
  assert.equal(portableRuntimeTarget('windows-arm').os,'win32');
  assert.equal(portableRuntimeTarget('windows').arch,'x64');
  assert.throws(()=>portableRuntimeTarget('unsupported'),/Unsupported/);
  assert.doesNotThrow(()=>requireNativeTarget('windows-arm','win32','arm64'));
  assert.throws(()=>requireNativeTarget('windows-arm','win32','x64'),/native/);
  assert.throws(()=>requireNativeTarget('linux-arm','linux','x64'),/native/);
});
test('Windows ARM uses PE executables and Windows system DLL policy', () => {
  assert.deepEqual(ffmpegMakeTargets('windows-arm'),['ffmpeg.exe','ffprobe.exe']);
  assert.deepEqual(parseDependencies('windows-arm',' DLL Name: KERNEL32.dll\n DLL Name: api-ms-win-crt-runtime-l1-1-0.dll'),['KERNEL32.dll','api-ms-win-crt-runtime-l1-1-0.dll']);
  assert.throws(()=>parseDependencies('windows-arm',' DLL Name: libwinpthread-1.dll'),/external/);
  assert.throws(()=>parseDependencies('linux-arm',' (NEEDED) Shared library: [libx264.so.164]'),/external/);
});
test('runtime metadata rejects a different architecture before checksums or packaging', async () => {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'concat-arch-'));
  try {
    await fs.mkdir(path.join(root,'resources/ffmpeg/linux-arm'),{recursive:true});
    await fs.writeFile(path.join(root,'resources/ffmpeg/linux-arm/runtime.json'),JSON.stringify({platform:'linux-arm',architecture:'x64',source:{},configure:'--enable-gpl',license:'GPL-3.0-or-later'}));
    await assert.rejects(validateRuntimeMetadata(root,{suffix:'linux-arm',os:'linux',arch:'arm64'}),/architecture/);
  } finally { await fs.rm(root,{recursive:true,force:true}); }
});

test('release workflow uses native runners for every new architecture and verifies all six packages', async () => {
  const workflow = await fs.readFile(new URL('../.github/workflows/release-plugin.yml',import.meta.url),'utf8');
  for (const runner of ['macos-15','macos-15-intel','windows-2022','windows-11-arm','ubuntu-22.04','ubuntu-24.04-arm']) assert.ok(workflow.includes(runner),`Missing native runner ${runner}`);
  assert.match(workflow,/for platform in macos macos-intel windows windows-arm linux linux-arm;/);
  assert.match(workflow,/e7a15a49a2ea95e9f3d8a9d0cfabe5052a4b10fb4777cc54de5a8c27b64bb701/);
  assert.match(workflow,/macos-intel[\s\S]*npm run smoke:webview/);
});

test('all six publication URLs follow the existing platform matrix', async () => {
  const {marketPayload} = await import('./publish-market.mjs');
  const {PLATFORM_TARGETS} = await import('./platform-packages.mjs');
  const p=marketPayload({packid:'otools-concat',version:'0.1.3',entry:'dist/index.html'},'ootools/otools-concat','plugin-otools-concat-v0.1.3','0.1.3',{platformPackages:true,platforms:PLATFORM_TARGETS.map(t=>t.suffix)});
  for (const t of PLATFORM_TARGETS) assert.ok(p[t.field].endsWith(`-${t.suffix}.oplg`));
  assert.equal(p.packageUrl,'');
});

test('architecture headers reject x64 binaries relabeled as ARM on every OS', async () => {
  const {verifyExecutable} = await import('./package-common.mjs');
  const {platforms} = await import('./package-common.mjs');
  for (const target of platforms) {
    const bytes=Buffer.alloc(128);
    if (target.os==='darwin') { bytes.writeUInt32LE(0xfeedfacf); bytes.writeUInt32LE(target.arch==='arm64'?0x100000c:0x1000007,4); bytes.writeUInt32LE(2,12); }
    else if (target.os==='win32') { bytes.write('MZ');bytes.writeUInt32LE(64,0x3c);bytes.write('PE\0\0',64);bytes.writeUInt16LE(target.arch==='arm64'?0xaa64:0x8664,68);bytes.writeUInt16LE(2,86); }
    else { bytes.writeUInt32BE(0x7f454c46);bytes[4]=2;bytes[5]=1;bytes.writeUInt16LE(2,16);bytes.writeUInt16LE(target.arch==='arm64'?183:62,18); }
    assert.doesNotThrow(()=>verifyExecutable(bytes,target));
    assert.throws(()=>verifyExecutable(bytes,{...target,arch:target.arch==='arm64'?'x64':'arm64'}),/architecture mismatch/);
  }
});
