/* Builds the hadith search index off the main thread, one chunk at a time,
   so the cards land before the index is finished and search grows with the data. */
importScripts('norm.js');
var IDX = [];
self.onmessage = function (e) {
  var d = e.data, t0 = Date.now();
  if (d.reset) IDX = [];
  var bodies = d.bodies || [], out = new Array(bodies.length);
  for (var i = 0; i < bodies.length; i++) out[i] = NUR_NORM(bodies[i]);
  for (var j = 0; j < out.length; j++) IDX.push(out[j]);
  self.postMessage({ idx: out, ms: Date.now() - t0, total: IDX.length });
};
