/* The trial site is files. This Worker serves them and answers nothing else: no API, no room state, no
   account, nothing that could be mistaken for the product. A path that is not a file is a 404 in the
   site's own language, not the product's. */
export default {
  async fetch(request, env) {
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 404) return res;
    return new Response(
      '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>مش موجود</title>' +
      '<body style="font-family:system-ui;padding:40px;text-align:center">' +
      '<h1>الصفحة مش موجودة</h1><p><a href="/">الرئيسية</a></p></body></html>',
      { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } }
    );
  },
};
