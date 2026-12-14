from pathlib import Path
import json, os, sys, re, subprocess, tarfile
P=Path
os.chdir(P(__file__).resolve().parents[1])
pkg=json.loads(P('package.json').read_text())
parts=['core','startup','page','actions','network','lifecycle']
code='\n'.join(P('view/'+s+'.js').read_text() for s in parts).replace('__VERSION__',pkg['version'])
watch=P('view/hold.sh').read_text()
assert 'HOLD108' in watch
subprocess.run(['sh','-n'],input=watch,text=True,check=True)
code=code.replace('/*HOLD_SOURCE*/null',json.dumps(watch))
html=P('view/template.html').read_text()
assert re.findall(r'class="caption[^"\n]*">([^<]+)',html)==['工具','屏幕帧率','开机保持帧率','状态监控']
assert html.count('class="card about"')==1 and html.index('class="card about"')>html.index('状态监控') and 'aboutWrap' in html
assert '.test {width:100%' in P('src/pages/index/index.less').read_text()
assert 'v-if="driveOn"' in html and 'driveFlip ?' in html
# A local file is optional. Never read private historical archives during a public build.
settings={"base_url":"", "upload_secret":""}
config=P(os.getenv('PENSCHEDULER_CONFIG','config.local.json'))
if config.exists():
    settings.update(json.loads(config.read_text()))
base=str(settings['base_url']).rstrip('/')
if base and not re.fullmatch(r'https://[a-zA-Z0-9.-]+(?::[0-9]{1,5})?',base):
    raise SystemExit('base_url must be an HTTPS origin')
secret='const UPLOAD_SECRET = '+json.dumps(str(settings['upload_secret']))
code=code.replace('/*SERVICE_ORIGIN*/""',json.dumps(base))
check=subprocess.run(['node','--input-type=module','--check'],input=code,text=True)
check.check_returncode()
P('src/pages/index/index.vue').write_text(html+'\n<script>\n'+code.replace('const RELEASE',secret+'\nconst RELEASE')+'\n</script>\n<style lang="less" scoped>\n@import "./index.less";\n</style>\n')
print('PASS page assembly, fixed card order, redraw driver, JS syntax',pkg['version'])
