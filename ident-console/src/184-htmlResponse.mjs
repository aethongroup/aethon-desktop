async function htmlResponse(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "content-security-policy": "default-src 'self'; img-src data: 'self'; style-src 'unsafe-inline'; script-src 'self' " + await __cspFor(body) + "; connect-src 'self'; font-src data: 'self'; frame-ancestors https://orion-2t5.pages.dev https://*.orion-2t5.pages.dev"
    }
  });
}
__name(htmlResponse, "htmlResponse");
__name2(htmlResponse, "htmlResponse");
__name22(htmlResponse, "htmlResponse");
__name222(htmlResponse, "htmlResponse");
__name2222(htmlResponse, "htmlResponse");
__name22222(htmlResponse, "htmlResponse");
__name222222(htmlResponse, "htmlResponse");
__name2222222(htmlResponse, "htmlResponse");
__name22222222(htmlResponse, "htmlResponse");
__name222222222(htmlResponse, "htmlResponse");
__name2222222222(htmlResponse, "htmlResponse");
__name22222222222(htmlResponse, "htmlResponse");