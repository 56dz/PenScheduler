from pathlib import Path
import os, subprocess
root=Path(__file__).resolve().parents[1]
cli=(root/'node_modules/aiot-vue-cli').resolve()
if not (cli/'package.json').is_file():raise SystemExit('Run pnpm install --frozen-lockfile first')
patches={
 'src/libs/rollup.config.js':[
  ('commonjs(),',"commonjs(),require('@rollup/plugin-typescript')(),"),
  ('const replaceValues = {}',"const replaceValues = { 'defineComponent': '' }")],
 'web-loaders/falcon-vue-loader/lib/parser.js':[("compiler.parseComponent(content, { pad: 'line' })","compiler.parse(content, { pad: 'line' }).descriptor")],
 'cli-libs/index.js':[("path.resolve(__dirname, './vue/packages/vue-template-compiler/index.js')","'@vue/compiler-sfc'")],
 'src/libs/parser.js':[("compiler.parseComponent(content, { pad: true })","compiler.parse(content, { pad: true }).descriptor")],
 'web-loaders/falcon-vue-loader/lib/template-compiler/index.js':[('compiler.compile','compiler.compileTemplate')]
}
for name,changes in patches.items():
 p=cli/name;s=p.read_text()
 for old,new in changes:
  if new in s:continue
  if old not in s:raise SystemExit('Unsupported CLI revision: '+name)
  s=s.replace(old,new)
 p.write_text(s)
print('PASS aiot-vue-cli Vue 3 compatibility patches')
if os.uname().machine in ('aarch64','arm64'):
 source=os.environ.get('QJSC_PATH')
 if source:
  import shutil
  dest=cli/'cli-libs/aiot-qjsc-tool/assets/bin/linux/qjsc20200705'
  shutil.copyfile(source,dest);dest.chmod(0o755)
  print('Installed explicitly supplied ARM64 QuickJS compiler')
 else:
  print('ARM64: ensure CLI qjsc20200705 is native; set QJSC_PATH when preparing a fresh install')
