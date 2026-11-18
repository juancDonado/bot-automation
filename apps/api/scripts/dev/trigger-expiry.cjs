// Runs the daily subscription expiry job now, instead of waiting for 06:00 UTC.
//
//   node scripts/dev/trigger-expiry.cjs     (run from apps/api, with the API running: its worker does the job)
//
// Prints the registered scheduler and the job result ({ deactivated: [...] }). Reads REDIS_URL from .env.
try {
  process.loadEnvFile();
} catch {
  // No .env: rely on the environment.
}
const { Queue, QueueEvents } = require('bullmq');
const IORedis = require('ioredis');

async function main() {
  const connection = new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
  const events = new QueueEvents('maintenance', { connection: connection.duplicate() });
  const queue = new Queue('maintenance', { connection });
  try {
    const schedulers = await queue.getJobSchedulers();
    console.log('schedulers:', schedulers.map((s) => `${s.key} ${s.pattern} ${s.tz ?? ''}`).join(', ') || 'none');
    const job = await queue.add('deactivate-expired', {});
    console.log('result:', JSON.stringify(await job.waitUntilFinished(events, 30_000)));
  } finally {
    await queue.close();
    await events.close();
    connection.disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
