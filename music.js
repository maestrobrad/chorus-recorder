/* Shows a PDF as scrollable pages. Used by the recorder and by the Practice Room page. */
(function () {
  var BASE = document.currentScript.src.replace(/[^\/]*$/, ''), ready = null;

  function library() {
    if (!ready) ready = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = BASE + 'pdf.min.js';
      s.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.js'; resolve(window.pdfjsLib); };
      s.onerror = function () { ready = null; reject(new Error('The sheet music viewer did not load.')); };
      document.head.appendChild(s);
    });
    return ready;
  }

  /* Returns { close } once the first page can be shown. */
  window.showMusic = async function (box, blob) {
    var lib = await library();
    var doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
    var zoom = 1, closed = false, pages = document.createElement('div'), tools = document.createElement('div');
    box.innerHTML = '';
    tools.style.cssText = 'display:flex;gap:8px;margin-bottom:10px;align-items:center';
    [['Smaller', -0.25], ['Bigger', 0.25]].forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = t[0];
      b.style.cssText = 'min-height:44px;margin:0;padding:8px 16px;font:inherit;font-size:16px;font-weight:650;color:#0b3d91;background:#fff;border:2px solid #0b3d91;border-radius:8px;cursor:pointer';
      b.onclick = function () { zoom = Math.min(2.5, Math.max(0.5, zoom + t[1])); pages.firstChild.style.width = zoom * 100 + '%'; };
      tools.appendChild(b);
    });
    pages.style.cssText = 'overflow-x:auto;-webkit-overflow-scrolling:touch';
    var stack = document.createElement('div');
    stack.style.width = '100%';
    pages.appendChild(stack); box.appendChild(tools); box.appendChild(pages);

    /* Pages are drawn as they come near and dropped when far away, so long scores do not fill a phone's memory. */
    var watch = new IntersectionObserver(function (list) {
      list.forEach(function (entry) { if (entry.isIntersecting) around(entry.target.number); });
    });
    function around(n) {
      Array.prototype.forEach.call(stack.children, function (holder) {
        if (holder.number >= n - 1 && holder.number <= n + 2) draw(holder);
        else if (Math.abs(holder.number - n) > 5) drop(holder);
      });
    }

    var shown, firstPage = new Promise(function (r) { shown = r; });

    async function draw(holder) {
      if (holder.drawn || closed) return;
      holder.drawn = true;
      try {
        var page = await doc.getPage(holder.number), plain = page.getViewport({ scale: 1 });
        var wide = Math.min(1500, Math.max(900, box.clientWidth * Math.min(2, window.devicePixelRatio || 1) * 1.25));
        var view = page.getViewport({ scale: wide / plain.width }), canvas = document.createElement('canvas');
        canvas.width = view.width; canvas.height = view.height;
        canvas.style.cssText = 'display:block;width:100%;height:100%';
        canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Sheet music, page ' + holder.number);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport: view }).promise;
        if (holder.drawn && !closed) holder.replaceChildren(canvas);
      } catch (e) { holder.drawn = false; }
      if (holder.number === 1) shown();
    }
    function drop(holder) {
      if (!holder.drawn) return;
      holder.drawn = false;
      if (holder.firstChild) { holder.firstChild.width = 0; holder.replaceChildren(); }
    }

    for (var n = 1; n <= doc.numPages && !closed; n++) {
      var size = (await doc.getPage(n)).getViewport({ scale: 1 }), holder = document.createElement('div');
      holder.number = n;
      holder.style.cssText = 'background:#fff;border:1px solid #c5d2e8;margin-bottom:10px;aspect-ratio:' + size.width + '/' + size.height;
      stack.appendChild(holder); watch.observe(holder);
    }
    around(1);
    await firstPage;
    return { close: function () { closed = true; shown(); watch.disconnect(); box.innerHTML = ''; doc.destroy(); } };
  };
})();
