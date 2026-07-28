const { createServer } = require('http');
const next = require('next');
const { initSocketIO } = require('./lib/realtime/server');

const dev = process.env.NODE_ENV !== 'production';
const hostname = process.env.HOSTNAME || '0.0.0.0';
const port = parseInt(process.env.PORT || '3000', 10);

// In dev, run worker + scheduler in-process so jobs actually get processed
// without needing separate terminal commands.
const RUN_WORKER_IN_PROCESS = dev || process.env.RUN_WORKER_IN_PROCESS === 'true';

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer((req: any, res: any) => {
    handle(req, res);
  });

  // Initialize Socket.io on the HTTP server
  initSocketIO(server);

  // Start the worker and scheduler in-process during development
  if (RUN_WORKER_IN_PROCESS) {
    Promise.resolve()
      .then(() => require('./workers/index'))
      .then(({ startAllWorkers }) => {
        startAllWorkers();
        console.log('> Worker process started in-process');
      })
      .catch((err) => console.error('> Failed to start worker:', err));

    Promise.resolve()
      .then(() => require('./scheduler/index'))
      .then(({ startScheduler }) => {
        startScheduler();
        console.log('> Scheduler started in-process');
      })
      .catch((err) => console.error('> Failed to start scheduler:', err));
  }

  server.listen(port, hostname, () => {
    console.log(`> Ready on http://${hostname}:${port}`);
    console.log(`> Socket.io available at /api/socketio`);
    if (RUN_WORKER_IN_PROCESS) {
      console.log('> Worker + Scheduler running in-process');
    }
  });
});
