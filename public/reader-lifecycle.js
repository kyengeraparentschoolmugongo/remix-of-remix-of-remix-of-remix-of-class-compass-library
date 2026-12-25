// Adapt the vendor's PDF task without modifying its bundled code.
(function () {
  if (!window.FLIPBOOK || FLIPBOOK.Main.prototype.documentLifecycleInstalled) return;
  var prototype = FLIPBOOK.Main.prototype;
  prototype.documentLifecycleInstalled = true;
  var init = prototype.initPdf;
  prototype.initPdf = function () {
    var main = this;
    if (main.disposed) return;
    var engine = window.pdfjsLib;
    if (!engine) return init.apply(main, arguments);
    var original = engine.getDocument;
    engine.getDocument = function () {
      var task = original.apply(engine, arguments);
      main.cancelDocument = function () {
        main.disposed = true;
        try { Promise.resolve(task.destroy ? task.destroy() : main.pdfDocument && main.pdfDocument.destroy()).catch(function () {}); } catch (_) {}
      };
      return { then: function (callback) {
        return Promise.resolve(task.promise || task).then(function (pdf) {
          if (main.disposed) { if (pdf.destroy) pdf.destroy(); return; }
          return callback(pdf);
        }).catch(function () {
          if (main.disposed) return;
          var root = main.wrapper && main.wrapper[0];
          if (root) root.setAttribute('data-reader-error', 'true');
          window.dispatchEvent(new CustomEvent('reader:error', { detail: main }));
          if (window.parent !== window) window.parent.postMessage({ type: 'sharebility:error' }, '*');
        });
      } };
    };
    try { return init.apply(main, arguments); }
    finally { engine.getDocument = original; }
  };
})();