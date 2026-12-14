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
    raise SystemExit('Use --qjsc to build the formal bytecode compiler. Native research is on development/own-native-module.')
