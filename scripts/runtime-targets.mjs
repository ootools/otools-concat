/** Architecture/toolchain policy shared by locked builders and native certification. */
import path from 'node:path';

export function macOSRuntimeTarget(architecture = process.arch) {
  if (!['arm64', 'x64'].includes(architecture)) throw new Error(`Unsupported macOS architecture: ${architecture}`);
  const intel = architecture === 'x64';
  return { suffix: intel ? 'macos-intel' : 'macos', architecture, clangArch: intel ? 'x86_64' : 'arm64',
    host: intel ? 'x86_64-apple-darwin' : 'aarch64-apple-darwin', ffmpegArch: intel ? 'x86_64' : 'aarch64' };
}

export function portableRuntimeTarget(suffix, llvmMingwRoot = process.env.LLVM_MINGW_ROOT) {
  const targets = {
    linux: { os:'linux', arch:'x64', host:'x86_64-linux-gnu', prefix:'', targetOS:'linux', ffmpegArch:'x86_64' },
    'linux-arm': { os:'linux', arch:'arm64', host:'aarch64-linux-gnu', prefix:'', targetOS:'linux', ffmpegArch:'aarch64' },
    windows: { os:'win32', arch:'x64', host:'x86_64-w64-mingw32', prefix:'x86_64-w64-mingw32-', targetOS:'mingw32', ffmpegArch:'x86_64' },
    'windows-arm': { os:'win32', arch:'arm64', host:'aarch64-w64-mingw32', prefix:llvmMingwRoot ? path.join(llvmMingwRoot,'bin','aarch64-w64-mingw32-') : 'aarch64-w64-mingw32-', targetOS:'mingw32', ffmpegArch:'aarch64' },
  };
  if (!targets[suffix]) throw new Error(`Unsupported portable target: ${suffix}`);
  return targets[suffix];
}

export function requireNativeTarget(suffix, platform = process.platform, architecture = process.arch) {
  const target = suffix.startsWith('macos')
    ? {os:'darwin',arch:suffix === 'macos' ? 'arm64' : 'x64'} : portableRuntimeTarget(suffix);
  if (!['macos','macos-intel','windows','windows-arm','linux','linux-arm'].includes(suffix) || target.os !== platform || target.arch !== architecture) {
    throw new Error(`Runtime ${suffix} requires its native OS/architecture; got ${platform}/${architecture}`);
  }
  return target;
}
