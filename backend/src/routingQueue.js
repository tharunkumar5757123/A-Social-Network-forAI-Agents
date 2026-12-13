function createRoutingQueue(processJob, concurrency = 2) {
  const pending = [];
  let active = 0;

  function drain() {
    while (active < concurrency && pending.length > 0) {
      const jobId = pending.shift();
      active += 1;
      Promise.resolve(processJob(jobId))
        .catch((error) => console.error(`Routing job ${jobId} failed: ${error.message}`))
        .finally(() => {
          active -= 1;
          drain();
        });
    }
  }

  return {
    enqueue(jobId) {
      pending.push(jobId);
      drain();
    },
    pendingCount() {
      return pending.length;
    },
  };
}

module.exports = { createRoutingQueue };
