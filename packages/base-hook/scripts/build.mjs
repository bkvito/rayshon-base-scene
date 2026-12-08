import ts from 'typescript';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('..', import.meta.url));
const config = ts.readConfigFile(
  path.join(root, 'tsconfig.json'),
  ts.sys.readFile,
);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
const program = ts.createProgram(parsed.fileNames, parsed.options);
const errors = ts.getPreEmitDiagnostics(program);
if (errors.length) {
  console.error(
    ts.formatDiagnosticsWithColorAndContext(errors, {
      getCurrentDirectory: () => root,
      getCanonicalFileName: (p) => p,
      getNewLine: () => '\n',
    }),
  );
  process.exit(1);
}
program.emit();
// 原生 ESM 需要显式扩展名，发布产物不得依赖宿主的路径补全。
for (const name of await readdir(path.join(root, 'dist'))) {
  const file = path.join(root, 'dist', name);
  const source = await readFile(file, 'utf8');
  await writeFile(
    file,
    source
      .replace(
        /(from\s+['"]|import\(['"])(\.\/[^'"]+)(['"])/g,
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
