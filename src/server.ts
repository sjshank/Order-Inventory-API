import { createApp } from './app.js';

const app = createApp();
const port = Number(process.env.PORT ?? 3000);
const server = app.listen(port, () => {
  console.log(`Server is running on port ${String(port)}`);
});

server.on('error', (err) => {
  console.error('server failed to start', err);
  process.exit(1);
});
