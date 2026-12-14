from pathlib import Path
import os, subprocess, hashlib, tarfile, urllib.request, shutil
root=Path(__file__).resolve().parents[1];os.chdir(root)
work=root/'.build/quickjs';archive=root/'.build/quickjs-2020-07-05.tar.xz';work.mkdir(parents=True,exist_ok=True)
expected='63e9f77a4283cede6b37b75dbbe85cb57edc7dd646367650ac2901d9ef268a99'
if not archive.exists():
    local=os.environ.get('QUICKJS_ARCHIVE')
    if local:shutil.copyfile(local,archive)
    else:urllib.request.urlretrieve('https://bellard.org/quickjs/quickjs-2020-07-05.tar.xz',archive)
assert hashlib.sha256(archive.read_bytes()).hexdigest()==expected
if not (work/'quickjs.c').exists():
    with tarfile.open(archive) as t:
        for m in t:
            parts=Path(m.name).parts
            if len(parts)==2 and m.isfile():
                (work/parts[-1]).write_bytes(t.extractfile(m).read())
if '--qjsc' in __import__('sys').argv:
    out=work/'qjsc'
    subprocess.run(['cc','-O2','-D_GNU_SOURCE','-DCONFIG_VERSION="2020-07-05"','-o',str(out),*[str(work/x)for x in ['qjsc.c','quickjs.c','libregexp.c','libunicode.c','cutils.c','quickjs-libc.c']],'-lm','-ldl','-lpthread'],check=True)
    print(out)
else:
    flags=['-std=c11','-O1','-Wno-unused-parameter','-Wno-cast-function-type']
    out=root/'.build/native-test';lib=root/'.build/native/libps-host.so';lib.parent.mkdir(exist_ok=True)
    subprocess.run(['cc',*flags,'-fPIC','-shared','-o',str(lib),'native/penscheduler.c','-lpthread'],check=True)
    subprocess.run(['cc',*flags,'-D_GNU_SOURCE','-DCONFIG_VERSION="2020-07-05"','-rdynamic','-o',str(out),'tests/native.c',*[str(work/x)for x in ['quickjs.c','libregexp.c','libunicode.c','cutils.c']],'-lm','-ldl','-lpthread'],check=True)
    subprocess.run([out,lib],check=True,timeout=30)
