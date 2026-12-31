// Lazy, self-hosted interpreter. A fresh isolated worker per click, never a main-page eval.
(function (root) {
  'use strict';
  const assets = new URL('.', document.currentScript.src);
  let cache;
  function runtime() {
    const read = async (name, kind) => {
      const r = await fetch(new URL('python/' + name, assets), {
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(45000),
      });
      if (!r.ok) throw Error(name);
      return r[kind]();
    };
    return (cache ||= Promise.all([
      read('pyodide.js', 'text'),
      read('pyodide.asm.js', 'text'),
      read('pyodide.asm.wasm', 'arrayBuffer'),
      read('python_stdlib.zip', 'arrayBuffer'),
      read('pyodide-lock.json', 'json'),
    ]).catch((e) => {
      cache = null;
      throw e;
    }));
  }
  root.runLessonPython = async function (code, signal) {
    const [loader, asm, wasm, library, lock] = await runtime();
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const frame = document.createElement('iframe');
      frame.hidden = true;
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.title = 'Python 沙盒';
      const channel = new MessageChannel();
      let timer;
      const cancel = () => finish({ error: '运行已停止。' });
      function finish(result) {
        clearTimeout(timer);
        channel.port1.close();
        frame.remove();
        signal.removeEventListener('abort', cancel);
        if (typeof result?.output === 'string') resolve(result.output.slice(0, 12000));
        else reject(new Error(String(result?.error || '无法运行 Python。').slice(0, 1200)));
      }
      const timeout = () => finish({ error: '运行超时。检查循环和数据规模后再试。' });
      timer = setTimeout(timeout, 18000);
      signal.addEventListener('abort', cancel, { once: true });
      channel.port1.onmessage = ({ data }) => {
        if (data?.ready) {
          clearTimeout(timer);
          timer = setTimeout(timeout, 4500);
        } else finish(data);
      };
      frame.onload = () =>
        frame.contentWindow.postMessage({ loader, asm, wasm, library, lock, code }, '*', [channel.port2]);
      frame.src = new URL('python-frame.html?v=1', assets);
      document.body.append(frame);
    });
  };
})(window);
