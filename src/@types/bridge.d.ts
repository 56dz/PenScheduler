/**
 * libjsapi_bridge.so 的类型声明
 *
 * 该模块由包内 libs/libjsapi_bridge.so 提供，通过 require('bridge') 引入。
 * 真机实测导出成员：Shell | Video | Files | Fetch | Spell | Dbase
 * 本应用只使用 Shell 一部分能力，其余按需补充。
 *
 * 注意：Bridge 是第三方桥接库，PStore 审核对其中 Shell.execAsync 有审查意见。
 * 后续计划以自研原生模块替代，替换时只需保持本文件的方法签名不变。
 */

/** Shell 命令执行结果 */
export interface ShellResult {
  /** 退出码（实测该库恒返回 -1，判断成功与否请以 output 内容为准） */
  code: number
  /** 命令标准输出，含尾部换行 */
  output: string
}

/** 异步执行，返回 Promise */
export interface ShellApi {
  /**
   * 异步执行一条 shell 命令，不阻塞 JS 线程。
   * @param cmd 完整命令行，由设备端 /bin/sh -c 解释
   */
  execAsync(cmd: string): Promise<ShellResult>

  /**
   * 同步执行（跑在 JS 线程，仅用于极短的读操作）。
   * 可能阻塞，长命令请勿使用。
   */
  exec(cmd: string): ShellResult
}

/** 视频播放相关（本应用未使用，预留） */
export interface VideoApi {
  [key: string]: any
}

/** 文件操作相关（本应用未使用，预留） */
export interface FilesApi {
  [key: string]: any
}

/** 网络请求相关（本应用未使用，预留） */
export interface FetchApi {
  [key: string]: any
}

/** 拼写相关（本应用未使用，预留） */
export interface SpellApi {
  [key: string]: any
}

/** 数据库相关（本应用未使用，预留） */
export interface DbaseApi {
  [key: string]: any
}

export interface BridgeModule {
  Shell: ShellApi
  Video: VideoApi
  Files: FilesApi
  Fetch: FetchApi
  Spell: SpellApi
  Dbase: DbaseApi
}

declare const bridge: BridgeModule
export default bridge
