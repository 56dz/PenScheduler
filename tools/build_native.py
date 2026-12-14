from pathlib import Path
import subprocess, os, hashlib, struct, re
root=Path(__file__).resolve().parents[1]
os.chdir(root)
out=root/'.build/native/libjsapi_penscheduler.so';out.parent.mkdir(parents=True,exist_ok=True)
compiler=os.environ.get('AARCH64_CC','')
if compiler:
 cmd=[compiler]
elif subprocess.call(['sh','-c','command -v zig >/dev/null'])==0:
 cmd=['zig','cc','-target','aarch64-linux-gnu.2.17']
else:
 raise SystemExit('Install Zig 0.13.0 or explicitly provide a glibc 2.17 compatible AARCH64_CC')
flags=['-std=c11','-O2','-fPIC','-shared','-Wall','-Wextra','-Werror','-Wno-unused-parameter','-Wno-cast-function-type','-Wl,-soname,libjsapi_penscheduler.so','-o',str(out),'native/penscheduler.c','-lpthread']
subprocess.run(cmd+flags,check=True)
b=out.read_bytes();assert b[:4]==b'\x7fELF' and struct.unpack_from('<H',b,18)[0]==183
needed=subprocess.check_output(['readelf','-Wd',out],text=True)
assert all(x in ['libc.so.6','libpthread.so.0'] for x in re.findall(r'Shared library: \[(.*?)\]',needed))
versions=subprocess.check_output(['readelf','-WV',out],text=True)
assert not re.search(r'(GLIBCXX|MUSL|Android)',versions)
for v in re.findall(r'Name: GLIBC_([0-9.]+)',versions):assert tuple(map(int,v.split('.')))<=(2,17),v
exports=subprocess.check_output(['readelf','-Ws',out],text=True)
for x in ['custom_init_jsapis','jsapi_check_unload']:assert x in exports
print('PASS AArch64/glibc native build',out.name,len(b),hashlib.sha256(b).hexdigest())
