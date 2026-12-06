import { el } from './dom.js';
let controlSequence = 0;
export const fieldTypes = ['text','textarea','number','boolean','date','list','select','reference'];
export async function recordFields(schema, data, knott, onChange) {
  const form = el('form');
  form.addEventListener('submit', e => e.preventDefault());
  for (const field of schema.fields) {
    const wrapper = el('div', null, 'field');
    const id = `field-${++controlSequence}`;
    const label = el('label', field.label || field.name);
    label.htmlFor = id;
    let input;
    if (field.type === 'boolean') {
      input = el('input'); input.type = 'checkbox'; input.checked = data[field.name] === true;
      label.className = 'checkbox-label'; label.prepend(input); wrapper.append(label);
    } else {
      if (field.required) label.append(el('span', '*', 'required-mark'));
      if (['textarea','list'].includes(field.type)) {
        input = el('textarea'); input.rows = field.type === 'list' ? 3 : 4;
        input.value = field.type === 'list' ? (Array.isArray(data[field.name]) ? data[field.name].join('\n') : '') : (data[field.name] ?? '');
      } else if (['select','reference'].includes(field.type)) {
        input = el('select'); const empty = el('option','Choose…'); empty.value = ''; input.append(empty);
        let options = [];
        if (field.type === 'reference' && field.string) {
          const records = await knott.get(field.string);
          const relatedSchema = await knott.schema(field.string);
          options = records.map(k => ({value:k.id,label:k[field.display || relatedSchema.presentation?.primary || 'title'] || k.id}));
        } else options = (field.options || []).map(x => typeof x === 'object' ? x : {value:x,label:x});
        for (const option of options) { const node = el('option',String(option.label)); node.value = String(option.value); input.append(node); }
        input.value = data[field.name] ?? '';
      } else {
        input = el('input'); input.type = field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text';
        input.value = data[field.name] ?? '';
        if (field.type === 'number') { input.step = field.integer ? '1' : 'any'; if (field.min !== undefined) input.min = field.min; if (field.max !== undefined) input.max = field.max; }
      }
      input.required = field.required === true;
      wrapper.append(label,input);
    }
    input.id = id; input.name = field.name;
    input.addEventListener('input', () => {
      const raw = input.value;
      data[field.name] = field.type === 'boolean' ? input.checked : field.type === 'number' ? (raw === '' ? null : Number(raw)) : field.type === 'list' ? raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean) : raw;
      onChange(field.name);
    });
    const help = field.description || (field.type === 'list' ? 'One item per line.' : '');
    if (help) {
      const head=el('div',null,'field-head'), hint=el('details',null,'field-help'), summary=el('summary','?');summary.setAttribute('aria-label',`Help: ${field.label || field.name}`);hint.append(summary,el('p',help));
      label.replaceWith(head);head.append(label,hint);
    }
    form.append(wrapper);
  }
  return form;
}
