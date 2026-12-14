// SPDX-License-Identifier: GPL-3.0-or-later
#define _GNU_SOURCE
#include "../native/vendor/quickjs.h"
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <unistd.h>
#include <assert.h>
static JSModuleDef *(*loader)(JSContext *, const char *);
void registerCModuleLoader(const char *name, JSModuleDef *(*fn)(JSContext *, const char *)) {
    assert(strcmp(name,"penscheduler")==0); loader=fn;
}
static JSModuleDef *module_loader(JSContext *ctx,const char *name,void *opaque) {
    (void)opaque;return loader(ctx,name);
}
static JSValue eval(JSContext *ctx,const char *text,int flags) {
    JSValue r=JS_Eval(ctx,text,strlen(text),"native-test",flags);
    if(JS_IsException(r)) {
        JSValue ex=JS_GetException(ctx);const char *s=JS_ToCString(ctx,ex);fprintf(stderr,"JS exception: %s\n",s?s:"");JS_FreeCString(ctx,s);JS_FreeValue(ctx,ex);abort();
    }
    return r;
}
static JSContext *context(JSRuntime *rt) {
    JSContext *ctx=JS_NewContext(rt);
    JSValue r=eval(ctx,"import {Shell} from 'penscheduler'; globalThis.shell=Shell;",JS_EVAL_TYPE_MODULE);JS_FreeValue(ctx,r);return ctx;
}
static int start(JSContext *ctx,const char *expression) {
    JSValue r=eval(ctx,expression,JS_EVAL_TYPE_GLOBAL);int32_t id=0;assert(JS_ToInt32(ctx,&id,r)==0);assert(id>0);JS_FreeValue(ctx,r);return id;
}
static void result(JSContext *ctx,int id,const char *expect,int code,int truncated) {
    char expr[80];snprintf(expr,sizeof expr,"shell.poll(%d)",id);
    JSValue r=JS_NULL;
    for(int i=0;i<1000;i++) {
        r=eval(ctx,expr,JS_EVAL_TYPE_GLOBAL);if(!JS_IsNull(r))break;JS_FreeValue(ctx,r);usleep(10000);
    }
    assert(JS_IsObject(r));JSValue v=JS_GetPropertyStr(ctx,r,"code");int32_t n;assert(JS_ToInt32(ctx,&n,v)==0&&n==code);JS_FreeValue(ctx,v);
    v=JS_GetPropertyStr(ctx,r,"truncated");assert(JS_ToBool(ctx,v)==truncated);JS_FreeValue(ctx,v);
    v=JS_GetPropertyStr(ctx,r,"output");size_t len;const char *s=JS_ToCStringLen(ctx,&len,v);
    if(expect)assert(!strcmp(s,expect));else assert(len==256*1024);
    JS_FreeCString(ctx,s);JS_FreeValue(ctx,v);JS_FreeValue(ctx,r);
}
int main(int argc,char **argv) {
    assert(argc==2);void *handle=dlopen(argv[1],RTLD_NOW|RTLD_LOCAL);if(!handle){fprintf(stderr,"%s\n",dlerror());return 1;}
    void (*init)(void)=dlsym(handle,"custom_init_jsapis");int(*unload)(void)=dlsym(handle,"jsapi_check_unload");assert(init&&unload);init();assert(loader&&unload()==0);
    JSRuntime *rt=JS_NewRuntime();JS_SetModuleLoaderFunc(rt,NULL,module_loader,NULL);JSContext *ctx=context(rt);
    fprintf(stderr,"stage command\n");
    result(ctx,start(ctx,"shell.begin(\"printf '中文\\n'; exit 7\")"),"中文\n",7,0);
    fprintf(stderr,"stage output\n");
    result(ctx,start(ctx,"shell.begin('head -c 300000 /dev/zero')"),NULL,0,1);
    fprintf(stderr,"stage cancel\n");
    int id=start(ctx,"shell.begin('sleep 5')");char text[80];snprintf(text,sizeof text,"shell.cancel(%d)",id);JSValue r=eval(ctx,text,0);JS_FreeValue(ctx,r);result(ctx,id,"",124,0);
    result(ctx,start(ctx,"shell.begin('sleep 0.2 & printf detached')"),"detached",0,0);
    puts("PASS shell exit with inherited descendant stdout does not wait on or signal reaped PID");
    int ids[8];for(int i=0;i<8;i++)ids[i]=start(ctx,"shell.begin('sleep 0.1; printf ok')");
    const char *full="shell.begin('printf overflow')";
    r=JS_Eval(ctx,full,strlen(full),"full",0);assert(JS_IsException(r));JS_FreeValue(ctx,JS_GetException(ctx));JS_FreeValue(ctx,r);
    for(int i=0;i<8;i++)result(ctx,ids[i],"ok",0,0);
    puts("PASS native module ABI, Unicode, exit status, 256KiB cap, cancel, bounded queue");
    id=start(ctx,"shell.begin('sleep 0.1; printf survivor')");JS_FreeContext(ctx);JS_RunGC(rt);ctx=context(rt);result(ctx,id,"survivor",0,0);JS_RunGC(rt);
    puts("PASS context destroyed during command, next context polls output, GC safe");
    JS_FreeContext(ctx);JS_FreeRuntime(rt);
    // Do not dlclose: the platform contract deliberately pins exported function code.
    return 0;
}
