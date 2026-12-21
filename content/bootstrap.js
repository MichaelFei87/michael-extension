(function bootMichaelContent() {
  'use strict';

  const ns = globalThis.MichaelExt;
  if (!ns || !ns.Runtime || typeof ns.Runtime.bootstrap !== 'function') {
    return;
  }
  ns.Runtime.bootstrap();
})();
