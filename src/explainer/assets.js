// Đường dẫn tới file trong thư mục content/, do Vite gom lại lúc build.

const files = import.meta.glob('../../content/diagrams/*.{svg,png,mmd}', { query: '?url', import: 'default', eager: true });
const workflows = import.meta.glob('../../content/WORKFLOWS.md', { query: '?url', import: 'default', eager: true });

export const diagramUrl = (id, ext) => files[`../../content/diagrams/${id}.${ext}`];
export const workflowsUrl = () => Object.values(workflows)[0];
