function jsonResponse(status, body, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...extra }
  });
}
__name(jsonResponse, "jsonResponse");
__name2(jsonResponse, "jsonResponse");
__name22(jsonResponse, "jsonResponse");
__name222(jsonResponse, "jsonResponse");
__name2222(jsonResponse, "jsonResponse");
__name22222(jsonResponse, "jsonResponse");
__name222222(jsonResponse, "jsonResponse");
__name2222222(jsonResponse, "jsonResponse");
__name22222222(jsonResponse, "jsonResponse");
__name222222222(jsonResponse, "jsonResponse");
__name2222222222(jsonResponse, "jsonResponse");
__name22222222222(jsonResponse, "jsonResponse");