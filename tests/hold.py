"""Run hold.sh in a private directory with fake process records and transport."""
import os, tempfile, socket, subprocess, time, pathlib, shutil
P=pathlib.Path
src=P('view/hold.sh').read_text()
with tempfile.TemporaryDirectory(dir='/tmp') as base:
    d=P(base); sock=socket.socket(socket.AF_UNIX); sock.bind(base+'/test.sock')
    def executable(name,code):
        f=d/name;f.write_text(code);f.chmod(0o700)
    executable('pidof','#!/bin/sh\ncat pid\n')
    executable('curl','''#!/bin/sh
printf '%s\\n' "$*" >> calls
if [ -e reject ];then echo '{"ret":1}';else echo '{"ret": 0}';fi
''')
    executable('boot.sh',src.replace('__DIR__',base).replace('/proc/$pid/stat',base+'/$pid.stat').replace('/var/run/miniapp-dbg.socket',base+'/test.sock').replace('sleep 4','sleep 0.08').replace('sleep 3','sleep 0.06').replace('sleep "$delay"','sleep 0.08'))
    def put(name,v):
        f=d/(name+'.new');f.write_text(str(v)+'\n');f.replace(d/name)
    def setup(pid,start,level):
        put('target_fps',level);put(str(pid)+'.stat',' '.join([str(pid),'(miniapp)','S']+['0']*18+[str(start),'0']));put('pid',pid)
    def start(*args):return subprocess.Popen(['sh','boot.sh',*args],env=dict(os.environ,PATH=base+':'+os.environ['PATH']),cwd=d)
    def calls():return (d/'calls').read_text().splitlines() if (d/'calls').exists() else []
    def until(test,limit=4):
        end=time.monotonic()+limit
        while time.monotonic()<end:
            if test():return
            time.sleep(.02)
        raise AssertionError((calls(),[f.name for f in d.iterdir()]))
    def status():return (d/'hold.status').read_text().strip() if (d/'hold.status').exists() else ''
    setup(88,111,60);p=start('applied')
    try:
        until(lambda:status()=='88-111 1');assert not calls()
        assert start().wait(timeout=3)==0;assert not calls()
        setup(99,222,48);(d/'88.stat').unlink();until(lambda:status()=='99-222 1')
        assert len(calls())==1 and '"48"' in calls()[0]
        setup(99,333,45);until(lambda:status()=='99-333 1');time.sleep(.35)
        assert len(calls())==2 and '"45"' in calls()[1]
        print('PASS single instance, simulated reload, PID reuse, no duplicate submissions')
        (d/'test.sock').rename(d/'off.sock');setup(99,444,30);time.sleep(.14);(d/'off.sock').rename(d/'test.sock')
        until(lambda:status()=='99-444 1');assert len(calls())==3
        (d/'boot.sh').rename(d/'boot.sh.disabled');assert p.wait(timeout=3)==0
        print('PASS delayed socket, latest saved level, disable stops worker')
        (d/'boot.sh.disabled').rename(d/'boot.sh');put('reject','1');p=start();assert p.wait(timeout=4)==1
        assert len(calls())==7 and status()=='99-444 0';print('PASS cold startup bounded to four failed attempts')
    finally:
        if p.poll() is None:p.terminate();p.wait(timeout=3)
        sock.close()
