function detectOs(ua) {
  ua = String(ua || "");
  if (/android/i.test(ua))
    return "android";
  if (/iphone|ipad|ipod/i.test(ua))
    return "ios";
  if (/windows/i.test(ua))
    return "windows";
  if (/macintosh|mac os/i.test(ua))
    return "mac";
  if (/linux|cros/i.test(ua))
    return "linux";
  return "";
}
__name(detectOs, "detectOs");
__name2(detectOs, "detectOs");
__name22(detectOs, "detectOs");
__name222(detectOs, "detectOs");
__name2222(detectOs, "detectOs");
__name22222(detectOs, "detectOs");
__name222222(detectOs, "detectOs");
__name2222222(detectOs, "detectOs");
__name22222222(detectOs, "detectOs");
__name222222222(detectOs, "detectOs");
__name2222222222(detectOs, "detectOs");
__name22222222222(detectOs, "detectOs");