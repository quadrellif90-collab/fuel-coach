'use strict';
const files = require('./attachments');
function enqueue(state, metadata) {
  state.attachmentDeletes = state.attachmentDeletes || [];
  for (const meta of metadata || []) if (meta && !state.attachmentDeletes.some(row => row.id === meta.id)) state.attachmentDeletes.push({ ...meta });
}
async function drain(state, save, remove = meta => files.remove(meta, { env: process.env })) {
  const queue = state.attachmentDeletes || [];
  for (const meta of queue.slice()) {
    let result;
    try { result = await remove(meta); } catch (_) { continue; }
    if (!result.ok) continue;
    state.attachmentDeletes = state.attachmentDeletes.filter(row => row.id !== meta.id);
    if (!(await save())) { enqueue(state, [meta]); break; }
  }
  return (state.attachmentDeletes || []).length;
}
module.exports = { enqueue, drain };
