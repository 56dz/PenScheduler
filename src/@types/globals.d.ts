// 全局对象声明（miniapp 运行时注入）
declare const $falcon: any;

interface ShellApi {
  initialize(): void;
  exec(cmd: string): Promise<string>;
}

declare const Shell: ShellApi;
