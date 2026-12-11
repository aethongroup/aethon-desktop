function bytes(b64) {
  const s = atob(b64);
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++)
    a[i] = s.charCodeAt(i);
  return a;
}
__name(bytes, "bytes");
__name2(bytes, "bytes");
__name22(bytes, "bytes");
__name222(bytes, "bytes");
__name2222(bytes, "bytes");
__name22222(bytes, "bytes");
__name222222(bytes, "bytes");
__name2222222(bytes, "bytes");
__name22222222(bytes, "bytes");
__name222222222(bytes, "bytes");
__name2222222222(bytes, "bytes");
__name22222222222(bytes, "bytes");