function safeEqual(a, b) {
  a = String(a || "");
  b = String(b || "");
  if (!a || a.length !== b.length)
    return false;
  let r = 0;
  for (let i = 0; i < a.length; i++)
    r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
__name(safeEqual, "safeEqual");
__name2(safeEqual, "safeEqual");
__name22(safeEqual, "safeEqual");
__name222(safeEqual, "safeEqual");
__name2222(safeEqual, "safeEqual");
__name22222(safeEqual, "safeEqual");
__name222222(safeEqual, "safeEqual");
__name2222222(safeEqual, "safeEqual");
__name22222222(safeEqual, "safeEqual");
__name222222222(safeEqual, "safeEqual");
__name2222222222(safeEqual, "safeEqual");
__name22222222222(safeEqual, "safeEqual");