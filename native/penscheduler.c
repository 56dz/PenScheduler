// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 VFearIE
// Command jobs contain no JSContext or JSValue. Only the owner thread polls them.
#define _GNU_SOURCE
#include "vendor/quickjs.h"
#include <pthread.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <poll.h>
#include <unistd.h>
#include <fcntl.h>
#include <signal.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <stdint.h>
#include <time.h>
#include <dirent.h>
#include <sys/syscall.h>
extern char **environ;

#define JOBS 8
#define OUTPUT_LIMIT (256 * 1024)
#define COMMAND_LIMIT (64 * 1024)
#define DEADLINE_MS 35000
#define TTL_MS 60000
static pthread_mutex_t mutex = PTHREAD_MUTEX_INITIALIZER;
static uint32_t next_id = 1;
typedef struct {
    uint32_t id;
    int used, done, cancel, code, truncated;
    char *command, *output;
    size_t length;
    int64_t created, finished;
} Job;
static Job jobs[JOBS];
static int64_t clock_ms(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (int64_t)t.tv_sec * 1000 + t.tv_nsec / 1000000;
}
static void reset(Job *j) {
    free(j->command); free(j->output);
    memset(j, 0, sizeof(*j));
}
static int cancelled(Job *j) {
    pthread_mutex_lock(&mutex);
    int c = j->cancel;
    pthread_mutex_unlock(&mutex);
    return c;
}
static void *worker(void *arg) {
    Job *j = arg;
    int pipes[2] = {-1, -1}, status = 0, code = -1, trunc = 0;
    size_t count = 0;
    char *buffer = malloc(OUTPUT_LIMIT + 1);
    pid_t child = -1;
    if (!buffer || pipe2(pipes, O_CLOEXEC) != 0) goto finish;
    int inherited[4096], inherited_count = 0;
    DIR *fds = opendir("/proc/self/fd");
    if (!fds) goto finish;
    struct dirent *entry;
    while ((entry = readdir(fds)) != NULL) {
        char *end; long fd = strtol(entry->d_name, &end, 10);
        if (*end || fd < 3) continue;
        if (inherited_count >= 4096) { closedir(fds); goto finish; }
        inherited[inherited_count++] = (int)fd;
    }
    closedir(fds);
    char *const args[] = {"sh", "-c", j->command, NULL};
    child = fork();
    if (child == 0) {
        // No allocation or mutex use in the forked child of a multi-threaded host.
        setpgid(0, 0);
        dup2(pipes[1], STDOUT_FILENO);
        int nullfd = open("/dev/null", O_WRONLY);
        if (nullfd >= 0) { dup2(nullfd, STDERR_FILENO); close(nullfd); }
        // Do not leak the host application's sockets or files into /bin/sh.
#ifdef SYS_close_range
        if (syscall(SYS_close_range, 3u, ~0u, 0u) != 0)
#endif
        for (int i = 0; i < inherited_count; i++) close(inherited[i]);
        execve("/bin/sh", args, environ);
        _exit(127);
    }
    if (child < 0) goto finish;
    setpgid(child, child);
    close(pipes[1]); pipes[1] = -1;
    fcntl(pipes[0], F_SETFL, fcntl(pipes[0], F_GETFL) | O_NONBLOCK);
    int eof = 0, exited = 0, expired = 0, owned = 1;
    int64_t until = clock_ms() + DEADLINE_MS;
    while (!eof || !exited) {
        if (!expired && (cancelled(j) || clock_ms() >= until)) {
            expired = 1;
            // Check ownership while retaining the child's wait record. Never signal a reaped PID.
            siginfo_t info = {0};
            if (waitid(P_PID, child, &info, WEXITED | WNOHANG | WNOWAIT) == 0) {
                if (getpgid(child) == child) kill(-child, SIGKILL);
                kill(child, SIGKILL);
            } else if (errno == ECHILD) { owned = 0; exited = 1; }
        }
        struct pollfd p = {pipes[0], POLLIN | POLLHUP, 0};
        poll(&p, 1, 40);
        if (!eof) {
            for (int batch = 0; batch < 16; batch++) {
                char temp[4096];
                ssize_t n = read(pipes[0], temp, sizeof(temp));
                if (n > 0) {
                    size_t available = OUTPUT_LIMIT - count;
                    size_t keep = (size_t)n > available ? available : (size_t)n;
                    if (keep) memcpy(buffer + count, temp, keep);
                    count += keep;
                    if (keep < (size_t)n) trunc = 1;
                } else if (n == 0) { eof = 1; break; }
                else if (errno == EINTR) continue;
                else if (errno == EAGAIN) break;
                else { eof = 1; break; }
            }
        }
        if (!exited) {
            siginfo_t info = {0};
            int r = waitid(P_PID, child, &info, WEXITED | WNOHANG | WNOWAIT);
            if (r == 0 && info.si_pid == child) exited = 1;
            else if (r < 0 && errno == ECHILD) { owned = 0; exited = 1; }
            // A background descendant may keep stdout open. The command ends with its shell.
            if (exited) eof = 1;
        }
        if (expired && exited) { eof = 1; break; }
    }
    if (owned) {
        pid_t r;
        do { r = waitpid(child, &status, 0); } while (r < 0 && errno == EINTR);
        if (r != child) owned = 0;
    }
    code = expired ? 124 : !owned ? -1 : WIFEXITED(status) ? WEXITSTATUS(status) : WIFSIGNALED(status) ? 128 + WTERMSIG(status) : -1;
finish:
    if (pipes[0] >= 0) close(pipes[0]);
    if (pipes[1] >= 0) close(pipes[1]);
    if (buffer) buffer[count] = 0;
    pthread_mutex_lock(&mutex);
    free(j->command); j->command = NULL;
    j->output = buffer; j->length = count; j->code = code; j->truncated = trunc;
    j->done = 1; j->finished = clock_ms();
    pthread_mutex_unlock(&mutex);
    return NULL;
}
static JSValue begin(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv) {
    (void)self;
    if (argc != 1 || !JS_IsString(argv[0])) return JS_ThrowTypeError(ctx, "one command string required");
    size_t len;
    const char *str = JS_ToCStringLen(ctx, &len, argv[0]);
    if (!str) return JS_EXCEPTION;
    if (len == 0 || len > COMMAND_LIMIT || memchr(str, 0, len)) {
        JS_FreeCString(ctx, str); return JS_ThrowRangeError(ctx, "invalid command length");
    }
    char *cmd = malloc(len + 1);
    if (!cmd) { JS_FreeCString(ctx, str); return JS_ThrowOutOfMemory(ctx); }
    memcpy(cmd, str, len + 1); JS_FreeCString(ctx, str);
    pthread_mutex_lock(&mutex);
    Job *j = NULL;
    for (int i = 0; i < JOBS; i++) {
        if (jobs[i].used && jobs[i].done && clock_ms() - jobs[i].finished > TTL_MS) reset(&jobs[i]);
        if (!jobs[i].used && !j) j = &jobs[i];
    }
    if (!j) { pthread_mutex_unlock(&mutex); free(cmd); return JS_ThrowInternalError(ctx, "command queue full"); }
    uint32_t id;
    do {
        id = next_id++; if (next_id > INT32_MAX) next_id = 1;
        int collision = 0;
        for (int i = 0; i < JOBS; i++) if (jobs[i].used && jobs[i].id == id) collision = 1;
        if (!collision) break;
    } while (1);
    *j = (Job){.used = 1, .id = id, .command = cmd, .created = clock_ms()};
    pthread_t thread;
    int result = pthread_create(&thread, NULL, worker, j);
    if (result != 0) { reset(j); pthread_mutex_unlock(&mutex); return JS_ThrowInternalError(ctx, "could not create worker"); }
    pthread_detach(thread);
    pthread_mutex_unlock(&mutex);
    return JS_NewInt32(ctx, (int32_t)id);
}
static uint32_t job_id(int argc, JSValueConst *argv) {
    if (argc != 1 || JS_VALUE_GET_TAG(argv[0]) != JS_TAG_INT) return 0;
    int32_t id = JS_VALUE_GET_INT(argv[0]);
    return id > 0 ? (uint32_t)id : 0;
}
static Job *find(uint32_t id) {
    if (!id) return NULL;
    for (int i = 0; i < JOBS; i++) if (jobs[i].used && jobs[i].id == (uint32_t)id) return &jobs[i];
    return NULL;
}
static JSValue poll_job(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv) {
    (void)self;
    pthread_mutex_lock(&mutex);
    Job *j = find(job_id(argc, argv));
    if (!j) { pthread_mutex_unlock(&mutex); return JS_ThrowRangeError(ctx, "unknown command"); }
    if (!j->done) { pthread_mutex_unlock(&mutex); return JS_NULL; }
    // Copy ownership before creating JS values. Allocation/GC never runs under the native mutex.
    char *out = j->output; size_t len = j->length;
    int code = j->code, truncated = j->truncated;
    j->output = NULL; reset(j);
    pthread_mutex_unlock(&mutex);
    JSValue object = JS_NewObject(ctx);
    if (JS_IsException(object)) { free(out); return object; }
    JS_SetPropertyStr(ctx, object, "output", JS_NewStringLen(ctx, out ? out : "", len));
    JS_SetPropertyStr(ctx, object, "code", JS_NewInt32(ctx, code));
    JS_SetPropertyStr(ctx, object, "truncated", JS_NewBool(ctx, truncated));
    free(out);
    return object;
}
static JSValue cancel_job(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv) {
    (void)self;
    pthread_mutex_lock(&mutex);
    Job *j = find(job_id(argc, argv));
    if (j) j->cancel = 1;
    pthread_mutex_unlock(&mutex);
    return JS_UNDEFINED;
}
static int init_module(JSContext *ctx, JSModuleDef *module) {
    JSValue shell = JS_NewObject(ctx);
    if (JS_IsException(shell)) return -1;
    JS_SetPropertyStr(ctx, shell, "begin", JS_NewCFunction(ctx, begin, "begin", 1));
    JS_SetPropertyStr(ctx, shell, "poll", JS_NewCFunction(ctx, poll_job, "poll", 1));
    JS_SetPropertyStr(ctx, shell, "cancel", JS_NewCFunction(ctx, cancel_job, "cancel", 1));
    JSValue object = JS_NewObject(ctx);
    if (JS_IsException(object)) { JS_FreeValue(ctx, shell); return -1; }
    if (JS_SetPropertyStr(ctx, object, "Shell", JS_DupValue(ctx, shell)) < 0) {
        JS_FreeValue(ctx, object); JS_FreeValue(ctx, shell); return -1;
    }
    if (JS_SetModuleExport(ctx, module, "Shell", shell) < 0) { JS_FreeValue(ctx, object); return -1; }
    return JS_SetModuleExport(ctx, module, "default", object);
}
static JSModuleDef *load_module(JSContext *ctx, const char *name) {
    if (strcmp(name, "penscheduler")) return NULL;
    JSModuleDef *m = JS_NewCModule(ctx, name, init_module);
    if (!m) return NULL;
    JS_AddModuleExport(ctx, m, "Shell");
    JS_AddModuleExport(ctx, m, "default");
    return m;
}
extern void registerCModuleLoader(const char *, JSModuleDef *(*)(JSContext *, const char *));
__attribute__((visibility("default"))) void custom_init_jsapis(void) {
    registerCModuleLoader("penscheduler", load_module);
}
// Function objects retain code pointers. Keep the tiny module mapped for the host runtime lifetime.
__attribute__((visibility("default"))) int jsapi_check_unload(void) { return 0; }
