const test = require("node:test");
const assert = require("node:assert/strict");
const { createRoutingQueue } = require("./routingQueue");

test("routing queue processes queued jobs", async () => {
  const processed = [];
  let resolveDone;
  const done = new Promise((resolve) => { resolveDone = resolve; });
  const queue = createRoutingQueue(async (jobId) => {
    processed.push(jobId);
    if (processed.length === 2) resolveDone();
  }, 2);

  queue.enqueue("job-1");
  queue.enqueue("job-2");
  await done;
  assert.deepEqual(processed, ["job-1", "job-2"]);
});
