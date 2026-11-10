// Đường dẫn tới file trong thư mục docs/, do Vite gom lại lúc build.

const files = import.meta.glob('../../../docs/diagrams/*.{svg,png,mmd}', { query: '?url', import: 'default', eager: true });
const workflows = import.meta.glob('../../../docs/WORKFLOWS.md', { query: '?url', import: 'default', eager: true });

export const diagramUrl = (id, ext) => files[`../../../docs/diagrams/${id}.${ext}`];
export const workflowsUrl = () => Object.values(workflows)[0];
