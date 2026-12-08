import ts from 'typescript';
import { readFile, writeFile, readdir, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('..', import.meta.url));
const config = ts.readConfigFile(
  path.join(root, 'tsconfig.json'),
  ts.sys.readFile,
);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
const program = ts.createProgram(parsed.fileNames, {
  ...parsed.options,
  listEmittedFiles: true,
});
function checkDiagnostics(errors) {
  if (errors.length) {
    console.error(ts.formatDiagnosticsWithColorAndContext(errors, {
      getCurrentDirectory: () => root,
      getCanonicalFileName: (p) => p,
      getNewLine: () => '\n',
    }));
    process.exit(1);
  }
}
checkDiagnostics(ts.getPreEmitDiagnostics(program));
const emitted = program.emit();
checkDiagnostics(emitted.diagnostics);
if (emitted.emitSkipped) throw new Error('TypeScript 未生成构建产物');
// 本轮输出清单用于识别已迁移的模块，避免打包时夹带旧目录中的 JS 和声明。
const emittedFiles = new Set(emitted.emittedFiles.map((name) => path.resolve(name)));
const dist = path.join(root, 'dist');
for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.(?:js|d\.ts)$/.test(entry.name)) continue;
  const file = path.join(entry.parentPath, entry.name);
  if (!emittedFiles.has(file)) {
    await unlink(file);
    continue;
  }
  // 原生 ESM 和 NodeNext 声明都需要显式扩展名，跨目录引用也要指向对应的 JS。
  const source = await readFile(file, 'utf8');
  await writeFile(
    file,
    source
      .replace(
        /(from\s+['"]|import\(['"])(\.{1,2}\/[^'"]+)(['"])/g,
        (_, lead, target, tail) =>
          lead + (target.endsWith('.js') ? target : target + '.js') + tail,
      )
      .replace(
        /dayjs\/plugin\/(isSameOrBefore|isSameOrAfter)(['"])/g,
        'dayjs/plugin/$1.js$2',
      ),
  );
}
console.log('Built strict ESM and declarations');
