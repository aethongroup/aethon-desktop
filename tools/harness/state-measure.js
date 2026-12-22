(() => { const v = document.getElementById('view'); const s = document.querySelector('.coursestate');
  const tx = s ? [...s.children].map(e => e.textContent.trim()) : null;
  return { hash: location.hash, content: typeof window.CONTENT, subj: window.CONTENT ? window.CONTENT.subjects.length : null,
    block: s ? s.id || s.className : null, title: tx ? tx[0] : null, sentence: tx ? tx[1] : null,
    rows: document.querySelectorAll('#view .srow').length, blocks: [...v.children].map(e => (e.id||e.className||e.tagName).slice(0,20)),
    text: v.innerText.replace(/\s+/g,' ').slice(0,140) }; })()
