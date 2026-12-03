#!/bin/bash
# Fetch pinned llama.cpp into android/app/src/main/cpp/llama-src and apply the
# Android API<23 posix_madvise guard (bionic declares it only from API 23; minSdk is 22).
set -e
PIN=2d4f84836c8c1d1722496b9eb3d5d99dd1ed1ba5
DIR="$(cd "$(dirname "$0")" && pwd)/android/app/src/main/cpp/llama-src"
if [ -d "$DIR/ggml" ]; then echo "llama-src already populated"; exit 0; fi
rm -rf "$DIR"
mkdir -p "$DIR"
cd "$DIR"
git init -q
git fetch -q --depth 1 https://github.com/ggml-org/llama.cpp.git $PIN
git checkout -q FETCH_HEAD
rm -rf .git
python3 - <<'PYEOF'
f = 'src/llama-mmap.cpp'
s = open(f).read()
a = '#include <sys/mman.h>'
b = '#include <sys/mman.h>\n\n#if defined(__ANDROID__) && __ANDROID_API__ < 23\n#define POSIX_MADV_WILLNEED MADV_WILLNEED\n#define POSIX_MADV_RANDOM MADV_RANDOM\n#endif'
assert s.count(a) == 1
s = s.replace(a, b, 1)
a = """            if (posix_madvise((char *) addr + beg, end - beg, advice)) {
                LLAMA_LOG_WARN("warning: posix_madvise(.., %s) failed: %s\\n", name, strerror(errno));
            }"""
b = """#if defined(__ANDROID__) && __ANDROID_API__ < 23
            if (madvise((char *) addr + beg, end - beg, advice)) {
                LLAMA_LOG_WARN("warning: madvise(.., %s) failed: %s\\n", name, strerror(errno));
            }
#else
            if (posix_madvise((char *) addr + beg, end - beg, advice)) {
                LLAMA_LOG_WARN("warning: posix_madvise(.., %s) failed: %s\\n", name, strerror(errno));
            }
#endif"""
assert s.count(a) == 1
s = s.replace(a, b, 1)
a = """            if (posix_madvise(addr, file->size(), POSIX_MADV_RANDOM)) {
                LLAMA_LOG_WARN("warning: posix_madvise(.., POSIX_MADV_RANDOM) failed: %s\\n",
                        strerror(errno));
            }"""
b = """#if defined(__ANDROID__) && __ANDROID_API__ < 23
            if (madvise(addr, file->size(), MADV_RANDOM)) {
                LLAMA_LOG_WARN("warning: madvise(.., MADV_RANDOM) failed: %s\\n",
                        strerror(errno));
            }
#else
            if (posix_madvise(addr, file->size(), POSIX_MADV_RANDOM)) {
                LLAMA_LOG_WARN("warning: posix_madvise(.., POSIX_MADV_RANDOM) failed: %s\\n",
                        strerror(errno));
            }
#endif"""
assert s.count(a) == 1
s = s.replace(a, b, 1)
open(f, 'w').write(s)
print('madvise guard applied')
PYEOF
echo "llama.cpp pinned at $PIN"
