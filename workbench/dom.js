export const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (className) node.className = className;
  return node;
};
export function icon(name) {
  const node=el('span',null,'icon'); node.dataset.icon=name; node.setAttribute('aria-hidden','true'); return node;
}
export function helpHint(text, label='Help') {
  const hint=el('details',null,'field-help'), summary=el('summary');
  summary.setAttribute('aria-label',label); summary.title=label; summary.append(icon('circle-question')); hint.append(summary,el('p',text)); return hint;
}
export function button(label, action, className = '', iconName) {
  const node = el('button', label, className);
  node.type = 'button';
  if(iconName) node.prepend(icon(iconName));
  if (action) node.addEventListener('click', action);
  return node;
}
export const display = value => Array.isArray(value) ? value.join(' · ') : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value == null || value === '' ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);
export function download(name, content, type = 'text/plain') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], {type}));
  const a = el('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
// A small POSIX ustar writer. Exported filenames stay relative to the project.
export function tarFiles(files) {
  const encoder = new TextEncoder(), parts = [];
  for (const {path, source} of files) {
    if (!path || path.startsWith('/') || path.split('/').includes('..')) throw new Error('Invalid export path.');
    const name = encoder.encode(path);
    if (name.length > 100) throw new Error('This prototype exports paths up to 100 UTF-8 bytes.');
    const data = encoder.encode(source), header = new Uint8Array(512);
    const write = (offset, length, value) => header.set(encoder.encode(value).slice(0, length), offset);
    const octal = (n, length) => n.toString(8).padStart(length - 1, '0') + '\0';
    header.set(name); write(100,8,octal(420,8)); write(108,8,octal(0,8)); write(116,8,octal(0,8));
    write(124,12,octal(data.length,12)); write(136,12,octal(Math.floor(Date.now()/1000),12));
    header.fill(32,148,156); header[156]=48; write(257,6,'ustar\0'); write(263,2,'00');
    const checksum = header.reduce((a,b) => a+b, 0);
    write(148,8,checksum.toString(8).padStart(6,'0')+'\0 ');
    parts.push(header,data,new Uint8Array((512-data.length%512)%512));
  }
  parts.push(new Uint8Array(1024));
  return new Blob(parts,{type:'application/x-tar'});
}
