// Thin wrapper over the MachineSight C engine compiled to WebAssembly (scripts/build-wasm.sh).
export type Report = {
  status: number;
  error: string;
  version: string;
  summary: string;
  findings: string;
  intervals: string;
};

type Exports = {
  memory: WebAssembly.Memory;
  _initialize(): void;
  ms_wasm_alloc(n: number): number;
  ms_wasm_free(p: number): void;
  ms_wasm_run(m: number, ml: number, r: number, rl: number, s: number, sl: number): number;
  ms_wasm_summary(): number;
  ms_wasm_findings(): number;
  ms_wasm_intervals(): number;
  ms_wasm_error(): number;
  ms_wasm_error_line(): number;
  ms_wasm_version(): number;
};

export async function loadEngine(url = './machinesight.wasm'): Promise<(m: string, r: string, s: string) => Report> {
  // The engine only reaches libc stdio stubs. Whatever WASI imports this wasi-libc build asks for, answer ENOSYS (52).
  const wasi = new Proxy({}, { get: () => () => 52 }) as WebAssembly.ModuleImports;
  const bytes = await (await fetch(url)).arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, { wasi_snapshot_preview1: wasi });
  const x = instance.exports as unknown as Exports;
  x._initialize();
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const cstr = (p: number): string => {
    if (!p) return '';
    const u = new Uint8Array(x.memory.buffer);
    let e = p;
    while (u[e] !== 0) e++;
    return dec.decode(u.subarray(p, e));
  };
  const put = (text: string): [number, number] => {
    const b = enc.encode(text);
    const p = x.ms_wasm_alloc(b.length);
    new Uint8Array(x.memory.buffer, p, b.length).set(b);
    return [p, b.length];
  };
  return (m, r, s) => {
    const [mp, ml] = put(m);
    const [rp, rl] = put(r);
    const [sp, sl] = put(s);
    const status = x.ms_wasm_run(mp, ml, rp, rl, sp, sl);
    [mp, rp, sp].forEach((p) => x.ms_wasm_free(p));
    return {
      status,
      error: status === 0 ? '' : cstr(x.ms_wasm_error()),
      version: cstr(x.ms_wasm_version()),
      summary: status === 0 ? cstr(x.ms_wasm_summary()) : '',
      findings: status === 0 ? cstr(x.ms_wasm_findings()) : '',
      intervals: status === 0 ? cstr(x.ms_wasm_intervals()) : '',
    };
  };
}
